'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import mediaManifest from '@/data/media_manifest.json';
import {
  ADMIN_STATUSES,
  PERMISSIONS,
  ROLE_PRESETS,
  ROLES,
} from '@/lib/auth/constants';
import { isIitpEmail } from '@/lib/auth/permissions';

const STORAGE_KEY = 'nss_admin_frontend_state_v1';

export const INITIAL_WINGS = [
  {
    id: 'w-teaching',
    name: 'Teaching and Technical Wing',
    slug: 'teaching-and-technical',
    description:
      'Regular evening classes, homework guidance, computer literacy, and digital skill workshops.',
  },
  {
    id: 'w-rural',
    name: 'Rural Development',
    slug: 'rural-development',
    description:
      'Vocational training, solar installations, self-help groups, and government welfare awareness.',
  },
  {
    id: 'w-environment',
    name: 'Environment Wing',
    slug: 'environment',
    description:
      'Campus cleanliness campaigns, seasonal tree plantation drives, and sustainability lectures.',
  },
  {
    id: 'w-dnc',
    name: 'DNC Wing',
    slug: 'dnc',
    description:
      'Graphic design, multimedia production, event photography, and visual storytelling.',
  },
  {
    id: 'w-prerna',
    name: 'Prerna Wing',
    slug: 'prerna',
    description:
      'Health camps, blood donation drives, legal literacy, street play awareness, and clothing drives.',
  },
];

export const INITIAL_COLLABORATORS = [
  { id: 'c0000000-0000-0000-0000-000000000008', name: 'NSMCH Bihta' },
  { id: 'c0000000-0000-0000-0000-000000000009', name: 'TAL Blood Aid' },
  { id: 'c0000000-0000-0000-0000-000000000010', name: 'Bhakti Vedanta Club (BVC)' },
];

export const INITIAL_USERS = [
  {
    id: 'u-super-admin',
    fullName: 'Dr. Somanath Pradhan',
    email: 'pic_nss@iitp.ac.in',
    rollNumber: '',
    role: ROLES.SUPER_ADMIN,
    adminStatus: ADMIN_STATUSES.APPROVED,
    permissions: [...ROLE_PRESETS[ROLES.SUPER_ADMIN].permissions],
    allWings: true,
    allowedWingIds: [],
    requestedAt: '2026-07-02T10:00:00Z',
  },
  {
    id: 'u-gen-sec',
    fullName: 'Ade Balakrishna',
    email: 'ade.balakrishna@iitp.ac.in',
    rollNumber: '2201EE04',
    role: ROLES.GENERAL_SECRETARY,
    adminStatus: ADMIN_STATUSES.APPROVED,
    permissions: [...ROLE_PRESETS[ROLES.GENERAL_SECRETARY].permissions],
    allWings: true,
    allowedWingIds: [],
    requestedAt: '2026-07-05T11:30:00Z',
  },
  {
    id: 'u-env-sec',
    fullName: 'Aditi Kashyap',
    email: 'aditi_2301ce12@iitp.ac.in',
    rollNumber: '2301CE12',
    role: ROLES.CELL_SECRETARY,
    adminStatus: ADMIN_STATUSES.APPROVED,
    permissions: [...ROLE_PRESETS[ROLES.CELL_SECRETARY].permissions],
    allWings: false,
    allowedWingIds: ['w-environment'],
    requestedAt: '2026-07-10T09:15:00Z',
  },
  {
    id: 'u-volunteer',
    fullName: 'Rohit Roy',
    email: 'rohit_2401cs31@iitp.ac.in',
    rollNumber: '2401CS31',
    role: ROLES.VOLUNTEER,
    adminStatus: ADMIN_STATUSES.APPROVED,
    permissions: [PERMISSIONS.EVENTS_VIEW],
    allWings: false,
    allowedWingIds: ['w-prerna'],
    requestedAt: '2026-07-12T14:20:00Z',
  },
  {
    id: 'u-pending-1',
    fullName: 'Ananya Verma',
    email: 'ananya_2401me18@iitp.ac.in',
    rollNumber: '2401ME18',
    role: ROLES.CELL_SECRETARY,
    adminStatus: ADMIN_STATUSES.PENDING,
    permissions: [],
    allWings: false,
    allowedWingIds: [],
    requestedAt: '2026-10-12T08:40:00Z',
  },
  {
    id: 'u-pending-2',
    fullName: 'Karan Raj',
    email: 'karan_2401ai09@iitp.ac.in',
    rollNumber: '2401AI09',
    role: ROLES.VOLUNTEER,
    adminStatus: ADMIN_STATUSES.PENDING,
    permissions: [],
    allWings: false,
    allowedWingIds: [],
    requestedAt: '2026-10-13T16:05:00Z',
  },
  {
    id: 'u-rejected-1',
    fullName: 'Demo Rejected Account',
    email: 'former_2101ee99@iitp.ac.in',
    rollNumber: '2101EE99',
    role: ROLES.VOLUNTEER,
    adminStatus: ADMIN_STATUSES.REJECTED,
    permissions: [],
    allWings: false,
    allowedWingIds: [],
    requestedAt: '2026-09-01T12:00:00Z',
  },
];

