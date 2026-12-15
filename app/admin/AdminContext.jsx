'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import mediaManifest from '@/data/media_manifest.json';
import { createClient as createBrowserSupabaseClient } from '@/utils/supabase/client';
import {
  ADMIN_STATUSES,
  ALL_PERMISSION_KEYS,
  ROLES,
} from '@/lib/auth/constants';
import { isIitpEmail, isSuperAdmin } from '@/lib/auth/permissions';
import {
  loginWithEmailAction,
  registerWithEmailAction,
  signInWithMicrosoftAction,
  signOutAdminAction,
} from '@/app/admin/login/actions';
import {
  createEventAction,
  deleteEventAction,
  listEventsAction,
  updateEventAction,
} from '@/app/admin/events/actions';
import {
  createMegaEventAction,
  deleteMegaEventAction,
  listMegaEventsAction,
  updateMegaEventAction,
} from '@/app/admin/mega-events/actions';
import {
  approveUserAction,
  listUsersAction,
  rejectUserAction,
  updateUserAccessAction,
} from '@/app/admin/users/actions';

const AdminContext = createContext(null);

function buildAccessFromSessionAndProfile(authUser, profile, permRow) {
  if (!authUser || !isIitpEmail(authUser.email)) return null;

  const role = profile?.role || ROLES.VOLUNTEER;
  const adminStatus = profile?.admin_status || ADMIN_STATUSES.PENDING;
  const isSuper = role === ROLES.SUPER_ADMIN;

  return {
    id: authUser.id,
    fullName:
      profile?.full_name ||
      authUser.user_metadata?.full_name ||
      authUser.user_metadata?.name ||
      authUser.email.split('@')[0],
    email: authUser.email,
    rollNumber: profile?.roll_number || authUser.user_metadata?.roll_number || '',
    role,
    adminStatus,
    admin_status: adminStatus,
    permissions:
      adminStatus !== ADMIN_STATUSES.APPROVED
        ? []
        : isSuper
          ? [...ALL_PERMISSION_KEYS]
          : Array.isArray(permRow?.permissions)
            ? permRow.permissions
            : [],
    allWings:
      adminStatus === ADMIN_STATUSES.APPROVED && (isSuper || Boolean(permRow?.all_wings)),
    all_wings:
      adminStatus === ADMIN_STATUSES.APPROVED && (isSuper || Boolean(permRow?.all_wings)),
    allowedWingIds:
      adminStatus !== ADMIN_STATUSES.APPROVED || isSuper || permRow?.all_wings
        ? []
        : Array.isArray(permRow?.allowed_wing_ids)
          ? permRow.allowed_wing_ids
          : [],
    allowed_wing_ids:
      adminStatus !== ADMIN_STATUSES.APPROVED || isSuper || permRow?.all_wings
        ? []
        : Array.isArray(permRow?.allowed_wing_ids)
          ? permRow.allowed_wing_ids
          : [],
  };
}

