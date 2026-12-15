'use client';

import {
  canManageAnyWing,
  canManageWing,
  hasAnyPermission,
  hasPermission,
} from '@/lib/auth/permissions';

/**
 * Client-side wrapper that renders children only if the current admin access
 * satisfies the required permission(s) and optional wing scope.
 */
export default function PermissionGate({
  access,
  permission,
  requireAll = false,
  wingId,
  wingIds,
  fallback = null,
  children,
}) {
  if (!access) return fallback;

  if (permission) {
    const perms = Array.isArray(permission) ? permission : [permission];
    const allowed = requireAll
      ? perms.every((p) => hasPermission(access, p))
      : hasAnyPermission(access, perms);
    if (!allowed) return fallback;
  }

  if (wingId && !canManageWing(access, wingId)) {
    return fallback;
  }

  if (Array.isArray(wingIds) && wingIds.length > 0 && !canManageAnyWing(access, wingIds)) {
    return fallback;
  }

  return children;
}