export const INITIAL_EVENTS = [
  {
    id: 'e0000000-0000-0000-0000-000000000101',
    title: 'Health Check-up Campaign for Safai Mitras',
    venue: 'Gymkhana, IIT Patna',
    details:
      'Part of the Swachhata Hi Seva campaign. A basic health screening and awareness drive focused on personal health, hygiene, and essential medical guidance for campus safai mitras and support workers.',
    event_date: '2026-10-01T10:00:00+05:30',
    wing_ids: ['w-prerna'],
    tags: ['Health', 'Swachhata Hi Seva', 'Community Welfare'],
    resources: [],
    collaborators: ['c0000000-0000-0000-0000-000000000008'],
    media: [
      {
        id: 'm-101',
        media_url: 'events/2025-2026/prerna/health check up camp (5th april 2026)',
        caption: 'Campus medical checkup camp folder',
        is_thumbnail: true,
        sourceType: 'repo',
      },
    ],
  },
  {
    id: 'e0000000-0000-0000-0000-000000000102',
    title: 'Swachhata Hi Seva Cleanliness Drive 02',
    venue: 'Gate 2, IIT Patna',
    details:
      'The second day of the two-day campus-wide cleanliness campaign aimed at promoting waste segregation, plastic-free zones, and environmental responsibility.',
    event_date: '2026-10-02T08:00:00+05:30',
    wing_ids: ['w-environment'],
    tags: ['Environment', 'Cleanliness Drive', 'Swachhata Hi Seva'],
    resources: ['https://nss.iitp.ac.in/reports/shs-day2.pdf'],
    collaborators: [],
    media: [
      {
        id: 'm-102',
        media_url: 'events/2025-2026/environmental/cleanliness drive (28th march 2026)',
        caption: 'Cleanliness drive gallery',
        is_thumbnail: true,
        sourceType: 'repo',
      },
    ],
  },
  {
    id: 'e0000000-0000-0000-0000-000000000103',
    title: 'Evening Digital Literacy Workshop',
    venue: 'Tutorial Block, IIT Patna',
    details:
      'Interactive evening workshop teaching basic spreadsheet skills, internet safety, and coding fundamentals to students from neighboring Bihta schools.',
    event_date: '2026-10-18T17:00:00+05:30',
    wing_ids: ['w-teaching'],
    tags: ['Education', 'Workshop'],
    resources: [],
    collaborators: [],
    media: [
      {
        id: 'm-103',
        media_url: '/home_slider/nss_home.jpg',
        caption: 'Volunteers mentoring school children',
        is_thumbnail: true,
        sourceType: 'repo',
      },
    ],
  },
  {
    id: 'e0000000-0000-0000-0000-000000000104',
    title: 'Amhara Village Sanitation & Solar Awareness',
    venue: 'Amhara Village, Bihta',
    details:
      'Field outreach drive surveying rural sanitation access and demonstrating low-cost solar lighting setups with village panchayat volunteers.',
    event_date: '2026-11-08T09:30:00+05:30',
    wing_ids: ['w-rural', 'w-environment'],
    tags: ['Rural Outreach', 'Environment', 'Awareness'],
    resources: [],
    collaborators: [],
    media: [
      {
        id: 'm-104',
        media_url: '/home_slider/SWACHHATA_HI_SEVA.jpeg',
        caption: 'Outreach banner',
        is_thumbnail: true,
        sourceType: 'repo',
      },
    ],
  },
];

