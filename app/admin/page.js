'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  Layers,
  Plus,
  RotateCcw,
  ShieldCheck,
  Users,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { ADMIN_STATUSES, PERMISSIONS } from '@/lib/auth/constants';
import { canManageAnyWing, hasPermission } from '@/lib/auth/permissions';
import PermissionGate from '@/components/admin/PermissionGate';
import { RoleBadge, StatusBadge, WingBadge } from '@/components/admin/StatusBadge';
import AdminGuard from './AdminGuard';
import { useAdmin } from './AdminContext';

function formatShortDate(dateStr) {
  if (!dateStr) return 'Date TBD';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function AdminDashboardPage() {
  const {
    currentUser,
    wings,
    events,
    megaEvents,
    users,
    pendingUsersCount,
    resetDemoData,
  } = useAdmin();

  const wingMap = useMemo(() => {
    const map = new Map();
    for (const w of wings) map.set(w.id, w);
    return map;
  }, [wings]);

  const pendingUsers = useMemo(
    () => users.filter((u) => u.adminStatus === ADMIN_STATUSES.PENDING),
    [users]
  );

  const manageableEventsCount = useMemo(
    () =>
      events.filter((ev) => canManageAnyWing(currentUser, ev.wing_ids)).length,
    [events, currentUser]
  );

  const activeWingsCount = currentUser?.allWings
    ? wings.length
    : currentUser?.allowedWingIds?.length || 0;

  return (
    <AdminGuard>
      <div className="space-y-6">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#021838] to-[#00256d] rounded-2xl p-6 sm:p-8 text-white shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                NSS IIT Patna Admin Dashboard
              </span>
              <RoleBadge role={currentUser?.role} className="bg-white/10 text-white border-white/20" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Welcome, {currentUser?.fullName}
            </h1>
            <p className="text-sm text-white/75 max-w-2xl">
              {currentUser?.allWings
                ? 'You have portal-wide wing visibility. Create events, curate mega campaigns, and keep public galleries up to date.'
                : 'Your workspace is scoped to your assigned wing(s). You can view all portal events and manage events in your assigned wings.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <PermissionGate access={currentUser} permission={PERMISSIONS.EVENTS_CREATE}>
              <Link
                href="/admin/events/new"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-xs transition-colors"
              >
                <Plus className="w-4 h-4" />
                New Event
              </Link>
            </PermissionGate>
            <button
              type="button"
              onClick={resetDemoData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white/90 text-xs font-semibold border border-white/15 cursor-pointer transition-colors"
              title="Reset local demo preview state"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Demo
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Total Portal Events</span>
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#00256d] flex items-center justify-center">
                <CalendarDays className="w-4 h-4" />
              </div>
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-3">{events.length}</p>
            <p className="text-xs text-slate-500 mt-1">
              {manageableEventsCount} editable in your wing scope
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Mega Events</span>
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Layers className="w-4 h-4" />
              </div>
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-3">{megaEvents.length}</p>
            <p className="text-xs text-slate-500 mt-1">Curated multi-event collections</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Assigned Wings</span>
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-3">
              {activeWingsCount} / {wings.length}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {currentUser?.allWings ? 'Unrestricted across all wings' : 'Scoped wing permissions'}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Pending Approvals</span>
              <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-3">{pendingUsersCount}</p>
            <p className="text-xs text-slate-500 mt-1">
              {hasPermission(currentUser, PERMISSIONS.USERS_APPROVE)
                ? 'Awaiting Super Admin review'
                : 'Managed by Super Admin'}
            </p>
          </div>
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Recent Events */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Recent Events</h2>
                <p className="text-xs text-slate-500">Latest activities across NSS IIT Patna</p>
              </div>
              <Link
                href="/admin/events"
                className="text-xs font-semibold text-[#00256d] hover:underline inline-flex items-center gap-1"
              >
                Manage All <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="divide-y divide-slate-100">
              {events.slice(0, 5).map((ev) => {
                const canEdit =
                  hasPermission(currentUser, PERMISSIONS.EVENTS_UPDATE) &&
                  canManageAnyWing(currentUser, ev.wing_ids);
                return (
                  <div
                    key={ev.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {ev.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>{formatShortDate(ev.event_date)}</span>
                        <span>•</span>
                        <span>{ev.venue || 'IIT Patna'}</span>
                        {(ev.wing_ids || []).map((wid) => {
                          const w = wingMap.get(wid);
                          return w ? <WingBadge key={wid} name={w.name} className="text-[10px]" /> : null;
                        })}
                      </div>
                    </div>
                    {canEdit && (
                      <Link
                        href={`/admin/events/${ev.id}/edit`}
                        className="shrink-0 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                      >
                        Edit
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Pending Approvals (for Super Admin) or Active Permissions */}
          <div className="space-y-6">
            <PermissionGate
              access={currentUser}
              permission={[PERMISSIONS.USERS_APPROVE, PERMISSIONS.ROLES_MANAGE]}
            >
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-600" />
                    <h2 className="text-sm font-bold text-slate-900">Approval Queue</h2>
                  </div>
                  <Link
                    href="/admin/users"
                    className="text-xs font-semibold text-[#00256d] hover:underline"
                  >
                    Open Queue
                  </Link>
                </div>
                <div className="p-5 space-y-3">
                  {pendingUsers.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-4">
                      All admin requests have been reviewed.
                    </p>
                  ) : (
                    pendingUsers.slice(0, 4).map((u) => (
                      <div
                        key={u.id}
                        className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {u.fullName}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">{u.email}</p>
                        </div>
                        <StatusBadge status={u.adminStatus} />
                      </div>
                    ))
                  )}
                </div>
              </div>
            </PermissionGate>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">Your Active Permissions</h2>
              <div className="flex flex-wrap gap-1.5">
                {(currentUser?.permissions || []).map((perm) => (
                  <span
                    key={perm}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-mono text-[11px] border border-slate-200"
                  >
                    {perm}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </AdminGuard>
  );
}
