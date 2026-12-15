export const ALLOWED_DOMAIN = 'iitp.ac.in';

export const ADMIN_STATUSES = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
};

export const PERMISSIONS = {
  EVENTS_VIEW: 'events:view',
  EVENTS_CREATE: 'events:create',
  EVENTS_UPDATE: 'events:update',
  EVENTS_DELETE: 'events:delete',
  MEGA_EVENTS_MANAGE: 'mega_events:manage',
  MEDIA_MANAGE: 'media:manage',
  USERS_APPROVE: 'users:approve',
  ROLES_MANAGE: 'roles:manage',
  AUDIT_VIEW: 'audit:view',
};

export const PERMISSION_DEFINITIONS = [
  {
    key: PERMISSIONS.EVENTS_VIEW,
    label: 'View Events',
    description: 'View events and mega events in the admin panel',
    category: 'Events',
    superAdminOnly: false,
  },
  {
    key: PERMISSIONS.EVENTS_CREATE,
    label: 'Create Events',
    description: 'Create new events within allowed wings',
    category: 'Events',
    superAdminOnly: false,
  },
  {
    key: PERMISSIONS.EVENTS_UPDATE,
    label: 'Edit Events',
    description: 'Edit existing events within allowed wings',
    category: 'Events',
    superAdminOnly: false,
  },
  {
    key: PERMISSIONS.EVENTS_DELETE,
    label: 'Delete Events',
    description: 'Delete events within allowed wings',
    category: 'Events',
    superAdminOnly: false,
  },
  {
    key: PERMISSIONS.MEGA_EVENTS_MANAGE,
    label: 'Manage Mega Events',
    description: 'Create, edit, and delete Mega Events (event collections)',
    category: 'Events',
    superAdminOnly: false,
  },
  {
    key: PERMISSIONS.MEDIA_MANAGE,
    label: 'Manage Media',
    description: 'Upload, attach, and remove event media',
    category: 'Media',
    superAdminOnly: false,
  },
  {
    key: PERMISSIONS.USERS_APPROVE,
    label: 'Approve Users',
    description: 'View pending users and approve or reject accounts',
    category: 'Administration',
    superAdminOnly: true,
  },
  {
    key: PERMISSIONS.ROLES_MANAGE,
    label: 'Manage Roles & Wings',
    description: 'Assign roles, granular permissions, and wing access',
    category: 'Administration',
    superAdminOnly: true,
  },
  {
    key: PERMISSIONS.AUDIT_VIEW,
    label: 'View Audit Logs',
    description: 'View system audit logs',
    category: 'Administration',
    superAdminOnly: false,
  },
];

export const ALL_PERMISSION_KEYS = PERMISSION_DEFINITIONS.map((p) => p.key);

export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  PIC: 'pic',
  GENERAL_SECRETARY: 'general_secretary',
  CELL_SECRETARY: 'cell_secretary',
  VOLUNTEER: 'volunteer',
};

export const ROLE_PRESETS = {
  [ROLES.SUPER_ADMIN]: {
    label: 'Super Admin',
    shortLabel: 'Super Admin',
    description: 'Full access across all wings, events, user approvals, and role management.',
    permissions: [...ALL_PERMISSION_KEYS],
    allWings: true,
    canManageUsers: true,
  },
  [ROLES.PIC]: {
    label: 'Professor in Charge (PIC)',
    shortLabel: 'PIC',
    description: 'Full event, mega event, media, and audit log access across all wings.',
    permissions: [
      PERMISSIONS.EVENTS_VIEW,
      PERMISSIONS.EVENTS_CREATE,
      PERMISSIONS.EVENTS_UPDATE,
      PERMISSIONS.EVENTS_DELETE,
      PERMISSIONS.MEGA_EVENTS_MANAGE,
      PERMISSIONS.MEDIA_MANAGE,
      PERMISSIONS.AUDIT_VIEW,
    ],
    allWings: true,
    canManageUsers: false,
  },
  [ROLES.GENERAL_SECRETARY]: {
    label: 'General Secretary',
    shortLabel: 'Gen. Sec.',
    description: 'Create/edit events, manage mega events and media across all wings.',
    permissions: [
      PERMISSIONS.EVENTS_VIEW,
      PERMISSIONS.EVENTS_CREATE,
      PERMISSIONS.EVENTS_UPDATE,
      PERMISSIONS.MEGA_EVENTS_MANAGE,
      PERMISSIONS.MEDIA_MANAGE,
    ],
    allWings: true,
    canManageUsers: false,
  },
  [ROLES.CELL_SECRETARY]: {
    label: 'Cell Secretary',
    shortLabel: 'Cell Sec.',
    description: 'Create/edit events and manage media for assigned wing(s) only.',
    permissions: [
      PERMISSIONS.EVENTS_VIEW,
      PERMISSIONS.EVENTS_CREATE,
      PERMISSIONS.EVENTS_UPDATE,
      PERMISSIONS.MEDIA_MANAGE,
    ],
    allWings: false,
    canManageUsers: false,
  },
  [ROLES.VOLUNTEER]: {
    label: 'Volunteer',
    shortLabel: 'Volunteer',
    description: 'Read-only event visibility for assigned wing(s).',
    permissions: [PERMISSIONS.EVENTS_VIEW],
    allWings: false,
    canManageUsers: false,
  },
};

export const ASSIGNABLE_ROLES = [
  ROLES.SUPER_ADMIN,
  ROLES.PIC,
  ROLES.GENERAL_SECRETARY,
  ROLES.CELL_SECRETARY,
  ROLES.VOLUNTEER,
];
