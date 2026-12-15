-- ========================================================
-- NSS IIT Patna Admin RBAC Migration (Hardened & Idempotent)
-- Run in Supabase SQL Editor after base supabase/schema.sql
-- ========================================================

-- 1. Extend public.profiles for Super Admin approval tracking
alter table public.profiles
  add column if not exists admin_status public.approval_status default 'pending'::public.approval_status not null,
  add column if not exists approved_by uuid references public.profiles(id) on delete set null,
  add column if not exists approved_at timestamp with time zone;

-- 2. Create public.user_permissions table for granular RBAC & wing scope
create table if not exists public.user_permissions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade unique not null,
  permissions text[] default array[]::text[] not null,
  all_wings boolean default false not null,
  allowed_wing_ids uuid[] default array[]::uuid[] not null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.user_permissions enable row level security;

-- 3. Security-definer RBAC helper functions (bypass RLS recursion safely)

-- Checks if user is an approved @iitp.ac.in account with a non-public role
create or replace function public.is_approved_admin(user_id uuid default auth.uid())
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if user_id is null then
    return false;
  end if;

  return exists (
    select 1
    from public.profiles p
    where p.id = user_id
      and p.admin_status = 'approved'::public.approval_status
      and p.role <> 'public'::public.user_role
      and lower(p.email) like '%@iitp.ac.in'
  );
end;
$$;

-- Checks if user is an approved Super Admin
create or replace function public.is_super_admin(user_id uuid default auth.uid())
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if user_id is null then
    return false;
  end if;

  return exists (
    select 1
    from public.profiles p
    where p.id = user_id
      and p.admin_status = 'approved'::public.approval_status
      and p.role = 'super_admin'::public.user_role
      and lower(p.email) like '%@iitp.ac.in'
  );
end;
$$;

