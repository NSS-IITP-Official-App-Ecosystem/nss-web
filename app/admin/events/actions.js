'use server';

import { revalidatePath } from 'next/cache';
import { PERMISSIONS } from '@/lib/auth/constants';
import { requirePermission } from '@/lib/auth/guards';
import {
  createEvent,
  deleteEvent,
  getEventById,
  listEvents,
  updateEvent,
} from '@/lib/db/events';

function handleActionError(err) {
  return {
    ok: false,
    error: err?.message || 'Operation failed.',
    code: err?.code || 'INTERNAL_ERROR',
    ...(err?.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
  };
}

function revalidateEventRoutes(eventId) {
  revalidatePath('/admin');
  revalidatePath('/admin/events');
  if (eventId) {
    revalidatePath(`/admin/events/${eventId}/edit`);
    revalidatePath(`/gallery/event/${eventId}`);
  }
  revalidatePath('/events');
  revalidatePath('/gallery');
}

export async function listEventsAction(filters = {}) {
  try {
    const access = await requirePermission(PERMISSIONS.EVENTS_VIEW);
    const data = await listEvents(filters, access);
    return { ok: true, data };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function getEventByIdAction(id) {
  try {
    const access = await requirePermission(PERMISSIONS.EVENTS_VIEW);
    const data = await getEventById(id, access);
    if (!data) {
      return { ok: false, error: 'Event not found.', code: 'NOT_FOUND' };
    }
    return { ok: true, data };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function createEventAction(payload) {
  try {
    const access = await requirePermission(PERMISSIONS.EVENTS_CREATE);
    const created = await createEvent(payload, access);
    revalidateEventRoutes(created.id);
    return { ok: true, data: created };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function updateEventAction(id, payload) {
  try {
    const access = await requirePermission(PERMISSIONS.EVENTS_UPDATE);
    const updated = await updateEvent(id, payload, access);
    revalidateEventRoutes(id);
    return { ok: true, data: updated };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function deleteEventAction(id) {
  try {
    const access = await requirePermission(PERMISSIONS.EVENTS_DELETE);
    const result = await deleteEvent(id, access);
    revalidateEventRoutes(id);
    return { ok: true, data: result };
  } catch (err) {
    return handleActionError(err);
  }
}
