'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  AlertCircle,
  Calendar,
  Edit3,
  Image as ImageIcon,
  Lock,
  MapPin,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { PERMISSIONS } from '@/lib/auth/constants';
import { canManageAnyWing, hasPermission } from '@/lib/auth/permissions';
import { detectMediaSource } from '@/lib/storage/event-media';
import { resolveImageUrl } from '@/utils/imageUrl';
import mediaManifest from '@/data/media_manifest.json';
import PermissionGate from '@/components/admin/PermissionGate';
import { WingBadge } from '@/components/admin/StatusBadge';
import AdminGuard from '../AdminGuard';
import { useAdmin } from '../AdminContext';

function resolveEventCoverPreview(mediaList = []) {
  if (!Array.isArray(mediaList) || mediaList.length === 0) return null;
  const target = mediaList.find((m) => m.is_thumbnail) || mediaList[0];
  if (!target?.media_url) return null;

  const isFile = /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(target.media_url);
  if (isFile || target.media_url.startsWith('http')) {
    return resolveImageUrl(target.media_url);
  }

  const cleanRel = target.media_url
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .trim();
  const normKey = cleanRel.toLowerCase();
  const entries =
    mediaManifest[normKey] ||
    (normKey.includes('environmental')
      ? mediaManifest[normKey.replace('environmental', 'enviornmental')]
      : normKey.includes('enviornmental')
        ? mediaManifest[normKey.replace('enviornmental', 'environmental')]
        : null);

  if (Array.isArray(entries)) {
    const firstImg = entries.find((item) => item?.mime === 'image' && item?.fileName);
    if (firstImg) return `/${cleanRel}/${firstImg.fileName}`;
  }
  return null;
}

function formatEventDate(dateStr) {
  if (!dateStr) return 'Date TBD';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function AdminEventsPage() {
  const { currentUser, wings, events, deleteEvent } = useAdmin();

  const [search, setSearch] = useState('');
  const [wingFilter, setWingFilter] = useState('all');
  const [timeFilter, setTimeFilter] = useState('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [actionError, setActionError] = useState(null);

  const wingMap = useMemo(() => {
    const map = new Map();
    for (const w of wings) map.set(w.id, w);
    return map;
  }, [wings]);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();

    return events.filter((ev) => {
      if (wingFilter !== 'all' && !(ev.wing_ids || []).includes(wingFilter)) {
        return false;
      }

      if (timeFilter === 'upcoming') {
        if (!ev.event_date || new Date(ev.event_date) <= now) return false;
      } else if (timeFilter === 'past') {
        if (!ev.event_date || new Date(ev.event_date) > now) return false;
      } else if (timeFilter === 'tbd') {
        if (ev.event_date) return false;
      }

      if (!q) return true;
      return (
        ev.title?.toLowerCase().includes(q) ||
        ev.venue?.toLowerCase().includes(q) ||
        ev.details?.toLowerCase().includes(q) ||
        (ev.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [events, search, wingFilter, timeFilter]);

  return (
    <AdminGuard requiredPermissions={[PERMISSIONS.EVENTS_VIEW]}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Events Management</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Create, edit, and attach hybrid media to NSS wing events.
            </p>
          </div>
          <PermissionGate access={currentUser} permission={PERMISSIONS.EVENTS_CREATE}>
            <Link
              href="/admin/events/new"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              Create Event
            </Link>
          </PermissionGate>
        </div>

        {/* Filters */}
        {actionError && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events by title, venue, tag..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm focus:outline-none focus:border-amber-500"
            />
          </div>

          <select
            value={wingFilter}
            onChange={(e) => setWingFilter(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-700 focus:outline-none focus:border-amber-500"
          >
            <option value="all">All Wings</option>
            {wings.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>

          <select
            value={timeFilter}
            onChange={(e) => setTimeFilter(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-700 focus:outline-none focus:border-amber-500"
          >
            <option value="all">All Dates</option>
            <option value="upcoming">Upcoming</option>
            <option value="past">Past</option>
            <option value="tbd">Date TBD</option>
          </select>
        </div>

        {/* Events List */}
        <div className="space-y-3">
          {filteredEvents.map((ev) => {
            const inWingScope = canManageAnyWing(currentUser, ev.wing_ids);
            const canEdit =
              hasPermission(currentUser, PERMISSIONS.EVENTS_UPDATE) && inWingScope;
            const canDelete =
              hasPermission(currentUser, PERMISSIONS.EVENTS_DELETE) && inWingScope;

            const mediaCount = ev.media?.length || 0;
            const mediaKinds = Array.from(
              new Set(
                (ev.media || []).map((m) => m.sourceType || detectMediaSource(m.media_url))
              )
            );
            const coverPreview = resolveEventCoverPreview(ev.media);

            return (
              <div
                key={ev.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div className="flex items-start gap-4 min-w-0 flex-1">
                  <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                    {coverPreview ? (
                      <Image
                        src={coverPreview}
                        alt={ev.title}
                        fill
                        unoptimized
                        className="object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-slate-300" />
                    )}
                  </div>
                  <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      {ev.title}
                    </h2>
                    {(ev.wing_ids || []).map((wid) => {
                      const w = wingMap.get(wid);
                      return w ? <WingBadge key={wid} name={w.name} /> : null;
                    })}
                    {!inWingScope && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                        <Lock className="w-3 h-3" />
                        Outside your wing
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 line-clamp-2 max-w-3xl">
                    {ev.details}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 pt-1">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-amber-600" />
                      {formatEventDate(ev.event_date)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      {ev.venue || 'IIT Patna Campus'}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-slate-400" />
                      {mediaCount} media {mediaCount === 1 ? 'item' : 'items'}
                      {mediaKinds.length > 0 && ` (${mediaKinds.join(', ')})`}
                    </span>
                  </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0">
                  {canEdit && (
                    <Link
                      href={`/admin/events/${ev.id}/edit`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </Link>
                  )}

                  {canDelete && (
                    confirmDeleteId === ev.id ? (
                      <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5">
                        <span className="text-[11px] font-semibold text-rose-700">
                          Delete?
                        </span>
                        <button
                          type="button"
                          disabled={deletingId === ev.id}
                          onClick={async () => {
                            setActionError(null);
                            setDeletingId(ev.id);
                            try {
                              await deleteEvent(ev.id);
                              setConfirmDeleteId(null);
                            } catch (err) {
                              setActionError(err?.message || 'Failed to delete event.');
                              setConfirmDeleteId(null);
                            } finally {
                              setDeletingId(null);
                            }
                          }}
                          className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer disabled:cursor-not-allowed"
                        >
                          {deletingId === ev.id ? 'Deleting...' : 'Yes'}
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === ev.id}
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded-lg bg-white text-slate-600 text-[11px] font-semibold border border-slate-200 cursor-pointer disabled:opacity-60"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(ev.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}

          {filteredEvents.length === 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <p className="text-sm font-semibold text-slate-700">No events match your filters</p>
              <p className="text-xs text-slate-500 mt-1">
                Try clearing the search query or switching wing filters.
              </p>
            </div>
          )}
        </div>
      </div>
    </AdminGuard>
  );
}
