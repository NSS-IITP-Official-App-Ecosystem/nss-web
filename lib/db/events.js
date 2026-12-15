import { PERMISSIONS } from '../auth/constants.js';
import {
  canManageWing,
  hasPermission,
  isSuperAdmin,
} from '../auth/permissions.js';
import {
  AdminForbiddenError,
  assertWingScope,
} from '../auth/guards.js';
import {
  deleteEventMedia,
  detectMediaSource,
  extractStoragePathFromPublicUrl,
  normalizeMediaUrl,
} from '../storage/event-media.js';
import { eventSchema } from '../validators/event.schema.js';

async function getServerSupabaseClient() {
  const { createClient } = await import('../../utils/supabase/server.js');
  return createClient();
}

export class EventValidationError extends Error {
  constructor(message, fieldErrors = {}) {
    super(message);
    this.name = 'EventValidationError';
    this.code = 'VALIDATION_ERROR';
    this.fieldErrors = fieldErrors;
  }
}

export class EventNotFoundError extends Error {
  constructor(message = 'Event not found.') {
    super(message);
    this.name = 'EventNotFoundError';
    this.code = 'NOT_FOUND';
  }
}

function parseEventInput(input) {
  const parsed = eventSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path?.[0] || 'form';
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    throw new EventValidationError(
      parsed.error.issues[0]?.message || 'Invalid event data.',
      fieldErrors
    );
  }
  return parsed.data;
}

function normalizeEventMediaRows(media = []) {
  let thumbnailAssigned = false;
  return media.map((item) => {
    const normalizedUrl = normalizeMediaUrl(item.media_url);
    const wantsThumbnail = Boolean(item.is_thumbnail) && !thumbnailAssigned;
    if (wantsThumbnail) thumbnailAssigned = true;
    return {
      media_url: normalizedUrl,
      caption: item.caption || '',
      is_thumbnail: wantsThumbnail,
    };
  });
}

/**
 * Joint-event wing ownership policy:
 * - Creating a new event requires access to ALL selected wings ('all') so an
 *   admin cannot assign an unauthorized wing to a new event.
 * - Updating or deleting an existing event requires access to ANY ('any') of
 *   the event's existing wings so co-tagged/joint events remain manageable by
 *   any participating wing admin, while any newly added wings in updateEvent
 *   must individually pass canManageWing(access, wid).
 * - Un-winged events (wing_ids.length === 0) require all-wings access (`access?.allWings === true`).
 */
function assertExistingEventWingAccess(access, wingIds, actionLabel) {
  if (Array.isArray(wingIds) && wingIds.length > 0) {
    assertWingScope(access, wingIds, 'any');
    return;
  }
  if (!isSuperAdmin(access) && !access?.allWings) {
    throw new AdminForbiddenError(
      `Only all-wings admins can ${actionLabel} events without assigned wings.`,
      'WING_SCOPE_DENIED'
    );
  }
}

