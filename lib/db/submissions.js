import { PERMISSIONS } from '../auth/constants.js';
import { hasPermission } from '../auth/permissions.js';
import { AdminForbiddenError } from '../auth/guards.js';
import {
  deleteSubmissionSchema,
  updateBloodRequestStatusSchema,
  updateCollaborationStatusSchema,
  updateThanksApprovalSchema,
} from '../validators/submissions.schema.js';

async function getServerSupabaseClient() {
  const { createClient } = await import('../../utils/supabase/server.js');
  return createClient();
}

function assertPerm(access, perm, label) {
  if (!hasPermission(access, perm)) {
    throw new AdminForbiddenError(
      `Missing permission "${perm}" to ${label}.`
    );
  }
}

function parseOrThrow(schema, input) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Invalid input.');
  }
  return parsed.data;
}

// ==========================================
// 1. Collaboration Requests
// ==========================================

export async function listCollaborateRequests(access, supabaseClient) {
  assertPerm(access, PERMISSIONS.COLLABORATIONS_MANAGE, 'view collaboration requests');
  const supabase = supabaseClient || (await getServerSupabaseClient());

  const { data, error } = await supabase
    .from('collaborate_requests')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch collaboration requests: ${error.message}`);
  }
  return data || [];
}

export async function updateCollaborateRequestStatus(input, access, supabaseClient) {
  assertPerm(access, PERMISSIONS.COLLABORATIONS_MANAGE, 'update collaboration requests');
  const { id, status } = parseOrThrow(updateCollaborationStatusSchema, input);
  const supabase = supabaseClient || (await getServerSupabaseClient());

  const { data, error } = await supabase
    .from('collaborate_requests')
    .update({ status })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to update collaboration request: ${error.message}`);
  }
  return data;
}

export async function deleteCollaborateRequest(id, access, supabaseClient) {
  assertPerm(access, PERMISSIONS.COLLABORATIONS_MANAGE, 'delete collaboration requests');
  const parsed = parseOrThrow(deleteSubmissionSchema, { id });
  const supabase = supabaseClient || (await getServerSupabaseClient());

  const { error } = await supabase
    .from('collaborate_requests')
    .delete()
    .eq('id', parsed.id);

  if (error) {
    throw new Error(`Failed to delete collaboration request: ${error.message}`);
  }
  return { id: parsed.id };
}

// ==========================================
// 2. Blood Requests
// ==========================================

export async function listBloodRequests(access, supabaseClient) {
  assertPerm(access, PERMISSIONS.BLOOD_MANAGE, 'view blood requests');
  const supabase = supabaseClient || (await getServerSupabaseClient());

  const { data, error } = await supabase
    .from('blood_requests')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch blood requests: ${error.message}`);
  }
  return data || [];
}

export async function updateBloodRequestStatus(input, access, supabaseClient) {
  assertPerm(access, PERMISSIONS.BLOOD_MANAGE, 'update blood requests');
  const { id, status } = parseOrThrow(updateBloodRequestStatusSchema, input);
  const supabase = supabaseClient || (await getServerSupabaseClient());

  const { data, error } = await supabase
    .from('blood_requests')
    .update({ status })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to update blood request: ${error.message}`);
  }
  return data;
}

export async function deleteBloodRequest(id, access, supabaseClient) {
  assertPerm(access, PERMISSIONS.BLOOD_MANAGE, 'delete blood requests');
  const parsed = parseOrThrow(deleteSubmissionSchema, { id });
  const supabase = supabaseClient || (await getServerSupabaseClient());

  const { error } = await supabase
    .from('blood_requests')
    .delete()
    .eq('id', parsed.id);

  if (error) {
    throw new Error(`Failed to delete blood request: ${error.message}`);
  }
  return { id: parsed.id };
}

// ==========================================
// 3. Thanks & Suggestions
// ==========================================

export async function listThanks(access, supabaseClient) {
  assertPerm(access, PERMISSIONS.FEEDBACK_MANAGE, 'view thanks submissions');
  const supabase = supabaseClient || (await getServerSupabaseClient());

  const { data, error } = await supabase
    .from('thanks')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch thanks submissions: ${error.message}`);
  }
  return data || [];
}

export async function setThanksApproval(input, access, supabaseClient) {
  assertPerm(access, PERMISSIONS.FEEDBACK_MANAGE, 'approve thanks submissions');
  const { id, is_approved } = parseOrThrow(updateThanksApprovalSchema, input);
  const supabase = supabaseClient || (await getServerSupabaseClient());

  const { data, error } = await supabase
    .from('thanks')
    .update({ is_approved })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to update thanks entry: ${error.message}`);
  }
  return data;
}

export async function deleteThanks(id, access, supabaseClient) {
  assertPerm(access, PERMISSIONS.FEEDBACK_MANAGE, 'delete thanks submissions');
  const parsed = parseOrThrow(deleteSubmissionSchema, { id });
  const supabase = supabaseClient || (await getServerSupabaseClient());

  const { error } = await supabase
    .from('thanks')
    .delete()
    .eq('id', parsed.id);

  if (error) {
    throw new Error(`Failed to delete thanks entry: ${error.message}`);
  }
  return { id: parsed.id };
}

export async function listSuggestions(access, supabaseClient) {
  assertPerm(access, PERMISSIONS.FEEDBACK_MANAGE, 'view suggestions');
  const supabase = supabaseClient || (await getServerSupabaseClient());

  const { data, error } = await supabase
    .from('suggestions')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch suggestions: ${error.message}`);
  }
  return data || [];
}

export async function deleteSuggestion(id, access, supabaseClient) {
  assertPerm(access, PERMISSIONS.FEEDBACK_MANAGE, 'delete suggestions');
  const parsed = parseOrThrow(deleteSubmissionSchema, { id });
  const supabase = supabaseClient || (await getServerSupabaseClient());

  const { error } = await supabase
    .from('suggestions')
    .delete()
    .eq('id', parsed.id);

  if (error) {
    throw new Error(`Failed to delete suggestion: ${error.message}`);
  }
  return { id: parsed.id };
}
