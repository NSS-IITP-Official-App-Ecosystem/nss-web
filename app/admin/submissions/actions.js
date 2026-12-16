'use server';

import { revalidatePath } from 'next/cache';
import { PERMISSIONS } from '@/lib/auth/constants';
import { requirePermission } from '@/lib/auth/guards';
import {
  deleteBloodRequest,
  deleteCollaborateRequest,
  deleteSuggestion,
  deleteThanks,
  listBloodRequests,
  listCollaborateRequests,
  listSuggestions,
  listThanks,
  setThanksApproval,
  updateBloodRequestStatus,
  updateCollaborateRequestStatus,
} from '@/lib/db/submissions';

function handleActionError(err) {
  return {
    ok: false,
    error: err?.message || 'Operation failed.',
    code: err?.code || 'INTERNAL_ERROR',
  };
}

// ==========================================
// Collaborations
// ==========================================

export async function listCollaborateRequestsAction() {
  try {
    const access = await requirePermission(PERMISSIONS.COLLABORATIONS_MANAGE);
    const data = await listCollaborateRequests(access);
    return { ok: true, data };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function updateCollaborateStatusAction(payload) {
  try {
    const access = await requirePermission(PERMISSIONS.COLLABORATIONS_MANAGE);
    const data = await updateCollaborateRequestStatus(payload, access);
    revalidatePath('/admin/collaborations');
    return { ok: true, data };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function deleteCollaborateRequestAction(id) {
  try {
    const access = await requirePermission(PERMISSIONS.COLLABORATIONS_MANAGE);
    const data = await deleteCollaborateRequest(id, access);
    revalidatePath('/admin/collaborations');
    return { ok: true, data };
  } catch (err) {
    return handleActionError(err);
  }
}

// ==========================================
// Blood Requests
// ==========================================

export async function listBloodRequestsAction() {
  try {
    const access = await requirePermission(PERMISSIONS.BLOOD_MANAGE);
    const data = await listBloodRequests(access);
    return { ok: true, data };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function updateBloodRequestStatusAction(payload) {
  try {
    const access = await requirePermission(PERMISSIONS.BLOOD_MANAGE);
    const data = await updateBloodRequestStatus(payload, access);
    revalidatePath('/admin/blood-requests');
    revalidatePath('/request-blood');
    return { ok: true, data };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function deleteBloodRequestAction(id) {
  try {
    const access = await requirePermission(PERMISSIONS.BLOOD_MANAGE);
    const data = await deleteBloodRequest(id, access);
    revalidatePath('/admin/blood-requests');
    revalidatePath('/request-blood');
    return { ok: true, data };
  } catch (err) {
    return handleActionError(err);
  }
}

// ==========================================
// Thanks & Suggestions
// ==========================================

export async function listFeedbackAction() {
  try {
    const access = await requirePermission(PERMISSIONS.FEEDBACK_MANAGE);
    const [thanks, suggestions] = await Promise.all([
      listThanks(access),
      listSuggestions(access),
    ]);
    return { ok: true, data: { thanks, suggestions } };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function setThanksApprovalAction(payload) {
  try {
    const access = await requirePermission(PERMISSIONS.FEEDBACK_MANAGE);
    const data = await setThanksApproval(payload, access);
    revalidatePath('/admin/feedback');
    revalidatePath('/think-thank');
    return { ok: true, data };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function deleteThanksAction(id) {
  try {
    const access = await requirePermission(PERMISSIONS.FEEDBACK_MANAGE);
    const data = await deleteThanks(id, access);
    revalidatePath('/admin/feedback');
    revalidatePath('/think-thank');
    return { ok: true, data };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function deleteSuggestionAction(id) {
  try {
    const access = await requirePermission(PERMISSIONS.FEEDBACK_MANAGE);
    const data = await deleteSuggestion(id, access);
    revalidatePath('/admin/feedback');
    return { ok: true, data };
  } catch (err) {
    return handleActionError(err);
  }
}
