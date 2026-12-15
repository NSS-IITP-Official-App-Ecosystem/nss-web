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
  AdminAuthError,
  AdminForbiddenError,
  assertWingScope,
  getCurrentAccess,
  requireApprovedAdmin,
  requireAuthenticatedIitpUser,
  requirePermission,
  requireSuperAdmin,
} from '../lib/auth/guards.js';
import {
  getSafeAdminNext,
  resolveOAuthCallback,
} from '../lib/auth/oauth.js';
import {
  notifySuperAdminsOfPendingRequest,
  notifyUserApprovalStatusChange,
} from '../lib/email/admin-notifications.js';
import {
  createEvent,
  deleteEvent,
  updateEvent,
} from '../lib/db/events.js';
import {
  createMegaEvent,
  deleteMegaEvent,
  updateMegaEvent,
} from '../lib/db/mega-events.js';
import {
  DatabaseSchemaError,
  UserValidationError,
  listAdminUsers,
  updateUserAccess,
  updateUserApproval,
} from '../lib/db/users.js';
import {
  extractStoragePathFromPublicUrl,
  normalizeMediaUrl,
} from '../lib/storage/event-media.js';

function createQueryChain(resolver) {
  const state = {
    op: 'select',
    filters: {},
    payload: null,
  };
  const chain = {
    select() {
      return chain;
    },
    insert(payload) {
      state.op = 'insert';
      state.payload = payload;
      return chain;
    },
    update(payload) {
      state.op = 'update';
      state.payload = payload;
      return chain;
    },
    upsert(payload) {
      state.op = 'upsert';
      state.payload = payload;
      return chain;
    },
    delete() {
      state.op = 'delete';
      return chain;
    },
    eq(col, val) {
      state.filters[col] = val;
      return chain;
    },
    in(col, vals) {
      state.filters[`in:${col}`] = vals;
      return chain;
    },
    order() {
      return chain;
    },
    limit() {
      return chain;
    },
    range() {
      return chain;
    },
    maybeSingle() {
      return Promise.resolve(resolver({ ...state, singleMode: 'maybeSingle' }));
    },
    single() {
      return Promise.resolve(resolver({ ...state, singleMode: 'single' }));
    },
    then(onFulfilled, onRejected) {
      return Promise.resolve(resolver({ ...state, singleMode: 'many' })).then(
        onFulfilled,
        onRejected
      );
    },
  };
  return chain;
}

function createMockSupabase({ user = null, tables = {}, storageRemoved = [] } = {}) {
  return {
    auth: {
      async getUser() {
        return { data: { user }, error: null };
      },
    },
    from(table) {
      return createQueryChain((ctx) => {
        const handler = tables[table];
        if (typeof handler === 'function') {
          return handler(ctx);
        }
        return { data: null, error: null };
      });
    },
    storage: {
      from() {
        return {
          async remove(paths) {
            storageRemoved.push(...paths);
            return { error: null };
          },
        };
      },
    },
  };
}

test('getCurrentAccess enforces @iitp.ac.in and fails closed when RBAC schema is missing', async () => {
  const unauthClient = createMockSupabase({ user: null });
  assert.equal(await getCurrentAccess({ supabase: unauthClient }), null);

  const externalUserClient = createMockSupabase({
    user: { id: 'u-ext', email: 'someone@gmail.com' },
  });
  assert.equal(await getCurrentAccess({ supabase: externalUserClient }), null);

  const unmigratedClient = createMockSupabase({
    user: { id: 'u-1', email: 'student@iitp.ac.in', user_metadata: { full_name: 'Student' } },
    tables: {
      profiles: (ctx) => {
        if (ctx.singleMode === 'maybeSingle') {
          return {
            data: null,
            error: { code: '42703', message: 'column profiles.admin_status does not exist' },
          };
        }
        return { data: null, error: null };
      },
      user_permissions: () => ({
        data: null,
        error: { code: '42P01', message: 'relation "public.user_permissions" does not exist' },
      }),
    },
  });

  const access = await getCurrentAccess({ supabase: unmigratedClient });
  assert.ok(access);
  assert.equal(access.adminStatus, ADMIN_STATUSES.PENDING);
  assert.equal(access.schemaReady, false);
  assert.deepEqual(access.permissions, []);
});

