'use server';

import { revalidatePath } from 'next/cache';
import { ADMIN_STATUSES, PERMISSIONS } from '@/lib/auth/constants';
import { requirePermission, requireSuperAdmin } from '@/lib/auth/guards';
import {
  listAdminUsers,
  listAuditLogs,
  updateUserAccess,
  updateUserApproval,
} from '@/lib/db/users';
import { notifyUserApprovalStatusChange } from '@/lib/email/admin-notifications';

function handleActionError(err) {
  return {
    ok: false,
    error: err?.message || 'Operation failed.',
    code: err?.code || 'INTERNAL_ERROR',
    ...(err?.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
  };
}

function revalidateUserRoutes() {
  revalidatePath('/admin');
  revalidatePath('/admin/users');
}

export async function listUsersAction(filters = {}) {
  try {
    const access = await requireSuperAdmin();
    const result = await listAdminUsers(filters, access);
    return { ok: true, data: result.users, schemaReady: result.schemaReady };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function approveUserAction(userId) {
  try {
    const access = await requireSuperAdmin();
    const updated = await updateUserApproval(
      { user_id: userId, admin_status: ADMIN_STATUSES.APPROVED },
      access
    );
    await notifyUserApprovalStatusChange({
      targetEmail: updated.email,
      targetName: updated.fullName,
      adminStatus: updated.adminStatus,
      role: updated.role,
    });
    revalidateUserRoutes();
    return { ok: true, data: updated };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function rejectUserAction(userId) {
  try {
    const access = await requireSuperAdmin();
    const updated = await updateUserApproval(
      { user_id: userId, admin_status: ADMIN_STATUSES.REJECTED },
      access
    );
    await notifyUserApprovalStatusChange({
      targetEmail: updated.email,
      targetName: updated.fullName,
      adminStatus: updated.adminStatus,
      role: updated.role,
    });
    revalidateUserRoutes();
    return { ok: true, data: updated };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function updateUserAccessAction(payload) {
  try {
    const access = await requireSuperAdmin();
    const updated = await updateUserAccess(payload, access);
    await notifyUserApprovalStatusChange({
      targetEmail: updated.email,
      targetName: updated.fullName,
      adminStatus: updated.adminStatus,
      role: updated.role,
    });
    revalidateUserRoutes();
    return { ok: true, data: updated };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function listAuditLogsAction(filters = {}) {
  try {
    const access = await requirePermission(PERMISSIONS.AUDIT_VIEW);
    const data = await listAuditLogs(filters, access);
    return { ok: true, data };
  } catch (err) {
    return handleActionError(err);
  }
}
