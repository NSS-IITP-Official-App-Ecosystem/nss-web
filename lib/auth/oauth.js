import { ADMIN_STATUSES } from './constants.js';
import { isMissingSchemaObjectError } from './guards.js';
import { isIitpEmail } from './permissions.js';

/**
 * Validates and sanitizes the post-login `next` path to stay inside `/admin`.
 * @param {string|null|undefined} nextParam
 * @returns {string}
 */
export function getSafeAdminNext(nextParam) {
  if (
    typeof nextParam === 'string' &&
    nextParam.startsWith('/admin') &&
    !nextParam.startsWith('//') &&
    nextParam !== '/admin/login'
  ) {
    return nextParam;
  }
  return '/admin';
}

/**
 * Resolves the Supabase OAuth callback: exchanges code for session, enforces
 * the `@iitp.ac.in` domain gate (signing out invalid accounts immediately),
 * checks `profiles.admin_status`, and returns the relative redirect path.
 *
 * @param {object} params
 * @param {object} params.supabase
 * @param {string|null|undefined} params.code
 * @param {string|null|undefined} params.oauthError
 * @param {string|null|undefined} params.nextParam
 * @returns {Promise<{ redirectPath: string, user?: object, adminStatus?: string }>}
 */
export async function resolveOAuthCallback({
  supabase,
  code,
  oauthError,
  nextParam,
}) {
  const safeNext = getSafeAdminNext(nextParam);

  if (oauthError) {
    return {
      redirectPath: `/admin/login?error=${encodeURIComponent(oauthError)}`,
    };
  }

  if (!code) {
    return { redirectPath: '/admin/login?error=missing_code' };
  }

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data?.user) {
    return { redirectPath: '/admin/login?error=oauth_failed' };
  }

  if (!isIitpEmail(data.user.email)) {
    await supabase.auth.signOut();
    return { redirectPath: '/admin/login?error=iitp_only' };
  }

  let adminStatus = ADMIN_STATUSES.PENDING;
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('admin_status')
    .eq('id', data.user.id)
    .maybeSingle();

  if (!profileError && profile?.admin_status) {
    adminStatus = profile.admin_status;
  } else if (profileError && !isMissingSchemaObjectError(profileError)) {
    adminStatus = ADMIN_STATUSES.PENDING;
  }

  const isResetRoute = safeNext === '/admin/reset-password';

  return {
    redirectPath:
      isResetRoute || adminStatus === ADMIN_STATUSES.APPROVED
        ? safeNext
        : '/admin/pending',
    user: data.user,
    adminStatus,
  };
}
