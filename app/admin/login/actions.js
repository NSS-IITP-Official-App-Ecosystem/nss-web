'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/utils/supabase/server';
import { ADMIN_STATUSES, ALLOWED_DOMAIN } from '@/lib/auth/constants';
import { isIitpEmail } from '@/lib/auth/permissions';
import { isMissingSchemaObjectError } from '@/lib/auth/guards';
import {
  adminLoginSchema,
  adminRegisterSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '@/lib/validators/auth.schema';
import { notifySuperAdminsOfPendingRequest } from '@/lib/email/admin-notifications';

function extractZodErrors(error) {
  const fieldErrors = {};
  for (const issue of error.issues || []) {
    const key = issue.path?.[0] || 'form';
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

async function resolveSiteOrigin() {
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '');
  }
  const h = await headers();
  const host = h.get('x-forwarded-host') || h.get('host');
  const proto = h.get('x-forwarded-proto') || (host?.includes('localhost') ? 'http' : 'https');
  if (host) {
    return `${proto}://${host}`;
  }
  return 'http://localhost:3000';
}

async function fetchProfileStatus(supabase, userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('admin_status, role')
    .eq('id', userId)
    .maybeSingle();

  if (error && isMissingSchemaObjectError(error)) {
    return { adminStatus: ADMIN_STATUSES.PENDING, schemaReady: false };
  }
  if (error || !data) {
    return { adminStatus: ADMIN_STATUSES.PENDING, schemaReady: true };
  }
  return {
    adminStatus: data.admin_status || ADMIN_STATUSES.PENDING,
    role: data.role,
    schemaReady: true,
  };
}

export async function loginWithEmailAction(payload) {
  const parsed = adminLoginSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Invalid credentials format.',
      fieldErrors: extractZodErrors(parsed.error),
    };
  }

  const { email, password } = parsed.data;
  if (!isIitpEmail(email)) {
    return {
      ok: false,
      error: `Only @${ALLOWED_DOMAIN} institutional email addresses are permitted.`,
      code: 'DOMAIN_REJECTED',
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data?.user) {
    return {
      ok: false,
      error: error?.message || 'Invalid email or password.',
      code: 'AUTH_FAILED',
    };
  }

  if (!isIitpEmail(data.user.email)) {
    await supabase.auth.signOut();
    return {
      ok: false,
      error: `Only @${ALLOWED_DOMAIN} institutional email addresses are permitted.`,
      code: 'DOMAIN_REJECTED',
    };
  }

  const statusInfo = await fetchProfileStatus(supabase, data.user.id);
  const redirectTo =
    statusInfo.adminStatus === ADMIN_STATUSES.APPROVED
      ? '/admin'
      : '/admin/pending';

  return {
    ok: true,
    redirectTo,
    adminStatus: statusInfo.adminStatus,
    schemaReady: statusInfo.schemaReady,
    user: {
      id: data.user.id,
      email: data.user.email,
    },
  };
}

export async function registerWithEmailAction(payload) {
  const parsed = adminRegisterSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Invalid registration details.',
      fieldErrors: extractZodErrors(parsed.error),
    };
  }

  const { fullName, email, rollNumber, password } = parsed.data;
  if (!isIitpEmail(email)) {
    return {
      ok: false,
      error: `Only @${ALLOWED_DOMAIN} institutional email addresses are permitted.`,
      code: 'DOMAIN_REJECTED',
    };
  }

  const supabase = await createClient();

  const { data: existingProfile } = await supabase
    .from('profiles')
    .select('id')
    .eq('email', email)
    .maybeSingle();

  if (existingProfile) {
    return {
      ok: false,
      error: 'An account with this @iitp.ac.in email already exists. Please sign in instead.',
      code: 'DUPLICATE_EMAIL',
    };
  }

  const origin = await resolveSiteOrigin();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback`,
      data: {
        full_name: fullName,
        roll_number: rollNumber || null,
      },
    },
  });

  if (error) {
    return {
      ok: false,
      error: error.message || 'Unable to register account.',
      code: 'SIGNUP_FAILED',
    };
  }

  const requiresEmailVerification = Boolean(data?.user && !data?.session);

  await notifySuperAdminsOfPendingRequest({
    applicantName: fullName,
    applicantEmail: email,
    rollNumber,
    supabase,
  });

  return {
    ok: true,
    requiresEmailVerification,
    redirectTo: '/admin/pending',
    adminStatus: ADMIN_STATUSES.PENDING,
    message: requiresEmailVerification
      ? 'Registration successful. Please verify your @iitp.ac.in email and wait for Super Admin approval.'
      : 'Registration submitted. Your account is pending Super Admin approval.',
  };
}

export async function signInWithMicrosoftAction(nextPath = '/admin') {
  const safeNext =
    typeof nextPath === 'string' &&
    nextPath.startsWith('/admin') &&
    !nextPath.startsWith('//')
      ? nextPath
      : '/admin';

  const origin = await resolveSiteOrigin();
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'azure',
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(safeNext)}`,
      scopes: 'email profile openid',
      queryParams: {
        prompt: 'select_account',
      },
    },
  });

  if (error || !data?.url) {
    return {
      ok: false,
      error: error?.message || 'Unable to initiate Microsoft Azure sign-in.',
      code: 'OAUTH_INIT_FAILED',
    };
  }

  return {
    ok: true,
    url: data.url,
  };
}

export async function signOutAdminAction() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  revalidatePath('/admin');

  if (error) {
    return {
      ok: false,
      error: error.message || 'Failed to sign out.',
    };
  }

  return {
    ok: true,
    redirectTo: '/admin/login',
  };
}

export async function forgotPasswordAction(payload) {
  const parsed = forgotPasswordSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Invalid email address.',
      fieldErrors: extractZodErrors(parsed.error),
    };
  }

  const { email } = parsed.data;
  if (!isIitpEmail(email)) {
    return {
      ok: false,
      error: `Only @${ALLOWED_DOMAIN} institutional email addresses are permitted.`,
    };
  }

  const origin = await resolveSiteOrigin();
  const supabase = await createClient();

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=${encodeURIComponent('/admin/reset-password')}`,
  });

  if (error) {
    return {
      ok: false,
      error: error.message || 'Unable to send password reset email.',
    };
  }

  return {
    ok: true,
    message:
      'If an account exists for this @iitp.ac.in email, a password reset link has been sent.',
  };
}

export async function resetPasswordAction(payload) {
  const parsed = resetPasswordSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Invalid password.',
      fieldErrors: extractZodErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user || !isIitpEmail(user.email)) {
    return {
      ok: false,
      error: 'Your reset session has expired. Please request a new password reset link.',
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return {
      ok: false,
      error: error.message || 'Failed to update password.',
    };
  }

  const statusInfo = await fetchProfileStatus(supabase, user.id);
  return {
    ok: true,
    redirectTo:
      statusInfo.adminStatus === ADMIN_STATUSES.APPROVED
        ? '/admin'
        : '/admin/pending',
    message: 'Password updated successfully.',
  };
}
