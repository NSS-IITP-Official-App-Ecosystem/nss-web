async function getServerSupabaseClient() {
  const { createClient } = await import('../../utils/supabase/server.js');
  return createClient();
}

/**
 * Lists all NSS wings ordered alphabetically.
 * @param {object} [supabaseClient]
 */
export async function listWings(supabaseClient) {
  const supabase = supabaseClient || (await getServerSupabaseClient());
  const { data, error } = await supabase
    .from('wings')
    .select('id, name, slug, description, logo_url, created_at')
    .order('name', { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch wings: ${error.message}`);
  }
  return data || [];
}

/**
 * Fetches a single wing by ID.
 * @param {string} id
 * @param {object} [supabaseClient]
 */
export async function getWingById(id, supabaseClient) {
  if (!id) return null;
  const supabase = supabaseClient || (await getServerSupabaseClient());
  const { data, error } = await supabase
    .from('wings')
    .select('id, name, slug, description, logo_url, created_at')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch wing: ${error.message}`);
  }
  return data || null;
}

/**
 * Fetches multiple wings by their UUIDs.
 * @param {string[]} ids
 * @param {object} [supabaseClient]
 */
export async function getWingsByIds(ids = [], supabaseClient) {
  if (!Array.isArray(ids) || ids.length === 0) return [];
  const supabase = supabaseClient || (await getServerSupabaseClient());
  const { data, error } = await supabase
    .from('wings')
    .select('id, name, slug, description, logo_url, created_at')
    .in('id', ids);

  if (error) {
    throw new Error(`Failed to fetch wings: ${error.message}`);
  }
  return data || [];
}

/**
 * Lists collaborators from public.collaborators for event attribution.
 * @param {object} [supabaseClient]
 */
export async function listCollaborators(supabaseClient) {
  const supabase = supabaseClient || (await getServerSupabaseClient());
  const { data, error } = await supabase
    .from('collaborators')
    .select('id, name, logo_url, url, created_at')
    .order('name', { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch collaborators: ${error.message}`);
  }
  return data || [];
}
