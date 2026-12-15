import { PERMISSIONS } from '../auth/constants.js';
import { hasAnyPermission, hasPermission } from '../auth/permissions.js';
import { AdminForbiddenError } from '../auth/guards.js';
import { megaEventSchema } from '../validators/mega-event.schema.js';

async function getServerSupabaseClient() {
  const { createClient } = await import('../../utils/supabase/server.js');
  return createClient();
}

export class MegaEventValidationError extends Error {
  constructor(message, fieldErrors = {}) {
    super(message);
    this.name = 'MegaEventValidationError';
    this.code = 'VALIDATION_ERROR';
    this.fieldErrors = fieldErrors;
  }
}

export class MegaEventNotFoundError extends Error {
  constructor(message = 'Mega Event not found.') {
    super(message);
    this.name = 'MegaEventNotFoundError';
    this.code = 'NOT_FOUND';
  }
}

function parseMegaEventInput(input) {
  const parsed = megaEventSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path?.[0] || 'form';
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    throw new MegaEventValidationError(
      parsed.error.issues[0]?.message || 'Invalid Mega Event data.',
      fieldErrors
    );
  }
  return parsed.data;
}

export async function listMegaEvents(access, supabaseClient) {
  if (
    !hasAnyPermission(access, [
      PERMISSIONS.EVENTS_VIEW,
      PERMISSIONS.MEGA_EVENTS_MANAGE,
    ])
  ) {
    throw new AdminForbiddenError(
      'Missing permission: events:view or mega_events:manage'
    );
  }

  const supabase = supabaseClient || (await getServerSupabaseClient());
  const { data, error } = await supabase
    .from('mega_events')
    .select('id, title, description, events, start_date, end_date, created_at, updated_at')
    .order('start_date', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch mega events: ${error.message}`);
  }
  return (data || []).map((row) => ({
    ...row,
    events: Array.isArray(row.events) ? row.events : [],
  }));
}

export async function getMegaEventById(id, access, supabaseClient) {
  if (
    !hasAnyPermission(access, [
      PERMISSIONS.EVENTS_VIEW,
      PERMISSIONS.MEGA_EVENTS_MANAGE,
    ])
  ) {
    throw new AdminForbiddenError(
      'Missing permission: events:view or mega_events:manage'
    );
  }
  if (!id) return null;

  const supabase = supabaseClient || (await getServerSupabaseClient());
  const { data, error } = await supabase
    .from('mega_events')
    .select('id, title, description, events, start_date, end_date, created_at, updated_at')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch mega event: ${error.message}`);
  }
  if (!data) return null;
  return {
    ...data,
    events: Array.isArray(data.events) ? data.events : [],
  };
}

export async function createMegaEvent(input, access, supabaseClient) {
  if (!hasPermission(access, PERMISSIONS.MEGA_EVENTS_MANAGE)) {
    throw new AdminForbiddenError('Missing permission: mega_events:manage');
  }

  const validated = parseMegaEventInput(input);
  const supabase = supabaseClient || (await getServerSupabaseClient());

  const { data, error } = await supabase
    .from('mega_events')
    .insert({
      title: validated.title,
      description: validated.description || null,
      events: [...new Set(validated.events)],
      start_date: validated.start_date,
      end_date: validated.end_date || null,
      updated_at: new Date().toISOString(),
    })
    .select('id, title, description, events, start_date, end_date, created_at, updated_at')
    .single();

  if (error) {
    throw new Error(`Failed to create mega event: ${error.message}`);
  }
  return data;
}

export async function updateMegaEvent(id, input, access, supabaseClient) {
  if (!hasPermission(access, PERMISSIONS.MEGA_EVENTS_MANAGE)) {
    throw new AdminForbiddenError('Missing permission: mega_events:manage');
  }

  const validated = parseMegaEventInput(input);
  const supabase = supabaseClient || (await getServerSupabaseClient());

  const { data, error } = await supabase
    .from('mega_events')
    .update({
      title: validated.title,
      description: validated.description || null,
      events: [...new Set(validated.events)],
      start_date: validated.start_date,
      end_date: validated.end_date || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('id, title, description, events, start_date, end_date, created_at, updated_at')
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to update mega event: ${error.message}`);
  }
  if (!data) {
    throw new MegaEventNotFoundError();
  }
  return data;
}

export async function deleteMegaEvent(id, access, supabaseClient) {
  if (!hasPermission(access, PERMISSIONS.MEGA_EVENTS_MANAGE)) {
    throw new AdminForbiddenError('Missing permission: mega_events:manage');
  }

  const supabase = supabaseClient || (await getServerSupabaseClient());
  const { data: existing, error: findErr } = await supabase
    .from('mega_events')
    .select('id')
    .eq('id', id)
    .maybeSingle();

  if (findErr) {
    throw new Error(`Failed to check mega event: ${findErr.message}`);
  }
  if (!existing) {
    throw new MegaEventNotFoundError();
  }

  const { error } = await supabase.from('mega_events').delete().eq('id', id);
  if (error) {
    throw new Error(`Failed to delete mega event: ${error.message}`);
  }
  return { deleted: true, id };
}
