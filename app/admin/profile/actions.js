'use server';

import { revalidatePath } from 'next/cache';
import { requireApprovedAdmin } from '@/lib/auth/guards';
import { updateOwnProfile } from '@/lib/db/users';
import { resetPasswordSchema } from '@/lib/validators/auth.schema';
import { createClient } from '@/utils/supabase/server';

function handleActionError(err) {
  return {
    ok: false,
    error: err?.message || 'Operation failed.',
    code: err?.code || 'INTERNAL_ERROR',
    ...(err?.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
  };
}

export async function updateOwnProfileAction(payload) {
  try {
    const access = await requireApprovedAdmin();
    const updated = await updateOwnProfile(payload, access);
    revalidatePath('/admin');
    revalidatePath('/admin/profile');
    revalidatePath('/admin/users');
    return { ok: true, data: updated };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function changeOwnPasswordAction(payload) {
  try {
    await requireApprovedAdmin();
    const parsed = resetPasswordSchema.safeParse(payload);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message || 'Invalid password.',
      };
    }

    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({
      password: parsed.data.password,
    });

    if (error) {
      return {
        ok: false,
        error: error.message || 'Failed to update password.',
      };
    }

    return { ok: true, message: 'Password updated successfully.' };
  } catch (err) {
    return handleActionError(err);
  }
}