export function normalizeDbEvent(row) {
  if (!row) return null;
  const eventWings = Array.isArray(row.event_wings) ? row.event_wings : [];
  const eventMedia = Array.isArray(row.event_media) ? row.event_media : [];

  return {
    id: row.id,
    title: row.title,
    venue: row.venue || '',
    details: row.details,
    event_date: row.event_date || null,
    resources: Array.isArray(row.resources) ? row.resources : [],
    tags: Array.isArray(row.tags) ? row.tags : [],
    collaborators: Array.isArray(row.collaborators) ? row.collaborators : [],
    wing_ids: eventWings.map((ew) => ew.wing_id).filter(Boolean),
    wings: eventWings.map((ew) => ew.wings).filter(Boolean),
    media: eventMedia.map((m) => ({
      id: m.id,
      media_url: m.media_url,
      caption: m.caption || '',
      is_thumbnail: Boolean(m.is_thumbnail),
      sourceType: detectMediaSource(m.media_url),
      storage_path: extractStoragePathFromPublicUrl(m.media_url),
      created_at: m.created_at,
    })),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

const EVENT_SELECT = `
  id,
  title,
  venue,
  details,
  event_date,
  resources,
  tags,
  collaborators,
  created_at,
  updated_at,
  event_wings (
    wing_id,
    wings (
      id,
      name,
      slug
    )
  ),
  event_media (
    id,
    media_url,
    caption,
    is_thumbnail,
    created_at
  )
`;

export async function listEvents(
  { wingIds, search, limit, offset } = {},
  access,
  supabaseClient
) {
  if (!hasPermission(access, PERMISSIONS.EVENTS_VIEW)) {
    throw new AdminForbiddenError('Missing permission: events:view');
  }

  const supabase = supabaseClient || (await getServerSupabaseClient());
  let query = supabase
    .from('events')
    .select(EVENT_SELECT)
    .order('event_date', { ascending: false, nullsFirst: true })
    .order('created_at', { ascending: false });

  if (Number.isInteger(limit) && limit > 0) {
    const start = Number.isInteger(offset) && offset >= 0 ? offset : 0;
    query = query.range(start, start + limit - 1);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Failed to fetch events: ${error.message}`);
  }

  let events = (data || []).map(normalizeDbEvent);

  if (Array.isArray(wingIds) && wingIds.length > 0) {
    events = events.filter((ev) =>
      ev.wing_ids.some((wid) => wingIds.includes(wid))
    );
  }

  if (search && typeof search === 'string' && search.trim()) {
    const q = search.trim().toLowerCase();
    events = events.filter(
      (ev) =>
        ev.title.toLowerCase().includes(q) ||
        ev.venue.toLowerCase().includes(q) ||
        ev.details.toLowerCase().includes(q)
    );
  }

  return events;
}

export async function getEventById(id, access, supabaseClient) {
  if (!hasPermission(access, PERMISSIONS.EVENTS_VIEW)) {
    throw new AdminForbiddenError('Missing permission: events:view');
  }
  if (!id) return null;

  const supabase = supabaseClient || (await getServerSupabaseClient());
  const { data, error } = await supabase
    .from('events')
    .select(EVENT_SELECT)
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch event: ${error.message}`);
  }
  return normalizeDbEvent(data);
}

export async function createEvent(input, access, supabaseClient) {
  if (!hasPermission(access, PERMISSIONS.EVENTS_CREATE)) {
    throw new AdminForbiddenError('Missing permission: events:create');
  }

  const validated = parseEventInput(input);
  assertWingScope(access, validated.wing_ids, 'all');

  if (
    validated.media.length > 0 &&
    !hasPermission(access, PERMISSIONS.MEDIA_MANAGE)
  ) {
    throw new AdminForbiddenError('Missing permission: media:manage');
  }

  const supabase = supabaseClient || (await getServerSupabaseClient());
  const nowIso = new Date().toISOString();

  const { data: created, error: createError } = await supabase
    .from('events')
    .insert({
      title: validated.title,
      venue: validated.venue || null,
      details: validated.details,
      event_date: validated.event_date || null,
      resources: validated.resources,
      tags: validated.tags,
      collaborators: validated.collaborators,
      updated_at: nowIso,
    })
    .select('id')
    .single();

  if (createError || !created) {
    throw new Error(`Failed to create event: ${createError?.message || 'Unknown error'}`);
  }

  const uniqueWingIds = [...new Set(validated.wing_ids)];
  const { error: wingError } = await supabase
    .from('event_wings')
    .insert(uniqueWingIds.map((wingId) => ({ event_id: created.id, wing_id: wingId })));

  if (wingError) {
    await supabase.from('events').delete().eq('id', created.id);
    throw new Error(`Failed to assign event wings: ${wingError.message}`);
  }

  const mediaRows = normalizeEventMediaRows(validated.media);
  if (mediaRows.length > 0) {
    const { error: mediaError } = await supabase
      .from('event_media')
      .insert(mediaRows.map((m) => ({ ...m, event_id: created.id })));

    if (mediaError) {
      await supabase.from('events').delete().eq('id', created.id);
      throw new Error(`Failed to save event media: ${mediaError.message}`);
    }
  }

  const { data: fullEvent, error: fetchError } = await supabase
    .from('events')
    .select(EVENT_SELECT)
    .eq('id', created.id)
    .single();

  if (fetchError) {
    throw new Error(`Event created, but reload failed: ${fetchError.message}`);
  }

  return normalizeDbEvent(fullEvent);
}

export async function updateEvent(id, input, access, supabaseClient) {
  if (!hasPermission(access, PERMISSIONS.EVENTS_UPDATE)) {
    throw new AdminForbiddenError('Missing permission: events:update');
  }

  const validated = parseEventInput(input);
  const supabase = supabaseClient || (await getServerSupabaseClient());

  const { data: existingRow, error: loadError } = await supabase
    .from('events')
    .select(EVENT_SELECT)
    .eq('id', id)
    .maybeSingle();

  if (loadError) {
    throw new Error(`Failed to load event: ${loadError.message}`);
  }
  if (!existingRow) {
    throw new EventNotFoundError();
  }

  const existing = normalizeDbEvent(existingRow);

  assertExistingEventWingAccess(access, existing.wing_ids, 'update');

  const newlyAddedWings = validated.wing_ids.filter(
    (wid) => !existing.wing_ids.includes(wid)
  );
  for (const wid of newlyAddedWings) {
    if (!canManageWing(access, wid)) {
      throw new AdminForbiddenError(
        'You do not have access to assign one or more selected wings.',
        'WING_SCOPE_DENIED'
      );
    }
  }

  const normalizedExistingMedia = existing.media.map((m) => ({
    media_url: normalizeMediaUrl(m.media_url),
    caption: m.caption || '',
    is_thumbnail: Boolean(m.is_thumbnail),
  }));
  const normalizedIncomingMedia = normalizeEventMediaRows(validated.media);
  const mediaChanged =
    JSON.stringify(normalizedExistingMedia) !==
    JSON.stringify(normalizedIncomingMedia);

  if (mediaChanged && !hasPermission(access, PERMISSIONS.MEDIA_MANAGE)) {
    throw new AdminForbiddenError('Missing permission: media:manage');
  }

  const { error: updateError } = await supabase
    .from('events')
    .update({
      title: validated.title,
      venue: validated.venue || null,
      details: validated.details,
      event_date: validated.event_date || null,
      resources: validated.resources,
      tags: validated.tags,
      collaborators: validated.collaborators,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  if (updateError) {
    throw new Error(`Failed to update event: ${updateError.message}`);
  }

  const uniqueWingIds = [...new Set(validated.wing_ids)];
  const wingsToRemove = existing.wing_ids.filter(
    (wid) => !uniqueWingIds.includes(wid)
  );
  const wingsToAdd = uniqueWingIds.filter(
    (wid) => !existing.wing_ids.includes(wid)
  );

  if (wingsToRemove.length > 0) {
    const { error: delWingErr } = await supabase
      .from('event_wings')
      .delete()
      .eq('event_id', id)
      .in('wing_id', wingsToRemove);
    if (delWingErr) {
      throw new Error(`Failed to update event wings: ${delWingErr.message}`);
    }
  }

  if (wingsToAdd.length > 0) {
    const { error: addWingErr } = await supabase
      .from('event_wings')
      .insert(wingsToAdd.map((wingId) => ({ event_id: id, wing_id: wingId })));
    if (addWingErr) {
      throw new Error(`Failed to add event wings: ${addWingErr.message}`);
    }
  }

  if (mediaChanged) {
    const incomingUrls = new Set(normalizedIncomingMedia.map((m) => m.media_url));
    const removedBucketPaths = existing.media
      .filter((m) => !incomingUrls.has(normalizeMediaUrl(m.media_url)))
      .map((m) => extractStoragePathFromPublicUrl(m.media_url))
      .filter(Boolean);

    const { error: delMediaErr } = await supabase
      .from('event_media')
      .delete()
      .eq('event_id', id);
    if (delMediaErr) {
      throw new Error(`Failed to replace event media: ${delMediaErr.message}`);
    }

    if (normalizedIncomingMedia.length > 0) {
      const { error: addMediaErr } = await supabase
        .from('event_media')
        .insert(normalizedIncomingMedia.map((m) => ({ ...m, event_id: id })));
      if (addMediaErr) {
        throw new Error(`Failed to insert event media: ${addMediaErr.message}`);
      }
    }

    for (const storagePath of removedBucketPaths) {
      try {
        await deleteEventMedia({ storagePath, supabaseClient: supabase });
      } catch (cleanupErr) {
        console.warn('Storage cleanup warning:', cleanupErr?.message);
      }
    }
  }

  const { data: updatedRow, error: reloadError } = await supabase
    .from('events')
    .select(EVENT_SELECT)
    .eq('id', id)
    .single();

  if (reloadError) {
    throw new Error(`Event updated, but reload failed: ${reloadError.message}`);
  }

  return normalizeDbEvent(updatedRow);
}

export async function deleteEvent(id, access, supabaseClient) {
  if (!hasPermission(access, PERMISSIONS.EVENTS_DELETE)) {
    throw new AdminForbiddenError('Missing permission: events:delete');
  }

  const supabase = supabaseClient || (await getServerSupabaseClient());
  const { data: existingRow, error: loadError } = await supabase
    .from('events')
    .select(EVENT_SELECT)
    .eq('id', id)
    .maybeSingle();

  if (loadError) {
    throw new Error(`Failed to load event: ${loadError.message}`);
  }
  if (!existingRow) {
    throw new EventNotFoundError();
  }

  const existing = normalizeDbEvent(existingRow);
  assertExistingEventWingAccess(access, existing.wing_ids, 'delete');

  const bucketPaths = existing.media
    .map((m) => extractStoragePathFromPublicUrl(m.media_url))
    .filter(Boolean);

  const { error: deleteError } = await supabase
    .from('events')
    .delete()
    .eq('id', id);

  if (deleteError) {
    throw new Error(`Failed to delete event: ${deleteError.message}`);
  }

  for (const storagePath of bucketPaths) {
    try {
      await deleteEventMedia({ storagePath, supabaseClient: supabase });
    } catch (cleanupErr) {
      console.warn('Storage cleanup warning:', cleanupErr?.message);
    }
  }

  return { deleted: true, id };
}
