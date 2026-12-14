import {
  ADMIN_STATUSES,
  ALLOWED_DOMAIN,
  ROLE_PRESETS,
  ROLES,
} from './constants.js';

/**
 * Checks whether an email address belongs to the allowed IIT Patna domain.
 * @param {string} email
 * @returns {boolean}
 */
export function isIitpEmail(email) {
  if (!email || typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  const atIndex = normalized.lastIndexOf('@');
  if (atIndex <= 0) return false;
  const domain = normalized.slice(atIndex + 1);
  return domain === ALLOWED_DOMAIN;
}

/**
 * Normalizes an access object from either snake_case DB rows or camelCase client state.
 * @param {object|null|undefined} access
 */
function normalizeAccess(access) {
  if (!access || typeof access !== 'object') return null;
  const adminStatus = access.adminStatus ?? access.admin_status ?? null;
  const role = access.role ?? null;
  const permissions = Array.isArray(access.permissions) ? access.permissions : [];
  const allWings = Boolean(access.allWings ?? access.all_wings);
  const allowedWingIds = Array.isArray(access.allowedWingIds ?? access.allowed_wing_ids)
    ? (access.allowedWingIds ?? access.allowed_wing_ids)
    : [];

  return {
    adminStatus,
    role,
    permissions,
    allWings,
    allowedWingIds,
  };
}

/**
 * Returns true if the user's admin account is explicitly approved.
 * @param {object|null|undefined} access
 * @returns {boolean}
 */
export function isApprovedAdmin(access) {
  const norm = normalizeAccess(access);
  if (!norm) return false;
  return norm.adminStatus === ADMIN_STATUSES.APPROVED;
}

/**
 * Returns true if the user is an approved Super Admin.
 * @param {object|null|undefined} access
 * @returns {boolean}
 */
export function isSuperAdmin(access) {
  const norm = normalizeAccess(access);
  if (!norm) return false;
  return norm.adminStatus === ADMIN_STATUSES.APPROVED && norm.role === ROLES.SUPER_ADMIN;
}

/**
 * Checks whether an approved admin holds a specific granular permission.
 * @param {object|null|undefined} access
 * @param {string} permission
 * @returns {boolean}
 */
export function hasPermission(access, permission) {
  const norm = normalizeAccess(access);
  if (!norm || norm.adminStatus !== ADMIN_STATUSES.APPROVED) return false;
  if (norm.role === ROLES.SUPER_ADMIN) return true;
  if (norm.permissions.includes('*')) return true;
  return norm.permissions.includes(permission);
}

/**
 * Checks whether an approved admin holds at least one of the listed permissions.
 * @param {object|null|undefined} access
 * @param {string[]} permissions
 * @returns {boolean}
 */
export function hasAnyPermission(access, permissions = []) {
  return permissions.some((perm) => hasPermission(access, perm));
}

/**
 * Checks whether an approved admin is allowed to manage a specific wing.
 * @param {object|null|undefined} access
 * @param {string} wingId
 * @returns {boolean}
 */
export function canManageWing(access, wingId) {
  const norm = normalizeAccess(access);
  if (!norm || norm.adminStatus !== ADMIN_STATUSES.APPROVED) return false;
  if (norm.role === ROLES.SUPER_ADMIN || norm.allWings) return true;
  if (!wingId) return false;
  return norm.allowedWingIds.includes(wingId);
}

/**
 * Checks whether an approved admin can manage at least one wing in a list (e.g. an event's wings).
 * @param {object|null|undefined} access
 * @param {string[]} wingIds
 * @returns {boolean}
 */
export function canManageAnyWing(access, wingIds = []) {
  const norm = normalizeAccess(access);
  if (!norm || norm.adminStatus !== ADMIN_STATUSES.APPROVED) return false;
  if (norm.role === ROLES.SUPER_ADMIN || norm.allWings) return true;
  if (!Array.isArray(wingIds) || wingIds.length === 0) return false;
  return wingIds.some((id) => norm.allowedWingIds.includes(id));
}

/**
 * Returns default permissions and wing scope preset for a given role.
 * @param {string} role
 */
export function getRoleDefaults(role) {
  return (
    ROLE_PRESETS[role] || {
      label: role || 'Unknown',
      shortLabel: role || 'Unknown',
      description: '',
      permissions: [],
      allWings: false,
      canManageUsers: false,
    }
  );
}

/**
 * Derives the NSS academic session string (e.g. "2026-2027") from a date.
 * Academic sessions run July 1 -> June 30.
 * @param {string|Date|null|undefined} dateInput
 * @returns {string}
 */
export function getSessionFromDate(dateInput) {
  const parsed = dateInput ? new Date(dateInput) : new Date();
  const date = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const year = date.getFullYear();
  const month = date.getMonth(); // 0-indexed: 6 is July
  const startYear = month >= 6 ? year : year - 1;
  return `${startYear}-${startYear + 1}`;
}
