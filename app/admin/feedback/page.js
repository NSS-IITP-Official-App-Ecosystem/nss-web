'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lightbulb,
  Loader2,
  MessageSquareHeart,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { PERMISSIONS } from '@/lib/auth/constants';
import {
  deleteSuggestionAction,
  deleteThanksAction,
  listFeedbackAction,
  setThanksApprovalAction,
} from '@/app/admin/submissions/actions';
import AdminGuard from '../AdminGuard';
import { cn } from '@/components/utils';

function formatDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function AdminFeedbackPage() {
  const [thanks, setThanks] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [activeTab, setActiveTab] = useState('thanks'); // 'thanks' | 'suggestions'
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listFeedbackAction();
      if (!res?.ok) {
        setError(res?.error || 'Failed to load submissions.');
      } else {
        setThanks(Array.isArray(res.data?.thanks) ? res.data.thanks : []);
        setSuggestions(
          Array.isArray(res.data?.suggestions) ? res.data.suggestions : []
        );
      }
    } catch (err) {
      setError(err?.message || 'Failed to load submissions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const filteredThanks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return thanks;
    return thanks.filter(
      (t) =>
        t.sender_name?.toLowerCase().includes(q) ||
        t.recipient_name?.toLowerCase().includes(q) ||
        t.sender_relationship?.toLowerCase().includes(q) ||
        t.message?.toLowerCase().includes(q)
    );
  }, [thanks, search]);

  const filteredSuggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suggestions;
    return suggestions.filter(
      (s) =>
        s.sender_name?.toLowerCase().includes(q) ||
        s.sender_email?.toLowerCase().includes(q) ||
        s.category?.toLowerCase().includes(q) ||
        s.message?.toLowerCase().includes(q)
    );
  }, [suggestions, search]);

  const handleToggleThanksApproval = async (item) => {
    setError(null);
    setSuccess(null);
    setBusyId(item.id);
    try {
      const res = await setThanksApprovalAction({
        id: item.id,
        is_approved: !item.is_approved,
      });
      if (!res?.ok) {
        setError(res?.error || 'Failed to update approval status.');
        return;
      }
      setThanks((prev) => prev.map((t) => (t.id === item.id ? res.data : t)));
      setSuccess(
        res.data.is_approved
          ? 'Thanks note approved and published.'
          : 'Thanks note hidden from public wall.'
      );
    } catch (err) {
      setError(err?.message || 'Failed to update approval status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteThanks = async (id) => {
    setError(null);
    setSuccess(null);
    setBusyId(id);
    try {
      const res = await deleteThanksAction(id);
      if (!res?.ok) {
        setError(res?.error || 'Failed to delete thanks entry.');
        return;
      }
      setThanks((prev) => prev.filter((t) => t.id !== id));
      setConfirmDeleteId(null);
      setSuccess('Thanks entry deleted.');
    } catch (err) {
      setError(err?.message || 'Failed to delete thanks entry.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSuggestion = async (id) => {
    setError(null);
    setSuccess(null);
    setBusyId(id);
    try {
      const res = await deleteSuggestionAction(id);
      if (!res?.ok) {
        setError(res?.error || 'Failed to delete suggestion.');
        return;
      }
      setSuggestions((prev) => prev.filter((s) => s.id !== id));
      setConfirmDeleteId(null);
      setSuccess('Suggestion deleted.');
    } catch (err) {
      setError(err?.message || 'Failed to delete suggestion.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminGuard requiredPermissions={[PERMISSIONS.FEEDBACK_MANAGE]}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Thanks &amp; Suggestions
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Moderate Think-Thank appreciation notes and review community suggestions.
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={loadData}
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
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('thanks');
                setConfirmDeleteId(null);
              }}
              className={cn(
                'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer',
                activeTab === 'thanks'
                  ? 'bg-[#021838] text-white border-[#021838]'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              )}
            >
              <MessageSquareHeart className="w-3.5 h-3.5" />
              <span>Thanks Notes</span>
              <span
                className={cn(
                  'px-1.5 py-0.5 rounded-full text-[10px] font-bold',
                  activeTab === 'thanks'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-200 text-slate-700'
                )}
              >
                {thanks.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('suggestions');
                setConfirmDeleteId(null);
              }}
              className={cn(
                'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer',
                activeTab === 'suggestions'
                  ? 'bg-[#021838] text-white border-[#021838]'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              )}
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>Suggestions</span>
              <span
                className={cn(
                  'px-1.5 py-0.5 rounded-full text-[10px] font-bold',
                  activeTab === 'suggestions'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-200 text-slate-700'
                )}
              >
                {suggestions.length}
              </span>
            </button>
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search sender, recipient, message..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {loading && thanks.length === 0 && suggestions.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-xs text-slate-500">
            Loading submissions...
          </div>
        ) : activeTab === 'thanks' ? (
          filteredThanks.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
              <MessageSquareHeart className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">No thanks notes found</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredThanks.map((item) => {
                const isBusy = busyId === item.id;
                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          From {item.sender_name} → {item.recipient_name}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
                          {item.sender_relationship}
                        </span>
                        <span
                          className={cn(
                            'px-2.5 py-0.5 rounded-full text-[11px] font-semibold border',
                            item.is_approved
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          )}
                        >
                          {item.is_approved ? 'Published' : 'Pending Approval'}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 whitespace-pre-line">
                        {item.message}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Submitted {formatDate(item.created_at)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleThanksApproval(item)}
                        className={cn(
                          'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer disabled:opacity-60 transition-colors',
                          item.is_approved
                            ? 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                            : 'border-emerald-600 bg-emerald-600 hover:bg-emerald-700 text-white'
                        )}
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : item.is_approved ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                        {item.is_approved ? 'Hide' : 'Approve'}
                      </button>

                      {confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5">
                          <span className="text-[11px] font-semibold text-rose-700">Delete?</span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteThanks(item.id)}
                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                          >
                            Yes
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
          )
        ) : filteredSuggestions.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
            <Lightbulb className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">No suggestions found</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSuggestions.map((item) => {
              const isBusy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {item.sender_name || 'Anonymous'}
                      </span>
                      {item.sender_email && (
                        <span className="text-xs font-mono text-slate-500">
                          ({item.sender_email})
                        </span>
                      )}
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                        {item.category}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 whitespace-pre-line">
                      {item.message}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Submitted {formatDate(item.created_at)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {confirmDeleteId === item.id ? (
                      <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5">
                        <span className="text-[11px] font-semibold text-rose-700">Delete?</span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteSuggestion(item.id)}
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
