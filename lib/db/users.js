import {
  ADMIN_STATUSES,
  ALL_PERMISSION_KEYS,
  PERMISSIONS,
  ROLE_PRESETS,
  ROLES,
} from '../auth/constants.js';
import {
  hasAnyPermission,
  hasPermission,
  isIitpEmail,
  isSuperAdmin,
} from '../auth/permissions.js';
import {
  AdminForbiddenError,
  isMissingSchemaObjectError,
} from '../auth/guards.js';
import {
  userAccessSchema,
  userApprovalSchema,
} from '../validators/admin-user.schema.js';
import { updateProfileSchema } from '../validators/auth.schema.js';

async function getServerSupabaseClient() {
  const { createClient } = await import('../../utils/supabase/server.js');
  return createClient();
}

export class DatabaseSchemaError extends Error {
  constructor(
    message = 'Admin RBAC database migration is required (missing user_permissions table or profiles.admin_status column).'
  ) {
    super(message);
    this.name = 'DatabaseSchemaError';
    this.code = 'SCHEMA_MIGRATION_REQUIRED';
  }
}

export class UserValidationError extends Error {
  constructor(message, fieldErrors = {}) {
    super(message);
    this.name = 'UserValidationError';
    this.code = 'VALIDATION_ERROR';
    this.fieldErrors = fieldErrors;
  }
}

export class UserNotFoundError extends Error {
  constructor(message = 'User profile not found.') {
    super(message);
    this.name = 'UserNotFoundError';
    this.code = 'NOT_FOUND';
  }
}

function mergeProfileAndPermissions(profile, permRow) {
  const role = profile.role || ROLES.VOLUNTEER;
  const adminStatus = profile.admin_status || ADMIN_STATUSES.PENDING;
  const isSuper = role === ROLES.SUPER_ADMIN;

  return {
    id: profile.id,
    fullName: profile.full_name,
    email: profile.email,
    rollNumber: profile.roll_number || '',
    phoneNumber: profile.phone_number || '',
    role,
    adminStatus,
    admin_status: adminStatus,
    permissions: isSuper
      ? [...ALL_PERMISSION_KEYS]
      : Array.isArray(permRow?.permissions)
        ? permRow.permissions
        : [],
    allWings: isSuper ? true : Boolean(permRow?.all_wings),
    all_wings: isSuper ? true : Boolean(permRow?.all_wings),
    allowedWingIds:
      isSuper || permRow?.all_wings
        ? []
        : Array.isArray(permRow?.allowed_wing_ids)
          ? permRow.allowed_wing_ids
          : [],
    allowed_wing_ids:
      isSuper || permRow?.all_wings
        ? []
        : Array.isArray(permRow?.allowed_wing_ids)
          ? permRow.allowed_wing_ids
          : [],
    approvedBy: profile.approved_by || null,
    approvedAt: profile.approved_at || null,
    requestedAt: profile.created_at,
    createdAt: profile.created_at,
    updatedAt: profile.updated_at,
  };
}

export async function listAdminUsers(
  { status, search } = {},
  access,
  supabaseClient
) {
  if (
    !isSuperAdmin(access) &&
    !hasAnyPermission(access, [PERMISSIONS.USERS_APPROVE, PERMISSIONS.ROLES_MANAGE])
  ) {
    throw new AdminForbiddenError(
      'Super Admin or user management permissions are required.'
    );
  }

  const supabase = supabaseClient || (await getServerSupabaseClient());
  let schemaReady = true;
  let profiles = [];

  const { data: fullProfiles, error: profileError } = await supabase
    .from('profiles')
    .select(
      'id, full_name, roll_number, email, phone_number, role, admin_status, approved_by, approved_at, created_at, updated_at'
    )
    .order('created_at', { ascending: false });

  if (profileError && isMissingSchemaObjectError(profileError)) {
    schemaReady = false;
    const { data: baseProfiles, error: baseError } = await supabase
      .from('profiles')
      .select('id, full_name, roll_number, email, phone_number, role, created_at, updated_at')
      .order('created_at', { ascending: false });

    if (baseError) {
      throw new Error(`Failed to fetch user profiles: ${baseError.message}`);
    }
    profiles = baseProfiles || [];
  } else if (profileError) {
    throw new Error(`Failed to fetch user profiles: ${profileError.message}`);
  } else {
    profiles = fullProfiles || [];
  }

  const permMap = new Map();
  const { data: permRows, error: permError } = await supabase
    .from('user_permissions')
    .select('user_id, permissions, all_wings, allowed_wing_ids, updated_by, updated_at');

  if (permError && isMissingSchemaObjectError(permError)) {
    schemaReady = false;
  } else if (permError) {
    throw new Error(`Failed to fetch user permissions: ${permError.message}`);
  } else {
    for (const row of permRows || []) {
      permMap.set(row.user_id, row);
    }
  }

  let users = profiles.map((p) =>
    mergeProfileAndPermissions(p, permMap.get(p.id))
  );

  if (status && status !== 'all') {
    users = users.filter((u) => u.adminStatus === status);
  }

  if (search && typeof search === 'string' && search.trim()) {
    const q = search.trim().toLowerCase();
    users = users.filter(
      (u) =>
        u.fullName?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.rollNumber?.toLowerCase().includes(q)
    );
  }

  return { users, schemaReady };
}

