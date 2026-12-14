'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CalendarRange,
  Check,
  Layers,
  Plus,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { megaEventSchema } from '@/lib/validators/mega-event.schema';
import { WingBadge } from './StatusBadge';
import { cn } from '@/components/utils';

function toDateInputValue(isoOrDate) {
  if (!isoOrDate) return '';
  const date = new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().split('T')[0];
}

export default function MegaEventForm({
  mode = 'create',
  initialData = null,
  availableEvents = [],
  wings = [],
  onSubmit,
  onCancel,
}) {
  const [title, setTitle] = useState(initialData?.title || '');
  const [description, setDescription] = useState(initialData?.description || '');
  const [startDate, setStartDate] = useState(
    toDateInputValue(initialData?.start_date)
  );
  const [endDate, setEndDate] = useState(toDateInputValue(initialData?.end_date));
  const [selectedEventIds, setSelectedEventIds] = useState(
    initialData?.events || []
  );
  const [search, setSearch] = useState('');

  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const wingMap = useMemo(() => {
    const map = new Map();
    for (const w of wings) map.set(w.id, w);
    return map;
  }, [wings]);

  const eventMap = useMemo(() => {
    const map = new Map();
    for (const ev of availableEvents) map.set(ev.id, ev);
    return map;
  }, [availableEvents]);

  const filteredAvailableEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return availableEvents.filter((ev) => {
      if (!q) return true;
      return (
        ev.title?.toLowerCase().includes(q) ||
        ev.venue?.toLowerCase().includes(q)
      );
    });
  }, [availableEvents, search]);

  const selectedEvents = useMemo(
    () => selectedEventIds.map((id) => eventMap.get(id)).filter(Boolean),
    [selectedEventIds, eventMap]
  );

  const toggleEvent = (eventId) => {
    setSelectedEventIds((prev) =>
      prev.includes(eventId)
        ? prev.filter((id) => id !== eventId)
        : [...prev, eventId]
    );
  };

  const moveEvent = (index, direction) => {
    setSelectedEventIds((prev) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, item);
      return copy;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setSubmitError(null);

    const payload = {
      title,
      description,
      start_date: startDate ? new Date(`${startDate}T00:00:00`).toISOString() : '',
      end_date: endDate ? new Date(`${endDate}T23:59:59`).toISOString() : null,
      events: selectedEventIds,
    };

    const parsed = megaEventSchema.safeParse(payload);
    if (!parsed.success) {
      const errs = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path?.[0] || 'form';
        if (!errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      setSubmitError('Please review the highlighted fields before saving.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(parsed.data);
    } catch (err) {
      setSubmitError(err?.message || 'Failed to save Mega Event.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {submitError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-3 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-500" />
          <div>
            <p className="font-semibold">Unable to save Mega Event</p>
            <p className="text-rose-600 mt-0.5">{submitError}</p>
          </div>
        </div>
      )}

      {/* Mega Event Metadata */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Mega Event Overview
            </h3>
            <p className="text-xs text-slate-500">
              Group multi-day flagship drives (e.g. Swachhata Hi Seva, Annual Blood Camp) into a curated collection.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="md:col-span-2">
            <label htmlFor="mega-title" className="block text-sm font-semibold text-slate-700 mb-1.5">
              Mega Event Title <span className="text-rose-500">*</span>
            </label>
            <input
              id="mega-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Swachhata Hi Seva Campaign 2026"
              className={cn(
                'w-full px-4 py-2.5 rounded-xl border bg-slate-50/60 focus:bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500',
                fieldErrors.title ? 'border-rose-400' : 'border-slate-200'
              )}
            />
            {fieldErrors.title && (
              <p className="text-xs text-rose-600 mt-1">{fieldErrors.title}</p>
            )}
          </div>

          <div>
            <label htmlFor="mega-start" className="block text-sm font-semibold text-slate-700 mb-1.5">
              Start Date <span className="text-rose-500">*</span>
            </label>
            <input
              id="mega-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className={cn(
                'w-full px-4 py-2.5 rounded-xl border bg-slate-50/60 focus:bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500',
                fieldErrors.start_date ? 'border-rose-400' : 'border-slate-200'
              )}
            />
            {fieldErrors.start_date && (
              <p className="text-xs text-rose-600 mt-1">{fieldErrors.start_date}</p>
            )}
          </div>

          <div>
            <label htmlFor="mega-end" className="block text-sm font-semibold text-slate-700 mb-1.5">
              End Date (optional)
            </label>
            <input
              id="mega-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className={cn(
                'w-full px-4 py-2.5 rounded-xl border bg-slate-50/60 focus:bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500',
                fieldErrors.end_date ? 'border-rose-400' : 'border-slate-200'
              )}
            />
            {fieldErrors.end_date && (
              <p className="text-xs text-rose-600 mt-1">{fieldErrors.end_date}</p>
            )}
          </div>

          <div className="md:col-span-2">
            <label htmlFor="mega-desc" className="block text-sm font-semibold text-slate-700 mb-1.5">
              Campaign Description
            </label>
            <textarea
              id="mega-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summarize the overarching theme and goals across all sub-events..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
            />
          </div>
        </div>
      </div>

      {/* Event Collection Picker */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Available Events */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Available Events</h3>
              <p className="text-xs text-slate-500">Click events to include in this collection</p>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              {filteredAvailableEvents.length} total
            </span>
          </div>

          <div className="relative my-3">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events by title or venue..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {filteredAvailableEvents.map((ev) => {
              const included = selectedEventIds.includes(ev.id);
              const firstWing = ev.wing_ids?.[0] ? wingMap.get(ev.wing_ids[0]) : null;
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => toggleEvent(ev.id)}
                  className={cn(
                    'w-full text-left p-3 rounded-xl border transition-all flex items-start justify-between gap-3 cursor-pointer',
                    included
                      ? 'bg-amber-50/70 border-amber-400'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  )}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {ev.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <span className="text-[11px] text-slate-500">
                        {ev.event_date ? toDateInputValue(ev.event_date) : 'TBD'}
                      </span>
                      {firstWing && <WingBadge name={firstWing.name} className="text-[10px]" />}
                    </div>
                  </div>
                  <span
                    className={cn(
                      'w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border mt-0.5',
                      included
                        ? 'bg-amber-500 border-amber-500 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-500'
                    )}
                  >
                    {included ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  </span>
                </button>
              );
            })}
            {filteredAvailableEvents.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-8">
                No matching events found.
              </p>
            )}
          </div>
        </div>

        {/* Ordered Selected Events */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Included Events ({selectedEvents.length}) <span className="text-rose-500">*</span>
              </h3>
              <p className="text-xs text-slate-500">
                Reorder how sub-events appear in the Mega Event showcase
              </p>
            </div>
            <CalendarRange className="w-4 h-4 text-amber-600" />
          </div>

          {fieldErrors.events && (
            <p className="text-xs text-rose-600 mt-2">{fieldErrors.events}</p>
          )}

          <div className="space-y-2 mt-3 flex-1 max-h-[428px] overflow-y-auto pr-1">
            {selectedEvents.map((ev, idx) => (
              <div
                key={ev.id}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-6 h-6 rounded-full bg-[#021838] text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {ev.title}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {ev.event_date ? toDateInputValue(ev.event_date) : 'Date TBD'} •{' '}
                      {ev.venue || 'IIT Patna'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveEvent(idx, -1)}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                    aria-label="Move up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === selectedEvents.length - 1}
                    onClick={() => moveEvent(idx, 1)}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                    aria-label="Move down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleEvent(ev.id)}
                    className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                    aria-label="Remove event"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}

            {selectedEvents.length === 0 && (
              <div className="border-2 border-dashed border-slate-200 rounded-xl p-8 text-center text-xs text-slate-400">
                Select at least one event from the left panel to build this Mega Event.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-3 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm shadow-sm cursor-pointer disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          {submitting
            ? 'Saving...'
            : mode === 'edit'
            ? 'Save Mega Event'
            : 'Create Mega Event'}
        </button>
      </div>
    </form>
  );
}