test('server guards enforce authentication, approval, permissions, super_admin, and wing scope', async () => {
  const unauthClient = createMockSupabase({ user: null });
  await assert.rejects(
    () => requireAuthenticatedIitpUser({ supabase: unauthClient }),
    AdminAuthError
  );

  const pendingClient = createMockSupabase({
    user: { id: 'u-pend', email: 'pending@iitp.ac.in' },
    tables: {
      profiles: () => ({
        data: { id: 'u-pend', role: ROLES.CELL_SECRETARY, admin_status: ADMIN_STATUSES.PENDING },
        error: null,
      }),
      user_permissions: () => ({ data: null, error: null }),
    },
  });
  await assert.rejects(
    () => requireApprovedAdmin({ supabase: pendingClient }),
    AdminForbiddenError
  );

  const envSecClient = createMockSupabase({
    user: { id: 'u-env', email: 'env@iitp.ac.in' },
    tables: {
      profiles: () => ({
        data: { id: 'u-env', role: ROLES.CELL_SECRETARY, admin_status: ADMIN_STATUSES.APPROVED },
        error: null,
      }),
      user_permissions: () => ({
        data: {
          user_id: 'u-env',
          permissions: [PERMISSIONS.EVENTS_VIEW, PERMISSIONS.EVENTS_CREATE],
          all_wings: false,
          allowed_wing_ids: ['w-env'],
        },
        error: null,
      }),
    },
  });

  const envAccess = await requirePermission(PERMISSIONS.EVENTS_CREATE, {
    supabase: envSecClient,
  });
  assert.equal(envAccess.role, ROLES.CELL_SECRETARY);
  assert.equal(assertWingScope(envAccess, ['w-env'], 'all'), true);
  assert.throws(() => assertWingScope(envAccess, ['w-prerna'], 'all'), AdminForbiddenError);
  await assert.rejects(
    () => requirePermission(PERMISSIONS.EVENTS_DELETE, { supabase: envSecClient }),
    AdminForbiddenError
  );
  await assert.rejects(
    () => requireSuperAdmin({ supabase: envSecClient }),
    AdminForbiddenError
  );
});