export async function updateUserApproval(input, access, supabaseClient) {
  if (
    !isSuperAdmin(access) ||
    !hasPermission(access, PERMISSIONS.USERS_APPROVE)
  ) {
    throw new AdminForbiddenError(
      'Only an approved Super Admin with users:approve permission can approve or reject accounts.'
    );
  }

  const parsed = userApprovalSchema.safeParse(input);
  if (!parsed.success) {
    throw new UserValidationError(
      parsed.error.issues[0]?.message || 'Invalid approval payload.'
    );
  }

  const { user_id: userId, admin_status: nextStatus } = parsed.data;
  if (userId === access.id && nextStatus !== ADMIN_STATUSES.APPROVED) {
    throw new AdminForbiddenError(
      'You cannot revoke or reject your own active Super Admin account.'
    );
  }

  const supabase = supabaseClient || (await getServerSupabaseClient());

  const { data: targetProfile, error: findError } = await supabase
    .from('profiles')
    .select('id, email, role')
    .eq('id', userId)
    .maybeSingle();

  if (findError) {
    throw new Error(`Failed to locate user profile: ${findError.message}`);
  }
  if (!targetProfile) {
    throw new UserNotFoundError();
  }
  if (!isIitpEmail(targetProfile.email)) {
    throw new UserValidationError(
      'Only @iitp.ac.in institutional email accounts are eligible for admin approval.',
      { email: 'Email must end with @iitp.ac.in' }
    );
  }

  const nowIso = new Date().toISOString();
  const updateFields = {
    admin_status: nextStatus,
    approved_by: nextStatus === ADMIN_STATUSES.APPROVED ? access.id : null,
    approved_at: nextStatus === ADMIN_STATUSES.APPROVED ? nowIso : null,
    updated_at: nowIso,
  };

  const { data: updatedProfile, error: updateError } = await supabase
    .from('profiles')
    .update(updateFields)
    .eq('id', userId)
    .select(
      'id, full_name, roll_number, email, phone_number, role, admin_status, approved_by, approved_at, created_at, updated_at'
    )
    .single();

  if (updateError) {
    if (isMissingSchemaObjectError(updateError)) {
      throw new DatabaseSchemaError();
    }
    throw new Error(`Failed to update user approval status: ${updateError.message}`);
  }

  let permRow = null;
  const { data: existingPerm, error: permLookupErr } = await supabase
    .from('user_permissions')
    .select('user_id, permissions, all_wings, allowed_wing_ids')
    .eq('user_id', userId)
    .maybeSingle();

  if (permLookupErr && isMissingSchemaObjectError(permLookupErr)) {
    throw new DatabaseSchemaError();
  }

  permRow = existingPerm || null;

  if (nextStatus === ADMIN_STATUSES.APPROVED && !permRow) {
    const preset =
      ROLE_PRESETS[targetProfile.role] || ROLE_PRESETS[ROLES.VOLUNTEER];

    const { data: insertedPerm, error: seedErr } = await supabase
      .from('user_permissions')
      .upsert(
        {
          user_id: userId,
          permissions: [...preset.permissions],
          all_wings: Boolean(preset.allWings),
          allowed_wing_ids: [],
          updated_by: access.id,
          updated_at: nowIso,
        },
        { onConflict: 'user_id' }
      )
      .select('user_id, permissions, all_wings, allowed_wing_ids')
      .single();

    if (seedErr) {
      if (isMissingSchemaObjectError(seedErr)) {
        throw new DatabaseSchemaError();
      }
      throw new Error(`Failed to seed default user permissions: ${seedErr.message}`);
    }
    permRow = insertedPerm;
  }

  return mergeProfileAndPermissions(updatedProfile, permRow);
}

