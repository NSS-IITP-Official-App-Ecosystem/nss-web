import {
  ADMIN_STATUSES,
  ALL_PERMISSION_KEYS,
  ROLES,
} from './constants.js';
import {
  canManageAnyWing,
  canManageWing,
  hasAnyPermission,
  hasPermission,
  isApprovedAdmin,
  isIitpEmail,
  isSuperAdmin,
} from './permissions.js';

async function getServerSupabaseClient() {
  const { createClient } = await import('../../utils/supabase/server.js');
  return createClient();
}

export class AdminAuthError extends Error {
  constructor(message = 'Authentication required.', code = 'UNAUTHENTICATED', status = 401) {
    super(message);
    this.name = 'AdminAuthError';
    this.code = code;
    this.status = status;
  }
}

export class AdminForbiddenError extends Error {
  constructor(message = 'You do not have permission to perform this action.', code = 'FORBIDDEN', status = 403) {
    super(message);
    this.name = 'AdminForbiddenError';
    this.code = code;
    this.status = status;
  }
}

/**
 * Checks whether a PostgREST/Postgres error indicates a missing table or column
 * (e.g., before the admin RBAC migration SQL is applied).
 * @param {object|null|undefined} error
 * @returns {boolean}
 */
export function isMissingSchemaObjectError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the')
  );
}

/**
 * Resolves the current authenticated user's profile, approval status, granular permissions,
 * and wing scope on the server using verified Supabase Auth (`getUser()`).
 *
 * Returns `null` when unauthenticated or when the email domain is not `@iitp.ac.in`.
 *
 * @param {object} [options]
 * @param {object} [options.supabase] - Optional pre-created server Supabase client (useful in tests)
 * @returns {Promise<object|null>}
 */
export async function getCurrentAccess({ supabase: providedClient } = {}) {
  const supabase = providedClient || (await getServerSupabaseClient());

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user || !isIitpEmail(user.email)) {
    return null;
  }

  // Fetch profile; gracefully handle un-migrated schema lacking admin_status/approved_* columns.
  let profile = null;
  let schemaReady = true;

  const { data: fullProfile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, email, roll_number, phone_number, role, admin_status, approved_by, approved_at, created_at, updated_at')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError && isMissingSchemaObjectError(profileError)) {
    schemaReady = false;
    const { data: baseProfile } = await supabase
      .from('profiles')
      .select('id, full_name, email, roll_number, phone_number, role, created_at, updated_at')
      .eq('id', user.id)
      .maybeSingle();
    profile = baseProfile || null;
  } else if (!profileError) {
    profile = fullProfile || null;
  }

  // Fetch granular permissions from public.user_permissions if the table exists.
  let userPermRow = null;
  const { data: permData, error: permError } = await supabase
    .from('user_permissions')
    .select('user_id, permissions, all_wings, allowed_wing_ids, updated_by, updated_at')
    .eq('user_id', user.id)
    .maybeSingle();

  if (permError && isMissingSchemaObjectError(permError)) {
    schemaReady = false;
  } else if (!permError) {
    userPermRow = permData || null;
  }

  const role = profile?.role || ROLES.VOLUNTEER;
  // Fail closed: if admin_status column does not exist yet, treat status as pending.
  const adminStatus = profile?.admin_status || ADMIN_STATUSES.PENDING;

  // Super Admin always retains full permissions and all-wing scope once approved.
  const isApprovedSuper =
    adminStatus === ADMIN_STATUSES.APPROVED && role === ROLES.SUPER_ADMIN;

  const permissions = isApprovedSuper
    ? [...ALL_PERMISSION_KEYS]
    : Array.isArray(userPermRow?.permissions)
      ? userPermRow.permissions
      : [];

  const allWings = isApprovedSuper ? true : Boolean(userPermRow?.all_wings);
  const allowedWingIds =
    isApprovedSuper || allWings
      ? []
      : Array.isArray(userPermRow?.allowed_wing_ids)
        ? userPermRow.allowed_wing_ids
        : [];

  return {
    id: user.id,
    userId: user.id,
    email: user.email,
    fullName:
      profile?.full_name ||
      user.user_metadata?.full_name ||
      user.email.split('@')[0],
    rollNumber: profile?.roll_number || user.user_metadata?.roll_number || '',
    phoneNumber: profile?.phone_number || '',
    role,
    adminStatus,
    admin_status: adminStatus,
    permissions,
    allWings,
    all_wings: allWings,
    allowedWingIds,
    allowed_wing_ids: allowedWingIds,
    approvedBy: profile?.approved_by || null,
    approvedAt: profile?.approved_at || null,
    schemaReady,
  };
}