test('event DB service enforces wing scope, normalizes Google Drive URLs, and cleans up storage on delete', async () => {
  const envAccess = {
    id: 'u-env',
    role: ROLES.CELL_SECRETARY,
    adminStatus: ADMIN_STATUSES.APPROVED,
    permissions: [
      PERMISSIONS.EVENTS_VIEW,
      PERMISSIONS.EVENTS_CREATE,
      PERMISSIONS.EVENTS_UPDATE,
      PERMISSIONS.EVENTS_DELETE,
      PERMISSIONS.MEDIA_MANAGE,
    ],
    allWings: false,
    allowedWingIds: ['w-env'],
  };

  let insertedMedia = [];
  const storedEvent = {
    id: 'evt-1',
    title: 'Plantation Drive',
    venue: 'Campus',
    details: 'Planted saplings across campus with volunteers.',
    event_date: '2026-09-10T10:00:00Z',
    resources: [],
    tags: ['Environment'],
    collaborators: [],
    event_wings: [{ wing_id: 'w-env', wings: { id: 'w-env', name: 'Environment Wing', slug: 'environment' } }],
    event_media: [
      {
        id: 'm-1',
        media_url: 'https://proj.supabase.co/storage/v1/object/public/event-media/events/2026-2027/environment/plantation/123-photo.webp',
        caption: 'Uploaded WebP',
        is_thumbnail: true,
      },
    ],
  };

  const mockDb = createMockSupabase({
    tables: {
      events: (ctx) => {
        if (ctx.op === 'insert') return { data: { id: 'evt-1' }, error: null };
        if (ctx.op === 'update') return { data: { id: 'evt-1' }, error: null };
        if (ctx.op === 'delete') return { data: null, error: null };
        return { data: storedEvent, error: null };
      },
      event_wings: () => ({ data: [], error: null }),
      event_media: (ctx) => {
        if (ctx.op === 'insert') {
          insertedMedia = ctx.payload;
        }
        return { data: [], error: null };
      },
    },
  });

  // Wing outside scope is rejected
  await assert.rejects(
    () =>
      createEvent(
        {
          title: 'Prerna Event',
          details: 'Details that are long enough to pass Zod.',
          wing_ids: ['w-prerna'],
          media: [],
        },
        envAccess,
        mockDb
      ),
    AdminForbiddenError
  );

  // Valid wing normalizes Drive URL
  await createEvent(
    {
      title: 'Plantation Drive',
      details: 'Planted saplings across campus with volunteers.',
      wing_ids: ['w-env'],
      media: [
        {
          media_url: 'https://drive.google.com/file/d/DriveFile123/view?usp=sharing',
          caption: 'Drive photo',
          is_thumbnail: true,
        },
      ],
    },
    envAccess,
    mockDb
  );
  assert.equal(
    insertedMedia[0].media_url,
    'https://drive.google.com/thumbnail?id=DriveFile123&sz=w1600'
  );

  // Update trying to add unauthorized wing is rejected
  await assert.rejects(
    () =>
      updateEvent(
        'evt-1',
        {
          title: 'Plantation Drive',
          details: 'Planted saplings across campus with volunteers.',
          wing_ids: ['w-env', 'w-prerna'],
          media: [],
        },
        envAccess,
        mockDb
      ),
    AdminForbiddenError
  );

  // Delete cleans up storage bucket file
  const storageRemoved = [];
  const delDb = createMockSupabase({
    storageRemoved,
    tables: {
      events: (ctx) => {
        if (ctx.op === 'delete') return { data: null, error: null };
        return { data: storedEvent, error: null };
      },
    },
  });
  await deleteEvent('evt-1', envAccess, delDb);
  assert.deepEqual(storageRemoved, [
    'events/2026-2027/environment/plantation/123-photo.webp',
  ]);
});

test('mega-event and user RBAC services enforce permissions, Super Admin exclusivity, and schema readiness', async () => {
  const genSecAccess = {
    id: 'u-gensec',
    role: ROLES.GENERAL_SECRETARY,
    adminStatus: ADMIN_STATUSES.APPROVED,
    permissions: [...ROLE_PRESETS[ROLES.GENERAL_SECRETARY].permissions],
    allWings: true,
    allowedWingIds: [],
  };
  const superAccess = {
    id: 'u-super',
    role: ROLES.SUPER_ADMIN,
    adminStatus: ADMIN_STATUSES.APPROVED,
    permissions: [...ROLE_PRESETS[ROLES.SUPER_ADMIN].permissions],
    allWings: true,
    allowedWingIds: [],
  };

  const megaDb = createMockSupabase({
    tables: {
      mega_events: (ctx) => {
        if (ctx.op === 'insert' || ctx.op === 'update') {
          return { data: { id: 'me-1', ...ctx.payload }, error: null };
        }
        return { data: { id: 'me-1' }, error: null };
      },
    },
  });

  const createdMega = await createMegaEvent(
    {
      title: 'Swachhata Hi Seva 2026',
      description: 'Multi-day cleanliness campaign.',
      start_date: '2026-09-17',
      end_date: '2026-10-02',
      events: ['evt-1', 'evt-2'],
    },
    genSecAccess,
    megaDb
  );
  assert.equal(createdMega.id, 'me-1');

  const updatedMega = await updateMegaEvent(
    'me-1',
    {
      title: 'Swachhata Hi Seva 2026 Updated',
      start_date: '2026-09-17',
      events: ['evt-1'],
    },
    genSecAccess,
    megaDb
  );
  assert.equal(updatedMega.title, 'Swachhata Hi Seva 2026 Updated');
  assert.deepEqual(await deleteMegaEvent('me-1', genSecAccess, megaDb), {
    deleted: true,
    id: 'me-1',
  });

  // Non-super-admin cannot list/approve/update admin users
  await assert.rejects(
    () => listAdminUsers({}, genSecAccess, megaDb),
    AdminForbiddenError
  );
  await assert.rejects(
    () =>
      updateUserApproval(
        { user_id: 'u-2', admin_status: ADMIN_STATUSES.APPROVED },
        genSecAccess,
        megaDb
      ),
    AdminForbiddenError
  );

  // Super Admin cannot self-demote
  await assert.rejects(
    () =>
      updateUserAccess(
        {
          user_id: 'u-super',
          role: ROLES.VOLUNTEER,
          admin_status: ADMIN_STATUSES.APPROVED,
          permissions: [PERMISSIONS.EVENTS_VIEW],
          all_wings: false,
          allowed_wing_ids: ['w-env'],
        },
        superAccess,
        megaDb
      ),
    AdminForbiddenError
  );

  // Missing RBAC migration columns/tables raise explicit DatabaseSchemaError on writes
  const unmigratedDb = createMockSupabase({
    tables: {
      profiles: (ctx) => {
        if (ctx.op === 'update') {
          return {
            data: null,
            error: { code: '42703', message: 'column "admin_status" does not exist' },
          };
        }
        return { data: { id: 'u-2', email: 'user2@iitp.ac.in', role: ROLES.VOLUNTEER }, error: null };
      },
    },
  });
  await assert.rejects(
    () =>
      updateUserApproval(
        { user_id: 'u-2', admin_status: ADMIN_STATUSES.APPROVED },
        superAccess,
        unmigratedDb
      ),
    DatabaseSchemaError
  );
});

