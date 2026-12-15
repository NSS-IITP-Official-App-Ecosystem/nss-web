import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ADMIN_STATUSES,
  ALL_PERMISSION_KEYS,
  PERMISSIONS,
  ROLE_PRESETS,
  ROLES,
} from '../lib/auth/constants.js';
import {
  canManageAnyWing,
  canManageWing,
  getSessionFromDate,
  hasPermission,
  isApprovedAdmin,
  isIitpEmail,
  isSuperAdmin,
} from '../lib/auth/permissions.js';
import {
  buildEventMediaPath,
  detectMediaSource,
  extractGoogleDriveFileId,
  normalizeMediaUrl,
} from '../lib/storage/event-media.js';
import {
  adminLoginSchema,
  adminRegisterSchema,
} from '../lib/validators/auth.schema.js';
import { eventSchema } from '../lib/validators/event.schema.js';
import { megaEventSchema } from '../lib/validators/mega-event.schema.js';
import { userAccessSchema } from '../lib/validators/admin-user.schema.js';

test('isIitpEmail enforces @iitp.ac.in strictly', () => {
  assert.equal(isIitpEmail('student_2401cs01@iitp.ac.in'), true);
  assert.equal(isIitpEmail('  PIC_NSS@IITP.AC.IN  '), true);
  assert.equal(isIitpEmail('user@outlook.com'), false);
  assert.equal(isIitpEmail('user@fakeiitp.ac.in'), false);
  assert.equal(isIitpEmail('@iitp.ac.in'), false);
  assert.equal(isIitpEmail(''), false);
});

test('permission and wing scoping checks respect approval status and role', () => {
  const pendingSuper = {
    role: ROLES.SUPER_ADMIN,
    adminStatus: ADMIN_STATUSES.PENDING,
    permissions: ['*'],
    allWings: true,
    allowedWingIds: [],
  };
  assert.equal(isApprovedAdmin(pendingSuper), false);
  assert.equal(isSuperAdmin(pendingSuper), false);
  assert.equal(hasPermission(pendingSuper, PERMISSIONS.EVENTS_VIEW), false);

  const envSec = {
    role: ROLES.CELL_SECRETARY,
    adminStatus: ADMIN_STATUSES.APPROVED,
    permissions: [PERMISSIONS.EVENTS_VIEW, PERMISSIONS.EVENTS_CREATE, PERMISSIONS.MEDIA_MANAGE],
    allWings: false,
    allowedWingIds: ['w-environment'],
  };
  assert.equal(isApprovedAdmin(envSec), true);
  assert.equal(isSuperAdmin(envSec), false);
  assert.equal(hasPermission(envSec, PERMISSIONS.EVENTS_CREATE), true);
  assert.equal(hasPermission(envSec, PERMISSIONS.EVENTS_DELETE), false);
  assert.equal(hasPermission(envSec, PERMISSIONS.USERS_APPROVE), false);
  assert.equal(canManageWing(envSec, 'w-environment'), true);
  assert.equal(canManageWing(envSec, 'w-prerna'), false);
  assert.equal(canManageAnyWing(envSec, ['w-prerna', 'w-environment']), true);
  assert.equal(canManageAnyWing(envSec, ['w-prerna']), false);
});

test('Google Drive link normalization and structured storage path generation', () => {
  const shareUrl = 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=drive_link';
  assert.equal(extractGoogleDriveFileId(shareUrl), '1AbCdEfGhIjKlMnOpQrStUvWxYz');
  assert.equal(
    normalizeMediaUrl(shareUrl),
    'https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQrStUvWxYz&sz=w1600'
  );
  assert.equal(detectMediaSource(normalizeMediaUrl(shareUrl)), 'drive');
  assert.equal(detectMediaSource('events/2025-2026/dnc/opening'), 'repo');

  const path = buildEventMediaPath({
    session: '2026-2027',
    wingSlug: 'environment',
    eventSlugOrId: 'Tree Plantation Drive!',
    fileName: 'IMG_2026.JPG',
    timestamp: 1730000000000,
  });
  assert.equal(
    path,
    'events/2026-2027/environment/tree-plantation-drive/1730000000000-img-2026.webp'
  );
  assert.equal(getSessionFromDate('2026-10-01T10:00:00Z'), '2026-2027');
  assert.equal(getSessionFromDate('2026-03-15T10:00:00Z'), '2025-2026');
});

test('Zod validators enforce domain, event, mega-event, and user access rules', () => {
  assert.equal(
    adminLoginSchema.safeParse({ email: 'bad@gmail.com', password: 'password123' }).success,
    false
  );
  assert.equal(
    adminLoginSchema.safeParse({ email: 'nss@iitp.ac.in', password: 'password123' }).success,
    true
  );
  assert.equal(
    adminRegisterSchema.safeParse({
      fullName: 'Test Student',
      email: 'test@iitp.ac.in',
      password: 'password123',
      confirmPassword: 'different',
    }).success,
    false
  );

  assert.equal(
    eventSchema.safeParse({
      title: 'Cleanliness Drive',
      details: 'Campus cleanliness drive with student volunteers.',
      wing_ids: ['w-environment'],
    }).success,
    true
  );
  assert.equal(
    eventSchema.safeParse({
      title: 'Cleanliness Drive',
      details: 'Campus cleanliness drive with student volunteers.',
      wing_ids: [],
    }).success,
    false
  );

  assert.equal(
    megaEventSchema.safeParse({
      title: 'Swachhata Hi Seva',
      start_date: '2026-10-05',
      end_date: '2026-10-01',
      events: ['e1'],
    }).success,
    false
  );

  assert.equal(
    userAccessSchema.safeParse({
      user_id: 'u1',
      role: ROLES.CELL_SECRETARY,
      admin_status: ADMIN_STATUSES.APPROVED,
      permissions: [PERMISSIONS.EVENTS_VIEW],
      all_wings: false,
      allowed_wing_ids: [],
    }).success,
    false
  );
});

test('all 5 ROLE_PRESETS define valid permissions and exclusive Super Admin user management', () => {
  const expectedRoles = [
    ROLES.SUPER_ADMIN,
    ROLES.PIC,
    ROLES.GENERAL_SECRETARY,
    ROLES.CELL_SECRETARY,
    ROLES.VOLUNTEER,
  ];
  for (const role of expectedRoles) {
    const preset = ROLE_PRESETS[role];
    assert.ok(preset, `Missing preset for role: ${role}`);
    assert.ok(Array.isArray(preset.permissions) && preset.permissions.length > 0);
    for (const perm of preset.permissions) {
      assert.ok(ALL_PERMISSION_KEYS.includes(perm), `Unknown permission ${perm} in ${role}`);
    }
    assert.equal(preset.canManageUsers, role === ROLES.SUPER_ADMIN);
  }
  assert.equal(ROLE_PRESETS[ROLES.CELL_SECRETARY].allWings, false);
  assert.equal(ROLE_PRESETS[ROLES.VOLUNTEER].allWings, false);
  assert.equal(ROLE_PRESETS[ROLES.SUPER_ADMIN].allWings, true);
  assert.equal(ROLE_PRESETS[ROLES.PIC].allWings, true);
  assert.equal(ROLE_PRESETS[ROLES.GENERAL_SECRETARY].allWings, true);
});
