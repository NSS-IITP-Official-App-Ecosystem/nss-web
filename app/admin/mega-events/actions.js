'use server';

import { revalidatePath } from 'next/cache';
import { PERMISSIONS } from '@/lib/auth/constants';
import { requireAnyPermission, requirePermission } from '@/lib/auth/guards';
import {
  createMegaEvent,
  deleteMegaEvent,
  getMegaEventById,
  listMegaEvents,
  updateMegaEvent,
} from '@/lib/db/mega-events';

function handleActionError(err) {
  return {
    ok: false,
    error: err?.message || 'Operation failed.',
    code: err?.code || 'INTERNAL_ERROR',
    ...(err?.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
  };
}

function revalidateMegaEventRoutes(id) {
  revalidatePath('/admin');
  revalidatePath('/admin/mega-events');
  if (id) {
    revalidatePath(`/admin/mega-events/${id}/edit`);
  }
  revalidatePath('/events');
  revalidatePath('/gallery');
}

export async function listMegaEventsAction() {
  try {
    const access = await requireAnyPermission([
      PERMISSIONS.EVENTS_VIEW,
      PERMISSIONS.MEGA_EVENTS_MANAGE,
    ]);
    const data = await listMegaEvents(access);
    return { ok: true, data };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function getMegaEventByIdAction(id) {
  try {
    const access = await requireAnyPermission([
      PERMISSIONS.EVENTS_VIEW,
      PERMISSIONS.MEGA_EVENTS_MANAGE,
    ]);
    const data = await getMegaEventById(id, access);
    if (!data) {
      return { ok: false, error: 'Mega Event not found.', code: 'NOT_FOUND' };
    }
    return { ok: true, data };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function createMegaEventAction(payload) {
  try {
    const access = await requirePermission(PERMISSIONS.MEGA_EVENTS_MANAGE);
    const created = await createMegaEvent(payload, access);
    revalidateMegaEventRoutes(created.id);
    return { ok: true, data: created };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function updateMegaEventAction(id, payload) {
  try {
    const access = await requirePermission(PERMISSIONS.MEGA_EVENTS_MANAGE);
    const updated = await updateMegaEvent(id, payload, access);
    revalidateMegaEventRoutes(id);
    return { ok: true, data: updated };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function deleteMegaEventAction(id) {
  try {
    const access = await requirePermission(PERMISSIONS.MEGA_EVENTS_MANAGE);
    const result = await deleteMegaEvent(id, access);
    revalidateMegaEventRoutes(id);
    return { ok: true, data: result };
  } catch (err) {
    return handleActionError(err);
  }
}