export async function updateUserAccess(input, access, supabaseClient) {
  if (
    !isSuperAdmin(access) ||
    !hasPermission(access, PERMISSIONS.ROLES_MANAGE)
  ) {
    throw new AdminForbiddenError(
      'Only an approved Super Admin with roles:manage permission can update user roles and permissions.'
    );
  }

  const parsed = userAccessSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path?.[0] || 'form';
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    throw new UserValidationError(
      parsed.error.issues[0]?.message || 'Invalid user access payload.',
      fieldErrors
    );
  }

  const payload = parsed.data;
  if (
    payload.user_id === access.id &&
    (payload.role !== ROLES.SUPER_ADMIN ||
      payload.admin_status !== ADMIN_STATUSES.APPROVED)
  ) {
    throw new AdminForbiddenError(
      'You cannot downgrade your own Super Admin role or approval status.'
    );
  }

  const supabase = supabaseClient || (await getServerSupabaseClient());

  const { data: targetProfile, error: findError } = await supabase
    .from('profiles')
    .select('id, email, role')
    .eq('id', payload.user_id)
    .maybeSingle();

  if (findError) {
    throw new Error(`Failed to locate user profile: ${findError.message}`);
  }
  if (!targetProfile) {
    throw new UserNotFoundError();
  }
  if (!isIitpEmail(targetProfile.email)) {
    throw new UserValidationError(
      'Only @iitp.ac.in institutional email accounts can be granted admin roles or access.',
      { email: 'Email must end with @iitp.ac.in' }
    );
  }

  const nowIso = new Date().toISOString();

  const isTargetSuper = payload.role === ROLES.SUPER_ADMIN;
  const finalPermissions = isTargetSuper
    ? [...ALL_PERMISSION_KEYS]
    : [...new Set(payload.permissions)];
  const finalAllWings = isTargetSuper ? true : Boolean(payload.all_wings);
  const finalAllowedWingIds =
    isTargetSuper || finalAllWings
      ? []
      : [...new Set(payload.allowed_wing_ids)];

  const { data: updatedProfile, error: profileErr } = await supabase
    .from('profiles')
    .update({
      role: payload.role,
      admin_status: payload.admin_status,
      approved_by:
        payload.admin_status === ADMIN_STATUSES.APPROVED ? access.id : null,
      approved_at:
        payload.admin_status === ADMIN_STATUSES.APPROVED ? nowIso : null,
      updated_at: nowIso,
    })
    .eq('id', payload.user_id)
    .select(
      'id, full_name, roll_number, email, phone_number, role, admin_status, approved_by, approved_at, created_at, updated_at'
    )
    .maybeSingle();

  if (profileErr) {
    if (isMissingSchemaObjectError(profileErr)) {
      throw new DatabaseSchemaError();
    }
    throw new Error(`Failed to update user profile: ${profileErr.message}`);
  }
  if (!updatedProfile) {
    throw new UserNotFoundError();
  }

  const { data: updatedPerm, error: permErr } = await supabase
    .from('user_permissions')
    .upsert(
      {
        user_id: payload.user_id,
        permissions: finalPermissions,
        all_wings: finalAllWings,
        allowed_wing_ids: finalAllowedWingIds,
        updated_by: access.id,
        updated_at: nowIso,
      },
      { onConflict: 'user_id' }
    )
    .select('user_id, permissions, all_wings, allowed_wing_ids')
    .single();

  if (permErr) {
    if (isMissingSchemaObjectError(permErr)) {
      throw new DatabaseSchemaError();
    }
    throw new Error(`Failed to update user permissions: ${permErr.message}`);
  }

  return mergeProfileAndPermissions(updatedProfile, updatedPerm);
}

export async function listAuditLogs(
  { limit = 50, tableName } = {},
  access,
  supabaseClient
) {
  if (!hasPermission(access, PERMISSIONS.AUDIT_VIEW)) {
    throw new AdminForbiddenError('Missing permission: audit:view');
  }

  const supabase = supabaseClient || (await getServerSupabaseClient());
  let query = supabase
    .from('audit_logs')
    .select('id, actor_id, action, table_name, record_id, old_data, new_data, changed_at')
    .order('changed_at', { ascending: false })
    .limit(limit);

  if (tableName) {
    query = query.eq('table_name', tableName);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Failed to fetch audit logs: ${error.message}`);
  }
  return data || [];
}

/**
 * Allows an authenticated admin user to update their own basic profile details
 * (full_name, roll_number, phone_number) without touching role or admin_status.
 */
export async function updateOwnProfile(input, access, supabaseClient) {
  if (!access?.id) {
    throw new AdminForbiddenError('Authentication required.');
  }

  const parsed = updateProfileSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path?.[0] || 'form';
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    throw new UserValidationError(
      parsed.error.issues[0]?.message || 'Invalid profile details.',
      fieldErrors
    );
  }

  const { fullName, rollNumber, phoneNumber } = parsed.data;
  const supabase = supabaseClient || (await getServerSupabaseClient());

  const { data: updated, error } = await supabase
    .from('profiles')
    .update({
      full_name: fullName,
      roll_number: rollNumber ? rollNumber : null,
      phone_number: phoneNumber ? phoneNumber : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', access.id)
    .select(
      'id, full_name, roll_number, email, phone_number, role, admin_status, approved_by, approved_at, created_at, updated_at'
    )
    .single();

  if (error) {
    throw new Error(`Failed to update profile: ${error.message}`);
  }

  return mergeProfileAndPermissions(updated, {
    permissions: access.permissions || [],
    all_wings: access.allWings,
    allowed_wing_ids: access.allowedWingIds || [],
  });
}