test('media utilities extract storage paths and normalize Drive URLs', () => {
  assert.equal(
    extractStoragePathFromPublicUrl(
      'https://abc.supabase.co/storage/v1/object/public/event-media/events/2026-2027/chetna/blood-camp/123-img.webp'
    ),
    'events/2026-2027/chetna/blood-camp/123-img.webp'
  );
  assert.equal(
    extractStoragePathFromPublicUrl('https://drive.google.com/thumbnail?id=123&sz=w1600'),
    null
  );
  assert.equal(
    normalizeMediaUrl('https://drive.google.com/open?id=XYZ987'),
    'https://drive.google.com/thumbnail?id=XYZ987&sz=w1600'
  );
});

test('P1 hardening: un-winged deleteEvent, normalized mediaChanged, joint-wing ownership, and IITP approval check', async () => {
  const superAccess = {
    id: 'u-super',
    email: 'pic@iitp.ac.in',
    role: ROLES.SUPER_ADMIN,
    adminStatus: ADMIN_STATUSES.APPROVED,
    permissions: Object.values(PERMISSIONS),
    allWings: true,
    allowedWingIds: [],
  };

  const envWingAdmin = {
    id: 'u-env',
    email: 'env_sec@iitp.ac.in',
    role: ROLES.CELL_SECRETARY,
    adminStatus: ADMIN_STATUSES.APPROVED,
    permissions: [
      PERMISSIONS.EVENTS_VIEW,
      PERMISSIONS.EVENTS_CREATE,
      PERMISSIONS.EVENTS_UPDATE,
      PERMISSIONS.EVENTS_DELETE,
    ],
    allWings: false,
    allowedWingIds: ['w-env'],
  };

  // 1. Un-winged event cannot be deleted by a wing-scoped admin, even with events:delete
  const unwingedEventRow = {
    id: 'e-unwinged',
    title: 'Legacy Unwinged Event',
    venue: 'Campus',
    details: 'Event without wings',
    event_date: '2026-10-10T10:00:00Z',
    resources: [],
    tags: [],
    collaborators: [],
    event_wings: [],
    event_media: [],
  };
  const unwingedDb = createMockSupabase({
    tables: {
      events: () => ({ data: unwingedEventRow, error: null }),
    },
  });

  await assert.rejects(
    () => deleteEvent('e-unwinged', envWingAdmin, unwingedDb),
    AdminForbiddenError
  );
  const superDelRes = await deleteEvent('e-unwinged', superAccess, unwingedDb);
  assert.equal(superDelRes.deleted, true);

  // 2. Normalized existing.media prevents false mediaChanged when Drive URL format differs
  const driveRawUrl = 'https://drive.google.com/open?id=DRIVE123';
  const driveNormalizedUrl = 'https://drive.google.com/thumbnail?id=DRIVE123&sz=w1600';
  const existingDriveEvent = {
    id: 'e-drive',
    title: 'Drive Media Event',
    venue: 'Auditorium',
    details: 'Testing normalized media diff',
    event_date: '2026-10-11T10:00:00Z',
    resources: [],
    tags: [],
    collaborators: [],
    event_wings: [{ wing_id: 'w-env', wings: { id: 'w-env', name: 'Env', slug: 'env' } }],
    event_media: [
      {
        id: 'm-1',
        media_url: driveRawUrl,
        caption: 'Poster',
        is_thumbnail: true,
      },
    ],
  };
  const mediaCheckDb = createMockSupabase({
    tables: {
      events: () => ({ data: existingDriveEvent, error: null }),
    },
  });

  // envWingAdmin lacks media:manage, so updateEvent succeeds ONLY because normalized media matches
  const updatedDriveEv = await updateEvent(
    'e-drive',
    {
      title: 'Drive Media Event Updated',
      venue: 'Auditorium',
      details: 'Testing normalized media diff',
      event_date: '2026-10-11T10:00:00Z',
      wing_ids: ['w-env'],
      resources: [],
      tags: [],
      collaborators: [],
      media: [
        {
          media_url: driveNormalizedUrl,
          caption: 'Poster',
          is_thumbnail: true,
        },
      ],
    },
    envWingAdmin,
    mediaCheckDb
  );
  assert.equal(updatedDriveEv.id, 'e-drive');

  // 3. Joint-event wing ownership: 'any' existing wing allowed for update, but adding an unauthorized wing is blocked
  const jointEvent = {
    ...existingDriveEvent,
    id: 'e-joint',
    event_wings: [
      { wing_id: 'w-env', wings: { id: 'w-env', name: 'Env', slug: 'env' } },
      { wing_id: 'w-rural', wings: { id: 'w-rural', name: 'Rural', slug: 'rural' } },
    ],
  };
  const jointDb = createMockSupabase({
    tables: {
      events: () => ({ data: jointEvent, error: null }),
      event_wings: () => ({ data: [], error: null }),
    },
  });

  // Allowed when keeping existing joint wings (envWingAdmin owns w-env)
  const updatedJoint = await updateEvent(
    'e-joint',
    {
      title: 'Joint Event Title Change',
      venue: 'Auditorium',
      details: 'Joint details',
      event_date: '2026-10-11T10:00:00Z',
      wing_ids: ['w-env', 'w-rural'],
      resources: [],
      tags: [],
      collaborators: [],
      media: [{ media_url: driveNormalizedUrl, caption: 'Poster', is_thumbnail: true }],
    },
    envWingAdmin,
    jointDb
  );
  assert.equal(updatedJoint.id, 'e-joint');

  // Rejected when trying to add a brand-new unauthorized wing 'w-prerna'
  await assert.rejects(
    () =>
      updateEvent(
        'e-joint',
        {
          title: 'Joint Event Title Change',
          venue: 'Auditorium',
          details: 'Joint details',
          event_date: '2026-10-11T10:00:00Z',
          wing_ids: ['w-env', 'w-rural', 'w-prerna'],
          resources: [],
          tags: [],
          collaborators: [],
          media: [{ media_url: driveNormalizedUrl, caption: 'Poster', is_thumbnail: true }],
        },
        envWingAdmin,
        jointDb
      ),
    AdminForbiddenError
  );

  // 4. updateUserApproval rejects non-@iitp.ac.in target accounts
  const nonIitpDb = createMockSupabase({
    tables: {
      profiles: () => ({
        data: { id: 'u-ext', email: 'outsider@gmail.com', role: ROLES.VOLUNTEER },
        error: null,
      }),
    },
  });
  await assert.rejects(
    () =>
      updateUserApproval(
        { user_id: 'u-ext', admin_status: ADMIN_STATUSES.APPROVED },
        superAccess,
        nonIitpDb
      ),
    UserValidationError
  );

  // 5. updateUserAccess rejects non-@iitp.ac.in target accounts and allows valid @iitp.ac.in promotion
  await assert.rejects(
    () =>
      updateUserAccess(
        {
          user_id: 'u-ext',
          role: ROLES.CELL_SECRETARY,
          admin_status: ADMIN_STATUSES.APPROVED,
          permissions: [PERMISSIONS.EVENTS_VIEW, PERMISSIONS.EVENTS_CREATE],
          all_wings: false,
          allowed_wing_ids: ['w-env'],
        },
        superAccess,
        nonIitpDb
      ),
    /institutional email/i
  );

  const validPromoteDb = createMockSupabase({
    tables: {
      profiles: (ctx) => {
        if (ctx.op === 'update') {
          return {
            data: {
              id: 'u-cand',
              full_name: 'Candidate',
              email: 'candidate@iitp.ac.in',
              roll_number: '2401CS10',
              role: ctx.payload.role,
              admin_status: ctx.payload.admin_status,
              approved_by: ctx.payload.approved_by,
              approved_at: ctx.payload.approved_at,
            },
            error: null,
          };
        }
        return {
          data: { id: 'u-cand', email: 'candidate@iitp.ac.in', role: ROLES.VOLUNTEER },
          error: null,
        };
      },
      user_permissions: (ctx) => ({
        data: ctx.payload,
        error: null,
      }),
    },
  });

  const promoted = await updateUserAccess(
    {
      user_id: 'u-cand',
      role: ROLES.CELL_SECRETARY,
      admin_status: ADMIN_STATUSES.APPROVED,
      permissions: [PERMISSIONS.EVENTS_VIEW, PERMISSIONS.EVENTS_CREATE],
      all_wings: false,
      allowed_wing_ids: ['w-env'],
    },
    superAccess,
    validPromoteDb
  );
  assert.equal(promoted.role, ROLES.CELL_SECRETARY);
  assert.equal(promoted.adminStatus, ADMIN_STATUSES.APPROVED);
  assert.deepEqual(promoted.allowedWingIds, ['w-env']);

  // 6. Rejected user approval clears approved_by/approved_at and is blocked by requireApprovedAdmin
  const rejectedResult = await updateUserApproval(
    { user_id: 'u-cand', admin_status: ADMIN_STATUSES.REJECTED },
    superAccess,
    validPromoteDb
  );
  assert.equal(rejectedResult.adminStatus, ADMIN_STATUSES.REJECTED);
  assert.equal(rejectedResult.approvedBy, null);

  const rejectedClient = createMockSupabase({
    user: { id: 'u-rej', email: 'rejected@iitp.ac.in' },
    tables: {
      profiles: () => ({
        data: { id: 'u-rej', role: ROLES.PIC, admin_status: ADMIN_STATUSES.REJECTED },
        error: null,
      }),
      user_permissions: () => ({
        data: {
          user_id: 'u-rej',
          permissions: [...ALL_PERMISSION_KEYS],
          all_wings: true,
          allowed_wing_ids: [],
        },
        error: null,
      }),
    },
  });
  await assert.rejects(
    () => requireApprovedAdmin({ supabase: rejectedClient }),
    AdminForbiddenError
  );
});