-- Replaces schema.sql is_admin(uuid) in-place so all dependent policies require admin_status = 'approved'
create or replace function public.is_admin(user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if user_id is null then
    return false;
  end if;

  return exists (
    select 1
    from public.profiles p
    where p.id = user_id
      and p.admin_status = 'approved'::public.approval_status
      and p.role in (
        'super_admin'::public.user_role,
        'pic'::public.user_role,
        'general_secretary'::public.user_role,
        'cell_secretary'::public.user_role
      )
      and lower(p.email) like '%@iitp.ac.in'
  );
end;
$$;

-- Checks whether an approved admin holds a specific granular permission key
create or replace function public.has_permission(user_id uuid, perm text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if user_id is null or perm is null or length(trim(perm)) = 0 then
    return false;
  end if;

  if public.is_super_admin(user_id) then
    return true;
  end if;

  if not public.is_approved_admin(user_id) then
    return false;
  end if;

  return exists (
    select 1
    from public.user_permissions up
    where up.user_id = $1
      and ('*' = any(up.permissions) or perm = any(up.permissions))
  );
end;
$$;

-- Checks whether an approved admin can manage a specific wing
create or replace function public.can_manage_wing(user_id uuid, target_wing_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if user_id is null then
    return false;
  end if;

  if public.is_super_admin(user_id) then
    return true;
  end if;

  if not public.is_approved_admin(user_id) then
    return false;
  end if;

  if exists (
    select 1
    from public.user_permissions up
    where up.user_id = $1
      and up.all_wings = true
  ) then
    return true;
  end if;

  if target_wing_id is null then
    return false;
  end if;

  return exists (
    select 1
    from public.user_permissions up
    where up.user_id = $1
      and target_wing_id = any(up.allowed_wing_ids)
  );
end;
$$;

-- Checks whether an approved admin can manage an existing event (any assigned wing, or all_wings for un-winged events)
create or replace function public.can_manage_event(user_id uuid, target_event_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if user_id is null or target_event_id is null then
    return false;
  end if;

  if public.is_super_admin(user_id) then
    return true;
  end if;

  if not public.is_approved_admin(user_id) then
    return false;
  end if;

  if exists (
    select 1
    from public.user_permissions up
    where up.user_id = $1
      and up.all_wings = true
  ) then
    return true;
  end if;

  return exists (
    select 1
    from public.event_wings ew
    where ew.event_id = target_event_id
      and public.can_manage_wing($1, ew.wing_id)
  );
end;
$$;

-- 4. Harden public.profiles self-update restrictions & RLS policies
create or replace function public.protect_profile_privileged_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (
    new.role is distinct from old.role
    or new.admin_status is distinct from old.admin_status
    or new.approved_by is distinct from old.approved_by
    or new.approved_at is distinct from old.approved_at
    or new.email is distinct from old.email
  ) then
    -- Allow privileged SQL Editor / service-role operations or an approved Super Admin
    if auth.uid() is not null and coalesce(auth.role(), '') <> 'service_role' and not public.is_super_admin(auth.uid()) then
      raise exception 'Only an approved Super Admin can modify role, approval status, or institutional email.'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists protect_profile_privileged_fields_trigger on public.profiles;
create trigger protect_profile_privileged_fields_trigger
  before update on public.profiles
  for each row execute procedure public.protect_profile_privileged_fields();

drop policy if exists "Allow users to update their own profile" on public.profiles;
create policy "Allow users to update their own profile" on public.profiles
  for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Allow admins to manage all profiles" on public.profiles;
drop policy if exists "Allow super admins to manage all profiles" on public.profiles;
create policy "Allow super admins to manage all profiles" on public.profiles
  for all
  using (public.is_super_admin(auth.uid()))
  with check (public.is_super_admin(auth.uid()));

-- 5. Lock down public.user_permissions RLS to self-read and Super Admin management
drop policy if exists "Allow users to read own permissions" on public.user_permissions;
create policy "Allow users to read own permissions" on public.user_permissions
  for select using (auth.uid() = user_id or public.is_super_admin(auth.uid()));

drop policy if exists "Allow admins to manage user_permissions" on public.user_permissions;
drop policy if exists "Allow super admins to manage user_permissions" on public.user_permissions;
create policy "Allow super admins to manage user_permissions" on public.user_permissions
  for all
  using (public.is_super_admin(auth.uid()))
  with check (public.is_super_admin(auth.uid()));

-- 6. Audit logs RLS & triggers for profiles + user_permissions
drop policy if exists "Allow admins to read audit logs" on public.audit_logs;
create policy "Allow admins to read audit logs" on public.audit_logs
  for select using (public.has_permission(auth.uid(), 'audit:view'));

drop trigger if exists audit_profiles_trigger on public.profiles;
create trigger audit_profiles_trigger
  after insert or update or delete on public.profiles
  for each row execute procedure public.process_audit_log();

drop trigger if exists audit_user_permissions_trigger on public.user_permissions;
create trigger audit_user_permissions_trigger
  after insert or update or delete on public.user_permissions
  for each row execute procedure public.process_audit_log();

-- 7. Granular & wing-scoped RLS policies for events, event_wings, event_media, and mega_events
drop policy if exists "Allow admins to manage events" on public.events;
drop policy if exists "Allow permitted admins to insert events" on public.events;
create policy "Allow permitted admins to insert events" on public.events
  for insert with check (public.has_permission(auth.uid(), 'events:create'));

drop policy if exists "Allow permitted admins to update events" on public.events;
create policy "Allow permitted admins to update events" on public.events
  for update
  using (
    public.has_permission(auth.uid(), 'events:update')
    and public.can_manage_event(auth.uid(), id)
  )
  with check (public.has_permission(auth.uid(), 'events:update'));

drop policy if exists "Allow permitted admins to delete events" on public.events;
create policy "Allow permitted admins to delete events" on public.events
  for delete
  using (
    public.has_permission(auth.uid(), 'events:delete')
    and public.can_manage_event(auth.uid(), id)
  );

drop policy if exists "Allow admins to manage event_wings" on public.event_wings;
drop policy if exists "Allow permitted admins to insert event_wings" on public.event_wings;
create policy "Allow permitted admins to insert event_wings" on public.event_wings
  for insert with check (
    (
      public.has_permission(auth.uid(), 'events:create')
      or public.has_permission(auth.uid(), 'events:update')
    )
    and public.can_manage_wing(auth.uid(), wing_id)
  );

drop policy if exists "Allow permitted admins to delete event_wings" on public.event_wings;
create policy "Allow permitted admins to delete event_wings" on public.event_wings
  for delete using (
    (
      public.has_permission(auth.uid(), 'events:update')
      or public.has_permission(auth.uid(), 'events:delete')
    )
    and public.can_manage_event(auth.uid(), event_id)
    and public.can_manage_wing(auth.uid(), wing_id)
  );

drop policy if exists "Allow admins to manage event_media" on public.event_media;
drop policy if exists "Allow permitted admins to insert event_media" on public.event_media;
create policy "Allow permitted admins to insert event_media" on public.event_media
  for insert with check (
    public.has_permission(auth.uid(), 'media:manage')
    and public.can_manage_event(auth.uid(), event_id)
  );

drop policy if exists "Allow permitted admins to update event_media" on public.event_media;
create policy "Allow permitted admins to update event_media" on public.event_media
  for update
  using (
    public.has_permission(auth.uid(), 'media:manage')
    and public.can_manage_event(auth.uid(), event_id)
  )
  with check (
    public.has_permission(auth.uid(), 'media:manage')
    and public.can_manage_event(auth.uid(), event_id)
  );

drop policy if exists "Allow permitted admins to delete event_media" on public.event_media;
create policy "Allow permitted admins to delete event_media" on public.event_media
  for delete using (
    (
      public.has_permission(auth.uid(), 'media:manage')
      or public.has_permission(auth.uid(), 'events:delete')
    )
    and public.can_manage_event(auth.uid(), event_id)
  );

drop policy if exists "Allow admins to manage mega_events" on public.mega_events;
drop policy if exists "Allow permitted admins to manage mega_events" on public.mega_events;
create policy "Allow permitted admins to manage mega_events" on public.mega_events
  for all
  using (public.has_permission(auth.uid(), 'mega_events:manage'))
  with check (public.has_permission(auth.uid(), 'mega_events:manage'));

-- 8. Update handle_new_user() to populate roll_number, coalesce OAuth name, and force admin_status = 'pending'
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  default_role public.user_role;
  default_name text;
  default_roll text;
  resolved_name text;
begin
  if lower(coalesce(new.email, '')) like '%@iitp.ac.in' then
    default_role := 'volunteer'::public.user_role;
    default_name := 'Student Volunteer';
  else
    default_role := 'public'::public.user_role;
    default_name := 'User';
  end if;

  default_roll := nullif(trim(coalesce(new.raw_user_meta_data->>'roll_number', '')), '');
  resolved_name := coalesce(
    nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', '')), ''),
    nullif(trim(coalesce(new.raw_user_meta_data->>'name', '')), ''),
    default_name
  );

  insert into public.profiles (id, full_name, roll_number, email, role, admin_status)
  values (
    new.id,
    resolved_name,
    default_roll,
    new.email,
    default_role,
    'pending'::public.approval_status
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Backfill profiles for any existing auth.users rows missing a profile
insert into public.profiles (id, full_name, roll_number, email, role, admin_status)
select
  u.id,
  coalesce(
    nullif(trim(coalesce(u.raw_user_meta_data->>'full_name', '')), ''),
    nullif(trim(coalesce(u.raw_user_meta_data->>'name', '')), ''),
    case
      when lower(coalesce(u.email, '')) like '%@iitp.ac.in' then 'Student Volunteer'
      else 'User'
    end
  ),
  nullif(trim(coalesce(u.raw_user_meta_data->>'roll_number', '')), ''),
  u.email,
  case
    when lower(coalesce(u.email, '')) like '%@iitp.ac.in' then 'volunteer'::public.user_role
    else 'public'::public.user_role
  end,
  'pending'::public.approval_status
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null
  and u.email is not null
on conflict (id) do nothing;

-- 9. Create public storage bucket `event-media` and permission-checked policies
insert into storage.buckets (id, name, public)
values ('event-media', 'event-media', true)
on conflict (id) do update set public = true;

drop policy if exists "Public read access on event-media" on storage.objects;
create policy "Public read access on event-media" on storage.objects
  for select using (bucket_id = 'event-media');

drop policy if exists "Authenticated admins can upload event-media" on storage.objects;
create policy "Authenticated admins can upload event-media" on storage.objects
  for insert with check (
    bucket_id = 'event-media'
    and auth.role() = 'authenticated'
    and public.has_permission(auth.uid(), 'media:manage')
  );

drop policy if exists "Authenticated admins can update event-media" on storage.objects;
create policy "Authenticated admins can update event-media" on storage.objects
  for update
  using (
    bucket_id = 'event-media'
    and auth.role() = 'authenticated'
    and public.has_permission(auth.uid(), 'media:manage')
  )
  with check (
    bucket_id = 'event-media'
    and auth.role() = 'authenticated'
    and public.has_permission(auth.uid(), 'media:manage')
  );

drop policy if exists "Authenticated admins can delete event-media" on storage.objects;
create policy "Authenticated admins can delete event-media" on storage.objects
  for delete using (
    bucket_id = 'event-media'
    and auth.role() = 'authenticated'
    and (
      public.has_permission(auth.uid(), 'media:manage')
      or public.has_permission(auth.uid(), 'events:delete')
    )
  );
