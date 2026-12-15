'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CalendarRange,
  Edit3,
  Layers,
  Plus,
  Trash2,
} from 'lucide-react';
import { PERMISSIONS } from '@/lib/auth/constants';
import { hasPermission } from '@/lib/auth/permissions';
import PermissionGate from '@/components/admin/PermissionGate';
import AdminGuard from '../AdminGuard';
import { useAdmin } from '../AdminContext';

function formatRange(start, end) {
  const fmt = (d) => {
    if (!d) return null;
    const parsed = new Date(d);
    if (Number.isNaN(parsed.getTime())) return d;
    return parsed.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };
  const s = fmt(start) || 'TBD';
  const e = fmt(end);
  return e ? `${s} – ${e}` : s;
}

export default function AdminMegaEventsPage() {
  const { currentUser, megaEvents, events, deleteMegaEvent } = useAdmin();
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [actionError, setActionError] = useState(null);

  const eventMap = useMemo(() => {
    const map = new Map();
    for (const ev of events) map.set(ev.id, ev);
    return map;
  }, [events]);

  const canManageMega = hasPermission(currentUser, PERMISSIONS.MEGA_EVENTS_MANAGE);

  return (
    <AdminGuard
      requiredPermissions={[PERMISSIONS.EVENTS_VIEW, PERMISSIONS.MEGA_EVENTS_MANAGE]}
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Mega Events</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Curated collections of multiple NSS events grouped under a flagship campaign.
            </p>
          </div>
          <PermissionGate access={currentUser} permission={PERMISSIONS.MEGA_EVENTS_MANAGE}>
            <Link
              href="/admin/mega-events/new"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              New Mega Event
            </Link>
          </PermissionGate>
        </div>

        <div className="grid grid-cols-1 gap-4">
          {actionError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}
          {megaEvents.map((me) => {
            const linked = (me.events || []).map((id) => eventMap.get(id)).filter(Boolean);
            return (
              <div
                key={me.id}
                className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                        <Layers className="w-4 h-4" />
                      </span>
                      <h2 className="text-lg font-bold text-slate-900">{me.title}</h2>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                        {linked.length} {linked.length === 1 ? 'event' : 'events'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      <CalendarRange className="w-3.5 h-3.5 text-amber-600" />
                      {formatRange(me.start_date, me.end_date)}
                    </p>
                    {me.description && (
                      <p className="text-sm text-slate-600 max-w-3xl pt-1">
                        {me.description}
                      </p>
                    )}
                  </div>

                  {canManageMega && (
                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        href={`/admin/mega-events/${me.id}/edit`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit
                      </Link>
                      {confirmDeleteId === me.id ? (
                        <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5">
                          <span className="text-[11px] font-semibold text-rose-700">
                            Delete?
                          </span>
                          <button
                            type="button"
                            disabled={deletingId === me.id}
                            onClick={async () => {
                              setActionError(null);
                              setDeletingId(me.id);
                              try {
                                await deleteMegaEvent(me.id);
                                setConfirmDeleteId(null);
                              } catch (err) {
                                setActionError(err?.message || 'Failed to delete Mega Event.');
                                setConfirmDeleteId(null);
                              } finally {
                                setDeletingId(null);
                              }
                            }}
                            className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer disabled:cursor-not-allowed"
                          >
                            {deletingId === me.id ? 'Deleting...' : 'Yes'}
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === me.id}
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-lg bg-white text-slate-600 text-[11px] font-semibold border border-slate-200 cursor-pointer disabled:opacity-60"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(me.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {linked.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-2">
                    {linked.map((ev, index) => (
                      <span
                        key={ev.id}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700"
                      >
                        <span className="w-4 h-4 rounded-full bg-[#021838] text-white text-[10px] font-bold flex items-center justify-center">
                          {index + 1}
                        </span>
                        {ev.title}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {megaEvents.length === 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <p className="text-sm font-semibold text-slate-700">No Mega Events yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Create a Mega Event to group multi-day NSS drives together.
              </p>
            </div>
          )}
        </div>
      </div>
    </AdminGuard>
  );
}