export const INITIAL_MEGA_EVENTS = [
  {
    id: 'me-2026-shs',
    title: 'Swachhata Hi Seva Campaign 2026',
    description:
      'Multi-day cleanliness, health checkup, and sustainability outreach across IIT Patna campus and neighboring Bihta communities.',
    start_date: '2026-10-01T00:00:00Z',
    end_date: '2026-10-05T23:59:59Z',
    events: [
      'e0000000-0000-0000-0000-000000000101',
      'e0000000-0000-0000-0000-000000000102',
    ],
  },
];

const AdminContext = createContext(null);

export function AdminProvider({ children }) {
  const [users, setUsers] = useState(INITIAL_USERS);
  const [events, setEvents] = useState(INITIAL_EVENTS);
  const [megaEvents, setMegaEvents] = useState(INITIAL_MEGA_EVENTS);
  const [currentUserId, setCurrentUserId] = useState('u-super-admin');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed.users)) setUsers(parsed.users);
          if (Array.isArray(parsed.events)) setEvents(parsed.events);
          if (Array.isArray(parsed.megaEvents)) setMegaEvents(parsed.megaEvents);
          if (parsed.currentUserId !== undefined) setCurrentUserId(parsed.currentUserId);
        }
      } catch {
        // ignore corrupted local preview cache
      } finally {
        if (active) setHydrated(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ users, events, megaEvents, currentUserId })
      );
    } catch {
      // ignore storage quota limits
    }
  }, [users, events, megaEvents, currentUserId, hydrated]);

  const currentUser = useMemo(
    () => users.find((u) => u.id === currentUserId) || null,
    [users, currentUserId]
  );

  const repoMediaFolders = useMemo(() => {
    return Object.entries(mediaManifest)
      .filter(([key]) => key.startsWith('events/'))
      .map(([path, items]) => ({
        path,
        count: Array.isArray(items) ? items.length : 0,
      }))
      .sort((a, b) => a.path.localeCompare(b.path));
  }, []);

  const demoPersonas = useMemo(
    () =>
      users
        .filter((u) =>
          [
            'u-super-admin',
            'u-gen-sec',
            'u-env-sec',
            'u-volunteer',
            'u-pending-1',
            'u-rejected-1',
          ].includes(u.id)
        )
        .map((u) => ({
          id: u.id,
          label: `${u.fullName.split(' ')[0]} (${
            u.adminStatus !== ADMIN_STATUSES.APPROVED
              ? u.adminStatus
              : ROLE_PRESETS[u.role]?.shortLabel || u.role
          })`,
        })),
    [users]
  );

  // Auth actions (frontend state + backend-ready signatures)
  const signInWithEmail = async ({ email }) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!isIitpEmail(cleanEmail)) {
      throw new Error('Only @iitp.ac.in institutional email addresses are permitted.');
    }
    const existing = users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (existing) {
      setCurrentUserId(existing.id);
      return existing;
    }
    // Create a pending session user when testing a brand-new @iitp.ac.in email
    const newUser = {
      id: `u-${Date.now()}`,
      fullName: cleanEmail.split('@')[0].replace(/[._]/g, ' '),
      email: cleanEmail,
      rollNumber: '',
      role: ROLES.VOLUNTEER,
      adminStatus: ADMIN_STATUSES.PENDING,
      permissions: [],
      allWings: false,
      allowedWingIds: [],
      requestedAt: new Date().toISOString(),
    };
    setUsers((prev) => [newUser, ...prev]);
    setCurrentUserId(newUser.id);
    return newUser;
  };

  const registerWithEmail = async ({ fullName, email, rollNumber }) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!isIitpEmail(cleanEmail)) {
      throw new Error('Only @iitp.ac.in institutional email addresses are permitted.');
    }
    const existing = users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (existing) {
      throw new Error('An account with this @iitp.ac.in email already exists. Please sign in.');
    }
    const newUser = {
      id: `u-${Date.now()}`,
      fullName: fullName.trim(),
      email: cleanEmail,
      rollNumber: rollNumber?.trim() || '',
      role: ROLES.VOLUNTEER,
      adminStatus: ADMIN_STATUSES.PENDING,
      permissions: [],
      allWings: false,
      allowedWingIds: [],
      requestedAt: new Date().toISOString(),
    };
    setUsers((prev) => [newUser, ...prev]);
    setCurrentUserId(newUser.id);
    return newUser;
  };

  const signInWithMicrosoft = async (simulatedEmail = 'pic_nss@iitp.ac.in') => {
    if (!isIitpEmail(simulatedEmail)) {
      throw new Error('iitp_only');
    }
    return signInWithEmail({ email: simulatedEmail });
  };

  const signOut = async () => {
    setCurrentUserId(null);
  };

  const switchPersona = (userId) => {
    setCurrentUserId(userId || null);
  };

  // Event CRUD
  const createEvent = async (payload) => {
    const newEvent = {
      ...payload,
      id: `e-${Date.now()}`,
    };
    setEvents((prev) => [newEvent, ...prev]);
    return newEvent;
  };

  const updateEvent = async (id, payload) => {
    setEvents((prev) =>
      prev.map((ev) => (ev.id === id ? { ...ev, ...payload, id } : ev))
    );
  };

  const deleteEvent = async (id) => {
    setEvents((prev) => prev.filter((ev) => ev.id !== id));
    setMegaEvents((prev) =>
      prev.map((me) => ({
        ...me,
        events: (me.events || []).filter((eid) => eid !== id),
      }))
    );
  };

  // Mega Event CRUD
  const createMegaEvent = async (payload) => {
    const newMega = {
      ...payload,
      id: `me-${Date.now()}`,
    };
    setMegaEvents((prev) => [newMega, ...prev]);
    return newMega;
  };

  const updateMegaEvent = async (id, payload) => {
    setMegaEvents((prev) =>
      prev.map((me) => (me.id === id ? { ...me, ...payload, id } : me))
    );
  };

  const deleteMegaEvent = async (id) => {
    setMegaEvents((prev) => prev.filter((me) => me.id !== id));
  };

  // User Access Management (Super Admin)
  const updateUserAccess = async (payload) => {
    setUsers((prev) =>
      prev.map((u) =>
        u.id === payload.user_id
          ? {
              ...u,
              role: payload.role,
              adminStatus: payload.admin_status,
              permissions: payload.permissions,
              allWings: payload.all_wings,
              allowedWingIds: payload.allowed_wing_ids,
            }
          : u
      )
    );
  };

  const quickSetUserStatus = async (userId, nextStatus) => {
    setUsers((prev) =>
      prev.map((u) => {
        if (u.id !== userId) return u;
        const preset = ROLE_PRESETS[u.role] || ROLE_PRESETS[ROLES.VOLUNTEER];
        const nextPermissions =
          nextStatus === ADMIN_STATUSES.APPROVED && (!u.permissions || u.permissions.length === 0)
            ? [...preset.permissions]
            : u.permissions;
        return {
          ...u,
          adminStatus: nextStatus,
          permissions: nextPermissions,
        };
      })
    );
  };

  const resetDemoData = () => {
    setUsers(INITIAL_USERS);
    setEvents(INITIAL_EVENTS);
    setMegaEvents(INITIAL_MEGA_EVENTS);
    setCurrentUserId('u-super-admin');
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const pendingUsersCount = useMemo(
    () => users.filter((u) => u.adminStatus === ADMIN_STATUSES.PENDING).length,
    [users]
  );

  return (
    <AdminContext.Provider
      value={{
        hydrated,
        wings: INITIAL_WINGS,
        collaborators: INITIAL_COLLABORATORS,
        repoMediaFolders,
        users,
        events,
        megaEvents,
        currentUser,
        pendingUsersCount,
        demoPersonas,
        signInWithEmail,
        registerWithEmail,
        signInWithMicrosoft,
        signOut,
        switchPersona,
        createEvent,
        updateEvent,
        deleteEvent,
        createMegaEvent,
        updateMegaEvent,
        deleteMegaEvent,
        updateUserAccess,
        quickSetUserStatus,
        resetDemoData,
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