test('OAuth callback enforces @iitp.ac.in domain, signs out non-IITP accounts, and routes by approval status', async () => {
  assert.equal(getSafeAdminNext('/admin/events/new'), '/admin/events/new');
  assert.equal(getSafeAdminNext('//evil.example.com'), '/admin');
  assert.equal(getSafeAdminNext('https://evil.example.com'), '/admin');
  assert.equal(getSafeAdminNext('/admin/login'), '/admin');

  // Missing code
  const missingCodeRes = await resolveOAuthCallback({
    supabase: {},
    code: null,
    oauthError: null,
    nextParam: '/admin',
  });
  assert.equal(missingCodeRes.redirectPath, '/admin/login?error=missing_code');

  // Non-IITP user is immediately signed out
  let signedOut = false;
  const nonIitpOAuthClient = {
    auth: {
      async exchangeCodeForSession() {
        return {
          data: { user: { id: 'u-ext', email: 'personal@gmail.com' } },
          error: null,
        };
      },
      async signOut() {
        signedOut = true;
        return { error: null };
      },
    },
  };
  const rejectedOAuth = await resolveOAuthCallback({
    supabase: nonIitpOAuthClient,
    code: 'auth-code-123',
    oauthError: null,
    nextParam: '/admin/events',
  });
  assert.equal(signedOut, true);
  assert.equal(rejectedOAuth.redirectPath, '/admin/login?error=iitp_only');

  // First-time IITP user with pending status routes to /admin/pending
  const pendingOAuthClient = {
    ...createMockSupabase({
      tables: {
        profiles: () => ({
          data: { admin_status: ADMIN_STATUSES.PENDING },
          error: null,
        }),
      },
    }),
    auth: {
      async exchangeCodeForSession() {
        return {
          data: { user: { id: 'u-new', email: 'new_student@iitp.ac.in' } },
          error: null,
        };
      },
      async signOut() {
        return { error: null };
      },
    },
  };
  const pendingRes = await resolveOAuthCallback({
    supabase: pendingOAuthClient,
    code: 'auth-code-456',
    oauthError: null,
    nextParam: '/admin/events',
  });
  assert.equal(pendingRes.redirectPath, '/admin/pending');

  // Approved IITP user routes to requested safe /admin path
  const approvedOAuthClient = {
    ...createMockSupabase({
      tables: {
        profiles: () => ({
          data: { admin_status: ADMIN_STATUSES.APPROVED },
          error: null,
        }),
      },
    }),
    auth: {
      async exchangeCodeForSession() {
        return {
          data: { user: { id: 'u-ok', email: 'pic_nss@iitp.ac.in' } },
          error: null,
        };
      },
      async signOut() {
        return { error: null };
      },
    },
  };
  const approvedRes = await resolveOAuthCallback({
    supabase: approvedOAuthClient,
    code: 'auth-code-789',
    oauthError: null,
    nextParam: '/admin/users',
  });
  assert.equal(approvedRes.redirectPath, '/admin/users');
});

