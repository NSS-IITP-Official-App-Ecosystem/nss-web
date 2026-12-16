'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Droplets,
  Hospital,
  Loader2,
  Phone,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { PERMISSIONS } from '@/lib/auth/constants';
import { BLOOD_REQUEST_STATUSES } from '@/lib/validators/submissions.schema';
import {
  deleteBloodRequestAction,
  listBloodRequestsAction,
  updateBloodRequestStatusAction,
} from '@/app/admin/submissions/actions';
import AdminGuard from '../AdminGuard';
import { cn } from '@/components/utils';

const STATUS_STYLES = {
  open: 'bg-rose-50 text-rose-700 border-rose-200',
  fulfilled: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
};

function formatDate(ts) {
  if (!ts) return 'N/A';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function AdminBloodRequestsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusTab, setStatusTab] = useState('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listBloodRequestsAction();
      if (!res?.ok) {
        setError(res?.error || 'Failed to load blood requests.');
        setItems([]);
      } else {
        setItems(Array.isArray(res.data) ? res.data : []);
      }
    } catch (err) {
      setError(err?.message || 'Failed to load blood requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadItems();
    });
    return () => {
      active = false;
    };
  }, [loadItems]);

  const counts = useMemo(() => {
    const map = { all: items.length };
    for (const s of BLOOD_REQUEST_STATUSES) {
      map[s] = items.filter((i) => i.status === s).length;
    }
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusTab !== 'all' && item.status !== statusTab) return false;
      if (!q) return true;
      return (
        item.patient_name?.toLowerCase().includes(q) ||
        item.blood_group?.toLowerCase().includes(q) ||
        item.hospital?.toLowerCase().includes(q) ||
        item.contact_number?.toLowerCase().includes(q)
      );
    });
  }, [items, statusTab, search]);

  const handleStatusChange = async (id, status) => {
    setError(null);
    setSuccess(null);
    setBusyId(id);
    try {
      const res = await updateBloodRequestStatusAction({ id, status });
      if (!res?.ok) {
        setError(res?.error || 'Failed to update blood request.');
        return;
      }
      setItems((prev) => prev.map((it) => (it.id === id ? res.data : it)));
      setSuccess(`Blood request marked as ${status}.`);
    } catch (err) {
      setError(err?.message || 'Failed to update blood request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id) => {
    setError(null);
    setSuccess(null);
    setBusyId(id);
    try {
      const res = await deleteBloodRequestAction(id);
      if (!res?.ok) {
        setError(res?.error || 'Failed to delete blood request.');
        return;
      }
      setItems((prev) => prev.filter((it) => it.id !== id));
      setConfirmDeleteId(null);
      setSuccess('Blood request deleted.');
    } catch (err) {
      setError(err?.message || 'Failed to delete blood request.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminGuard requiredPermissions={[PERMISSIONS.BLOOD_MANAGE]}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Blood Requests</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Monitor emergency blood requests and update fulfillment status.
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={loadItems}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-60 self-start sm:self-auto"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-1.5">
            {['all', ...BLOOD_REQUEST_STATUSES].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusTab(tab)}
                className={cn(
                  'inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border capitalize transition-all cursor-pointer',
                  statusTab === tab
                    ? 'bg-[#021838] text-white border-[#021838]'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                )}
              >
                <span>{tab === 'all' ? 'All' : tab}</span>
                <span
                  className={cn(
                    'px-1.5 py-0.5 rounded-full text-[10px] font-bold',
                    statusTab === tab
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-200 text-slate-700'
                  )}
                >
                  {counts[tab] ?? 0}
                </span>
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient, blood group, hospital..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {loading && items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-xs text-slate-500">
            Loading blood requests...
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
            <Droplets className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">No blood requests found</p>
            <p className="text-xs text-slate-500">
              Try switching status filters or clearing your search.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((item) => {
              const isBusy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-4 min-w-0 flex-1">
                    <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 font-extrabold text-base flex items-center justify-center shrink-0">
                      {item.blood_group}
                    </div>
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900">
                          {item.patient_name}
                        </h2>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                          {item.units_required} {item.units_required === 1 ? 'unit' : 'units'}
                        </span>
                        <span
                          className={cn(
                            'px-2.5 py-0.5 rounded-full text-[11px] font-semibold border capitalize',
                            STATUS_STYLES[item.status] || STATUS_STYLES.open
                          )}
                        >
                          {item.status}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1.5">
                          <Hospital className="w-3.5 h-3.5 text-slate-400" />
                          {item.hospital}
                        </span>
                        <a
                          href={`tel:${item.contact_number}`}
                          className="inline-flex items-center gap-1 text-[#00256d] hover:underline font-medium"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          {item.contact_number}
                        </a>
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarClock className="w-3.5 h-3.5 text-amber-600" />
                          Needed by {formatDate(item.needed_by)}
                        </span>
                      </div>

                      {item.reason && (
                        <p className="text-xs text-slate-600 pt-0.5">{item.reason}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={item.status}
                      disabled={isBusy}
                      onChange={(e) => handleStatusChange(item.id, e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 capitalize focus:outline-none focus:border-amber-500 disabled:opacity-60"
                    >
                      {BLOOD_REQUEST_STATUSES.map((s) => (
                        <option key={s} value={s} className="capitalize">
                          {s}
                        </option>
                      ))}
                    </select>

                    {confirmDeleteId === item.id ? (
                      <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5">
                        <span className="text-[11px] font-semibold text-rose-700">Delete?</span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(item.id)}
                          className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                        >
                          {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Yes'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded-lg bg-white text-slate-600 text-[11px] font-semibold border border-slate-200 cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer disabled:opacity-60"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AdminGuard>
  );
}