export function AdminProvider({ children }) {
  const browserSupabase = useMemo(() => {
    try {
      return createBrowserSupabaseClient();
    } catch {
      return null;
    }
  }, []);

  const [wings, setWings] = useState([]);
  const [collaborators, setCollaborators] = useState([]);
  const [users, setUsers] = useState([]);
  const [events, setEvents] = useState([]);
  const [megaEvents, setMegaEvents] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [schemaReady, setSchemaReady] = useState(true);
  const [hydrated, setHydrated] = useState(false);

  const loadAdminWorkspace = useCallback(async () => {
    if (!browserSupabase) {
      setCurrentUser(null);
      setEvents([]);
      setMegaEvents([]);
      setUsers([]);
      setHydrated(true);
      return;
    }

    try {
      const { data: userRes } = await browserSupabase.auth.getUser();
      const authUser = userRes?.user || null;

      if (!authUser || !isIitpEmail(authUser.email)) {
        setCurrentUser(null);
        setEvents([]);
        setMegaEvents([]);
        setUsers([]);
        setHydrated(true);
        return;
      }

      const [wingsRes, collabRes, profileRes, permRes] = await Promise.all([
        browserSupabase
          .from('wings')
          .select('id, name, slug, description, logo_url')
          .order('name', { ascending: true }),
        browserSupabase
          .from('collaborators')
          .select('id, name, logo_url, url')
          .order('name', { ascending: true }),
        browserSupabase
          .from('profiles')
          .select('id, full_name, roll_number, email, role, admin_status')
          .eq('id', authUser.id)
          .maybeSingle(),
        browserSupabase
          .from('user_permissions')
          .select('permissions, all_wings, allowed_wing_ids')
          .eq('user_id', authUser.id)
          .maybeSingle(),
      ]);

      setWings(wingsRes?.data || []);
      setCollaborators(collabRes?.data || []);

      const isSchemaMissing =
        profileRes?.error?.code === '42703' ||
        profileRes?.error?.code === '42P01' ||
        permRes?.error?.code === '42703' ||
        permRes?.error?.code === '42P01';

      if (isSchemaMissing) {
        setSchemaReady(false);
      } else {
        setSchemaReady(true);
      }

      const accessObj = buildAccessFromSessionAndProfile(
        authUser,
        profileRes?.data || null,
        permRes?.data || null
      );
      setCurrentUser(accessObj);

      if (accessObj && accessObj.adminStatus === ADMIN_STATUSES.APPROVED) {
        const [evActionRes, meActionRes, usersActionRes] = await Promise.all([
          listEventsAction(),
          listMegaEventsAction(),
          isSuperAdmin(accessObj) ? listUsersAction() : Promise.resolve(null),
        ]);

        if (evActionRes?.ok && Array.isArray(evActionRes.data)) {
          setEvents(evActionRes.data);
        } else {
          setEvents([]);
        }

        if (meActionRes?.ok && Array.isArray(meActionRes.data)) {
          setMegaEvents(meActionRes.data);
        } else {
          setMegaEvents([]);
        }

        if (usersActionRes?.ok && Array.isArray(usersActionRes.data)) {
          setUsers(usersActionRes.data);
        } else {
          setUsers([]);
        }
      } else {
        setEvents([]);
        setMegaEvents([]);
        setUsers([]);
      }
    } catch {
      setCurrentUser(null);
    } finally {
      setHydrated(true);
    }
  }, [browserSupabase]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        loadAdminWorkspace();
      }
    });

    if (!browserSupabase?.auth) {
      return () => {
        active = false;
      };
    }

    const { data: listener } = browserSupabase.auth.onAuthStateChange(() => {
      if (active) {
        loadAdminWorkspace();
      }
    });

    return () => {
      active = false;
      listener?.subscription?.unsubscribe?.();
    };
  }, [browserSupabase, loadAdminWorkspace]);

  const repoMediaFolders = useMemo(() => {
    return Object.entries(mediaManifest)
      .filter(([key]) => key.startsWith('events/'))
      .map(([path, items]) => ({
        path,
        count: Array.isArray(items) ? items.length : 0,
      }))
      .sort((a, b) => a.path.localeCompare(b.path));
  }, []);

  const signInWithEmail = async ({ email, password }) => {
    const res = await loginWithEmailAction({ email, password });
    if (!res?.ok) {
      throw new Error(res?.error || 'Unable to sign in.');
    }
    await loadAdminWorkspace();
    return {
      id: res.user?.id,
      email: res.user?.email,
      adminStatus: res.adminStatus,
      redirectTo: res.redirectTo,
    };
  };

  const registerWithEmail = async ({
    fullName,
    email,
    rollNumber,
    password,
    confirmPassword,
  }) => {
    const res = await registerWithEmailAction({
      fullName,
      email,
      rollNumber,
      password,
      confirmPassword: confirmPassword ?? password,
    });
    if (!res?.ok) {
      throw new Error(res?.error || 'Unable to register.');
    }
    await loadAdminWorkspace();
    return {
      email,
      adminStatus: res.adminStatus || ADMIN_STATUSES.PENDING,
      requiresEmailVerification: Boolean(res.requiresEmailVerification),
      redirectTo: res.redirectTo || '/admin/pending',
      message: res.message,
    };
  };

  const signInWithMicrosoft = async (nextPath = '/admin') => {
    const res = await signInWithMicrosoftAction(nextPath);
    if (!res?.ok || !res?.url) {
      throw new Error(res?.error || 'Microsoft sign-in failed.');
    }
    if (typeof window !== 'undefined') {
      window.location.href = res.url;
    }
    return null;
  };

  const signOut = async () => {
    await signOutAdminAction();
    setCurrentUser(null);
    setEvents([]);
    setMegaEvents([]);
    setUsers([]);
  };

  // Event CRUD via Server Actions
  const createEvent = async (payload) => {
    const res = await createEventAction(payload);
    if (!res?.ok) {
      throw new Error(res?.error || 'Failed to create event.');
    }
    setEvents((prev) => [res.data, ...prev]);
    return res.data;
  };

  const updateEvent = async (id, payload) => {
    const res = await updateEventAction(id, payload);
    if (!res?.ok) {
      throw new Error(res?.error || 'Failed to update event.');
    }
    setEvents((prev) => prev.map((ev) => (ev.id === id ? res.data : ev)));
    return res.data;
  };

  const deleteEvent = async (id) => {
    const res = await deleteEventAction(id);
    if (!res?.ok) {
      throw new Error(res?.error || 'Failed to delete event.');
    }
    setEvents((prev) => prev.filter((ev) => ev.id !== id));
    setMegaEvents((prev) =>
      prev.map((me) => ({
        ...me,
        events: (me.events || []).filter((eid) => eid !== id),
      }))
    );
  };

  // Mega Event CRUD via Server Actions
  const createMegaEvent = async (payload) => {
    const res = await createMegaEventAction(payload);
    if (!res?.ok) {
      throw new Error(res?.error || 'Failed to create mega event.');
    }
    setMegaEvents((prev) => [res.data, ...prev]);
    return res.data;
  };

  const updateMegaEvent = async (id, payload) => {
    const res = await updateMegaEventAction(id, payload);
    if (!res?.ok) {
      throw new Error(res?.error || 'Failed to update mega event.');
    }
    setMegaEvents((prev) => prev.map((me) => (me.id === id ? res.data : me)));
    return res.data;
  };

  const deleteMegaEvent = async (id) => {
    const res = await deleteMegaEventAction(id);
    if (!res?.ok) {
      throw new Error(res?.error || 'Failed to delete mega event.');
    }
    setMegaEvents((prev) => prev.filter((me) => me.id !== id));
  };

  // User Access Management via Server Actions
  const updateUserAccess = async (payload) => {
    const res = await updateUserAccessAction(payload);
    if (!res?.ok) {
      throw new Error(res?.error || 'Failed to update user access.');
    }
    setUsers((prev) =>
      prev.map((u) => (u.id === res.data.id ? res.data : u))
    );
    return res.data;
  };

  const quickSetUserStatus = async (userId, nextStatus) => {
    const res =
      nextStatus === ADMIN_STATUSES.APPROVED
        ? await approveUserAction(userId)
        : await rejectUserAction(userId);
    if (!res?.ok) {
      throw new Error(res?.error || 'Failed to update user status.');
    }
    setUsers((prev) =>
      prev.map((u) => (u.id === res.data.id ? res.data : u))
    );
    return res.data;
  };

  const pendingUsersCount = useMemo(
    () => users.filter((u) => u.adminStatus === ADMIN_STATUSES.PENDING).length,
    [users]
  );

  return (
    <AdminContext.Provider
      value={{
        hydrated,
        schemaReady,
        browserSupabase,
        wings,
        collaborators,
        repoMediaFolders,
        users,
        events,
        megaEvents,
        currentUser,
        pendingUsersCount,
        demoPersonas: [],
        signInWithEmail,
        registerWithEmail,
        signInWithMicrosoft,
        signOut,
        switchPersona: () => {},
        createEvent,
        updateEvent,
        deleteEvent,
        createMegaEvent,
        updateMegaEvent,
        deleteMegaEvent,
        updateUserAccess,
        quickSetUserStatus,
        resetDemoData: loadAdminWorkspace,
        refreshWorkspace: loadAdminWorkspace,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) {
    throw new Error('useAdmin must be used within an AdminProvider');
  }
  return ctx;
}
