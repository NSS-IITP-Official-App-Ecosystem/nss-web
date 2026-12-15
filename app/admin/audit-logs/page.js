'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  History,
  RefreshCw,
} from 'lucide-react';
import { PERMISSIONS } from '@/lib/auth/constants';
import { listAuditLogsAction } from '@/app/admin/users/actions';
import AdminGuard from '../AdminGuard';
import { useAdmin } from '../AdminContext';
import { cn } from '@/components/utils';

const TABLE_OPTIONS = [
  { value: '', label: 'All Tables' },
  { value: 'events', label: 'Events' },
  { value: 'mega_events', label: 'Mega Events' },
  { value: 'profiles', label: 'Profiles' },
  { value: 'user_permissions', label: 'User Permissions' },
];

const ACTION_BADGE_CLASSES = {
  INSERT: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  UPDATE: 'bg-amber-50 text-amber-700 border-amber-200',
  DELETE: 'bg-rose-50 text-rose-700 border-rose-200',
};

function formatTimestamp(ts) {
  if (!ts) return 'Unknown time';
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return ts;
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AdminAuditLogsPage() {
  const { users } = useAdmin();
  const [logs, setLogs] = useState([]);
  const [tableFilter, setTableFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedId, setExpandedId] = useState(null);

  const userMap = useMemo(() => {
    const map = new Map();
    for (const u of users) map.set(u.id, u);
    return map;
  }, [users]);

  const fetchLogs = useCallback(async (selectedTable) => {
    setLoading(true);
    setError(null);
    try {
      const res = await listAuditLogsAction({
        limit: 50,
        tableName: selectedTable || undefined,
      });
      if (!res?.ok) {
        setError(res?.error || 'Failed to load audit logs.');
        setLogs([]);
      } else {
        setLogs(Array.isArray(res.data) ? res.data : []);
      }
    } catch (err) {
      setError(err?.message || 'Failed to load audit logs.');
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        fetchLogs(tableFilter);
      }
    });
    return () => {
      active = false;
    };
  }, [tableFilter, fetchLogs]);

  return (
    <AdminGuard requiredPermissions={[PERMISSIONS.AUDIT_VIEW]}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Audit Logs</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Recent database mutations recorded by PostgreSQL audit triggers.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <select
              value={tableFilter}
              onChange={(e) => setTableFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-amber-500"
            >
              {TABLE_OPTIONS.map((opt) => (
                <option key={opt.value || 'all'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={loading}
              onClick={() => fetchLogs(tableFilter)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          {loading && logs.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-500">
              Loading audit trail...
            </div>
          ) : logs.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <History className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">No audit entries found</p>
              <p className="text-xs text-slate-500">
                Try switching the table filter or performing an admin action.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {logs.map((entry) => {
                const actor = entry.actor_id ? userMap.get(entry.actor_id) : null;
                const isExpanded = expandedId === entry.id;
                const actionCls =
                  ACTION_BADGE_CLASSES[entry.action] ||
                  'bg-slate-100 text-slate-700 border-slate-200';

                return (
                  <div key={entry.id} className="p-4 sm:px-6 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={cn(
                            'px-2.5 py-0.5 rounded-full text-[11px] font-bold border',
                            actionCls
                          )}
                        >
                          {entry.action}
                        </span>
                        <span className="font-mono font-semibold text-slate-900">
                          {entry.table_name}
                        </span>
                        {entry.record_id && (
                          <span className="font-mono text-[11px] text-slate-400">
                            #{entry.record_id.slice(0, 8)}
                          </span>
                        )}
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-600">
                          {actor
                            ? `${actor.fullName} (${actor.email})`
                            : entry.actor_id
                              ? entry.actor_id
                              : 'System / SQL Editor'}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-xs text-slate-500">
                          {formatTimestamp(entry.changed_at)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedId((prev) => (prev === entry.id ? null : entry.id))
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          {isExpanded ? (
                            <>
                              Hide Diff <ChevronUp className="w-3.5 h-3.5" />
                            </>
                          ) : (
                            <>
                              View Data <ChevronDown className="w-3.5 h-3.5" />
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
                        {entry.old_data && (
                          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                              Old Data
                            </p>
                            <pre className="text-[11px] font-mono text-slate-700 overflow-x-auto max-h-56">
                              {JSON.stringify(entry.old_data, null, 2)}
                            </pre>
                          </div>
                        )}
                        {entry.new_data && (
                          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                              New Data
                            </p>
                            <pre className="text-[11px] font-mono text-slate-700 overflow-x-auto max-h-56">
                              {JSON.stringify(entry.new_data, null, 2)}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AdminGuard>
  );
}