/**
 * Ensures the request has an authenticated `@iitp.ac.in` session.
 * @param {object} [options]
 * @param {boolean} [options.redirectOnFail=false]
 * @param {object} [options.supabase]
 */
export async function requireAuthenticatedIitpUser({
  redirectOnFail = false,
  supabase,
} = {}) {
  const access = await getCurrentAccess({ supabase });
  if (!access) {
    if (redirectOnFail) {
      const { redirect } = await import('next/navigation');
      redirect('/admin/login');
    }
    throw new AdminAuthError(
      'Institutional @iitp.ac.in authentication is required.',
      'UNAUTHENTICATED',
      401
    );
  }
  return access;
}

/**
 * Ensures the current user is authenticated with `@iitp.ac.in` AND has `admin_status === 'approved'`.
 * @param {object} [options]
 * @param {boolean} [options.redirectOnFail=false]
 * @param {object} [options.supabase]
 */
export async function requireApprovedAdmin({
  redirectOnFail = false,
  supabase,
} = {}) {
  const access = await requireAuthenticatedIitpUser({ redirectOnFail, supabase });
  if (!isApprovedAdmin(access)) {
    if (redirectOnFail) {
      const { redirect } = await import('next/navigation');
      redirect('/admin/pending');
    }
    throw new AdminForbiddenError(
      access.adminStatus === ADMIN_STATUSES.REJECTED
        ? 'Your admin access request was declined.'
        : 'Your admin account is pending Super Admin approval.',
      'NOT_APPROVED',
      403
    );
  }
  return access;
}

/**
 * Ensures the current user is an approved admin with the required granular permission.
 * @param {string} permission
 * @param {object} [options]
 */
export async function requirePermission(permission, options = {}) {
  const access = await requireApprovedAdmin(options);
  if (!hasPermission(access, permission)) {
    throw new AdminForbiddenError(
      `Missing required permission: ${permission}`,
      'MISSING_PERMISSION',
      403
    );
  }
  return access;
}

/**
 * Ensures the current user is an approved admin holding at least one of the listed permissions.
 * @param {string[]} permissions
 * @param {object} [options]
 */
export async function requireAnyPermission(permissions = [], options = {}) {
  const access = await requireApprovedAdmin(options);
  if (!hasAnyPermission(access, permissions)) {
    throw new AdminForbiddenError(
      'You do not have any of the required permissions for this action.',
      'MISSING_PERMISSION',
      403
    );
  }
  return access;
}

/**
 * Ensures the current user is an approved Super Admin.
 * @param {object} [options]
 */
export async function requireSuperAdmin(options = {}) {
  const access = await requireApprovedAdmin(options);
  if (!isSuperAdmin(access)) {
    throw new AdminForbiddenError(
      'Super Admin privileges are required for this operation.',
      'SUPER_ADMIN_REQUIRED',
      403
    );
  }
  return access;
}

/**
 * Verifies wing scope against an access object.
 * - `mode = 'all'`: user must be allowed to manage every wing in `wingIds` (used on create/assign).
 * - `mode = 'any'`: user must be allowed to manage at least one wing in `wingIds`.
 *
 * @param {object} access
 * @param {string[]} wingIds
 * @param {'all'|'any'} [mode='all']
 */
export function assertWingScope(access, wingIds = [], mode = 'all') {
  if (!isApprovedAdmin(access)) {
    throw new AdminForbiddenError('Admin approval is required.', 'NOT_APPROVED', 403);
  }
  if (access.role === ROLES.SUPER_ADMIN || access.allWings) {
    return true;
  }
  if (!Array.isArray(wingIds) || wingIds.length === 0) {
    throw new AdminForbiddenError(
      'Wing assignment is required for wing-scoped admins.',
      'WING_SCOPE_DENIED',
      403
    );
  }

  const allowed =
    mode === 'any'
      ? canManageAnyWing(access, wingIds)
      : wingIds.every((id) => canManageWing(access, id));

  if (!allowed) {
    throw new AdminForbiddenError(
      'You do not have access to manage one or more selected wings.',
      'WING_SCOPE_DENIED',
      403
    );
  }
  return true;
}