test('admin email notifications skip gracefully without RESEND_API_KEY and send when configured', async () => {
  const prevKey = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;

  const skippedPending = await notifySuperAdminsOfPendingRequest({
    applicantName: 'Student',
    applicantEmail: 'student@iitp.ac.in',
    supabase: createMockSupabase(),
  });
  assert.equal(skippedPending.sent, false);

  const sentPayloads = [];
  const mockResend = {
    emails: {
      async send(payload) {
        sentPayloads.push(payload);
        return { id: 'email-1' };
      },
    },
  };

  const sentPending = await notifySuperAdminsOfPendingRequest({
    applicantName: 'Ananya',
    applicantEmail: 'ananya@iitp.ac.in',
    rollNumber: '2401ME18',
    supabase: createMockSupabase({
      tables: {
        profiles: () => ({ data: [{ email: 'pic_nss@iitp.ac.in' }], error: null }),
      },
    }),
    resendClient: mockResend,
  });
  assert.equal(sentPending.sent, true);
  assert.deepEqual(sentPending.recipients, ['pic_nss@iitp.ac.in']);

  const sentApproval = await notifyUserApprovalStatusChange({
    targetEmail: 'ananya@iitp.ac.in',
    targetName: 'Ananya',
    adminStatus: ADMIN_STATUSES.APPROVED,
    role: ROLES.CELL_SECRETARY,
    resendClient: mockResend,
  });
  assert.equal(sentApproval.sent, true);
  assert.equal(sentPayloads.length, 2);

  if (prevKey !== undefined) {
    process.env.RESEND_API_KEY = prevKey;
  }
});
