'use client';

import React, { useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import {
  AlertCircle,
  Calendar,
  Check,
  FolderOpen,
  ImagePlus,
  Link2,
  Lock,
  Plus,
  Save,
  Star,
  Tag,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { PERMISSIONS } from '@/lib/auth/constants';
import {
  canManageWing,
  getSessionFromDate,
  hasPermission,
} from '@/lib/auth/permissions';
import { eventSchema } from '@/lib/validators/event.schema';
import {
  detectMediaSource,
  extractGoogleDriveFileId,
  formatFileSize,
  normalizeMediaUrl,
  slugifySegment,
  uploadEventMedia,
} from '@/lib/storage/event-media';
import { resolveImageUrl } from '@/utils/imageUrl';
import mediaManifest from '@/data/media_manifest.json';
import { WingBadge } from './StatusBadge';
import { cn } from '@/components/utils';

const SUGGESTED_TAGS = [
  'Health',
  'Environment',
  'Education',
  'Cleanliness Drive',
  'Blood Donation',
  'Rural Outreach',
  'Workshop',
  'Awareness',
];

function toDatetimeLocalValue(isoOrDate) {
  if (!isoOrDate) return '';
  const date = new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function resolveRepoFolderImages(folderPath) {
  if (!folderPath || typeof folderPath !== 'string') return [];
  const cleanRel = folderPath
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .trim();
  if (!cleanRel) return [];

  const normKey = cleanRel.toLowerCase();
  let entries = mediaManifest[normKey];

  if (!entries) {
    const altKey = normKey.includes('environmental')
      ? normKey.replace('environmental', 'enviornmental')
      : normKey.includes('enviornmental')
        ? normKey.replace('enviornmental', 'environmental')
        : null;
    if (altKey) {
      entries = mediaManifest[altKey];
    }
  }

  if (!Array.isArray(entries)) return [];

  return entries
    .filter((item) => item?.mime === 'image' && item?.fileName)
    .map((item) => ({
      fileName: item.fileName,
      url: `/${cleanRel}/${item.fileName}`,
    }));
}

function getSourceBadge(sourceType, url) {
  const resolved = sourceType || detectMediaSource(url);
  if (resolved === 'drive') {
    return { label: 'Google Drive', cls: 'bg-sky-50 text-sky-700 border-sky-200' };
  }
  if (resolved === 'upload') {
    return { label: 'WebP Upload', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
  if (resolved === 'repo') {
    return { label: 'Repo Path', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
  return { label: 'External URL', cls: 'bg-slate-100 text-slate-700 border-slate-200' };
}

export default function EventForm({
  mode = 'create',
  initialData = null,
  wings = [],
  collaborators = [],
  repoMediaFolders = [],
  access,
  supabaseClient = null,
  onSubmit,
  onCancel,
}) {
  const canManageMedia = hasPermission(access, PERMISSIONS.MEDIA_MANAGE);

  const defaultAllowedWings = useMemo(() => {
    if (initialData?.wing_ids?.length) return initialData.wing_ids;
    if (!access?.allWings && access?.allowedWingIds?.length === 1) {
      return [access.allowedWingIds[0]];
    }
    return [];
  }, [initialData, access]);

  const [title, setTitle] = useState(initialData?.title || '');
  const [venue, setVenue] = useState(initialData?.venue || 'IIT Patna Campus');
  const [details, setDetails] = useState(initialData?.details || '');
  const [isTbd, setIsTbd] = useState(!initialData?.event_date && mode === 'edit');
  const [eventDate, setEventDate] = useState(
    toDatetimeLocalValue(initialData?.event_date)
  );
  const [selectedWings, setSelectedWings] = useState(defaultAllowedWings);
  const [tags, setTags] = useState(initialData?.tags || []);
  const [tagInput, setTagInput] = useState('');
  const [resources, setResources] = useState(initialData?.resources || []);
  const [resourceInput, setResourceInput] = useState('');
  const [selectedCollaborators, setSelectedCollaborators] = useState(
    initialData?.collaborators || []
  );
  const [mediaItems, setMediaItems] = useState(
    (initialData?.media || []).map((m, idx) => ({
      id: m.id || `media-${idx}`,
      media_url: m.media_url,
      caption: m.caption || '',
      is_thumbnail: Boolean(m.is_thumbnail),
      sourceType: m.sourceType || detectMediaSource(m.media_url),
      storage_path: m.storage_path || null,
      meta: m.meta || null,
    }))
  );

  // Media adder state
  const [mediaTab, setMediaTab] = useState('upload');
  const [driveInput, setDriveInput] = useState('');
  const [driveCaption, setDriveCaption] = useState('');
  const [repoInput, setRepoInput] = useState('');
  const [repoSearch, setRepoSearch] = useState('');
  const [repoCaption, setRepoCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [mediaError, setMediaError] = useState(null);

  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef(null);

  const primaryWing = useMemo(() => {
    const firstId = selectedWings[0];
    return wings.find((w) => w.id === firstId) || wings[0] || null;
  }, [selectedWings, wings]);

  const filteredRepoFolders = useMemo(() => {
    const q = repoSearch.trim().toLowerCase();
    if (!q) return repoMediaFolders.slice(0, 30);
    return repoMediaFolders
      .filter((f) => f.path.toLowerCase().includes(q))
      .slice(0, 30);
  }, [repoMediaFolders, repoSearch]);

  const normalizedDrivePreview = useMemo(() => {
    if (!driveInput.trim()) return null;
    const id = extractGoogleDriveFileId(driveInput);
    if (!id) return null;
    return normalizeMediaUrl(driveInput);
  }, [driveInput]);

  const toggleWing = (wingId) => {
    if (!canManageWing(access, wingId)) return;
    setSelectedWings((prev) =>
      prev.includes(wingId) ? prev.filter((id) => id !== wingId) : [...prev, wingId]
    );
  };

  const addTag = (rawTag) => {
    const clean = rawTag.trim();
    if (!clean) return;
    if (!tags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setTags((prev) => [...prev, clean]);
    }
    setTagInput('');
  };

  const removeTag = (tagToRemove) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const addResource = () => {
    const clean = resourceInput.trim();
    if (!clean) return;
    if (
      !clean.startsWith('https://') &&
      !clean.startsWith('http://') &&
      !clean.startsWith('/')
    ) {
      setMediaError('Resource link must start with https://, http://, or /');
      return;
    }
    setMediaError(null);
    if (!resources.includes(clean)) {
      setResources((prev) => [...prev, clean]);
    }
    setResourceInput('');
  };

  const toggleCollaborator = (collabId) => {
    setSelectedCollaborators((prev) =>
      prev.includes(collabId)
        ? prev.filter((id) => id !== collabId)
        : [...prev, collabId]
    );
  };

  const handleFileUpload = async (files) => {
    if (!canManageMedia || !files?.length) return;
    setMediaError(null);
    setUploading(true);

    try {
      const session = getSessionFromDate(isTbd ? null : eventDate);
      const wingSlug = primaryWing?.slug || 'general';
      const eventSlugOrId = slugifySegment(
        title || initialData?.id || 'draft-event',
        'event'
      );

      const uploadedItems = [];
      for (const file of Array.from(files)) {
        const result = await uploadEventMedia({
          file,
          session,
          wingSlug,
          eventSlugOrId,
          supabaseClient,
        });
        uploadedItems.push({
          id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          media_url: result.media_url,
          caption: '',
          is_thumbnail: mediaItems.length === 0 && uploadedItems.length === 0,
          sourceType: 'upload',
          storage_path: result.storage_path,
          meta: {
            originalSize: result.originalSize,
            compressedSize: result.compressedSize,
            width: result.width,
            height: result.height,
          },
        });
      }
      setMediaItems((prev) => [...prev, ...uploadedItems]);
    } catch (err) {
      setMediaError(err?.message || 'Failed to compress and upload image.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleAddDriveLink = () => {
    if (!canManageMedia) return;
    setMediaError(null);
    const id = extractGoogleDriveFileId(driveInput);
    if (!id) {
      setMediaError(
        'Enter a valid Google Drive file link (e.g. https://drive.google.com/file/d/<ID>/view).'
      );
      return;
    }
    const normalized = normalizeMediaUrl(driveInput);
    setMediaItems((prev) => [
      ...prev,
      {
        id: `media-${Date.now()}`,
        media_url: normalized,
        caption: driveCaption.trim(),
        is_thumbnail: prev.length === 0,
        sourceType: 'drive',
      },
    ]);
    setDriveInput('');
    setDriveCaption('');
  };

  const handleAddRepoPath = () => {
    if (!canManageMedia) return;
    setMediaError(null);
    const trimmed = repoInput.trim();
    if (!trimmed) {
      setMediaError('Enter or select a repository media path.');
      return;
    }
    setMediaItems((prev) => [
      ...prev,
      {
        id: `media-${Date.now()}`,
        media_url: trimmed.startsWith('/') ? trimmed.slice(1) : trimmed,
        caption: repoCaption.trim(),
        is_thumbnail: prev.length === 0,
        sourceType: 'repo',
      },
    ]);
    setRepoInput('');
    setRepoCaption('');
  };

  const setAsThumbnail = (targetId) => {
    setMediaItems((prev) =>
      prev.map((m) => ({ ...m, is_thumbnail: m.id === targetId }))
    );
  };

  const expandRepoFolder = (targetItem, selectedImageUrl = null) => {
    const folderImages = resolveRepoFolderImages(targetItem.media_url);
    if (folderImages.length === 0) return;

    const shouldBecomeCover = Boolean(selectedImageUrl || targetItem.is_thumbnail);

    setMediaItems((prev) => {
      const next = [];
      for (const m of prev) {
        if (m.id !== targetItem.id) {
          next.push(
            selectedImageUrl ? { ...m, is_thumbnail: false } : m
          );
          continue;
        }
        folderImages.forEach((img, idx) => {
          const isThumb = selectedImageUrl
            ? img.url === selectedImageUrl
            : shouldBecomeCover && idx === 0;
          next.push({
            id: `media-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            media_url: img.url,
            caption: targetItem.caption || '',
            is_thumbnail: isThumb,
            sourceType: 'repo',
          });
        });
      }
      return next;
    });
  };

  const updateMediaCaption = (targetId, caption) => {
    setMediaItems((prev) =>
      prev.map((m) => (m.id === targetId ? { ...m, caption } : m))
    );
  };

  const removeMediaItem = (targetId) => {
    setMediaItems((prev) => {
      const remaining = prev.filter((m) => m.id !== targetId);
      if (remaining.length > 0 && !remaining.some((m) => m.is_thumbnail)) {
        remaining[0] = { ...remaining[0], is_thumbnail: true };
      }
      return remaining;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setSubmitError(null);

    const payload = {
      title,
      venue,
      details,
      event_date: isTbd || !eventDate ? null : new Date(eventDate).toISOString(),
      wing_ids: selectedWings,
      tags,
      resources,
      collaborators: selectedCollaborators,
      media: mediaItems.map((m) => ({
        id: m.id,
        media_url: m.media_url,
        caption: m.caption || '',
        is_thumbnail: Boolean(m.is_thumbnail),
        sourceType: m.sourceType,
      })),
    };

    const parsed = eventSchema.safeParse(payload);
    if (!parsed.success) {
      const errs = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path?.[0] || 'form';
        if (!errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      setSubmitError('Please fix the highlighted validation errors before saving.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(parsed.data);
    } catch (err) {
      setSubmitError(err?.message || 'Unable to save event. Please try again.');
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
            <p className="font-semibold">Unable to save event</p>
            <p className="text-rose-600 mt-0.5">{submitError}</p>
          </div>
        </div>
      )}

      {/* Section 1: Core Details */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <h3 className="text-base font-bold text-slate-900">Event Information</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Core details shown on the public Events and Gallery pages.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="md:col-span-2">
            <label htmlFor="event-title" className="block text-sm font-semibold text-slate-700 mb-1.5">
              Event Title <span className="text-rose-500">*</span>
            </label>
            <input
              id="event-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Swachhata Hi Seva Cleanliness Drive"
              className={cn(
                'w-full px-4 py-2.5 rounded-xl border bg-slate-50/60 focus:bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-all',
                fieldErrors.title ? 'border-rose-400' : 'border-slate-200'
              )}
            />
            {fieldErrors.title && (
              <p className="text-xs text-rose-600 mt-1">{fieldErrors.title}</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="event-date" className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-slate-400" />
                Event Date & Time
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isTbd}
                  onChange={(e) => setIsTbd(e.target.checked)}
                  className="rounded border-slate-300 text-amber-500 focus:ring-amber-500"
                />
                Date TBD
              </label>
            </div>
            <input
              id="event-date"
              type="datetime-local"
              value={isTbd ? '' : eventDate}
              disabled={isTbd}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>

          <div>
            <label htmlFor="event-venue" className="block text-sm font-semibold text-slate-700 mb-1.5">
              Venue / Location
            </label>
            <input
              id="event-venue"
              type="text"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="e.g., Gymkhana, IIT Patna"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="event-details" className="block text-sm font-semibold text-slate-700 mb-1.5">
              Description & Impact Details <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="event-details"
              rows={5}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Describe the objective, activities carried out, volunteer turnout, and community impact..."
              className={cn(
                'w-full px-4 py-3 rounded-xl border bg-slate-50/60 focus:bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-all',
                fieldErrors.details ? 'border-rose-400' : 'border-slate-200'
              )}
            />
            {fieldErrors.details && (
              <p className="text-xs text-rose-600 mt-1">{fieldErrors.details}</p>
            )}
          </div>
        </div>
      </div>

      {/* Section 2: Wing Scoping */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Organizing Wing(s) <span className="text-rose-500">*</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {access?.allWings
                ? 'You have access to publish events for any NSS wing.'
                : 'Your role is scoped to your assigned wing(s). Unassigned wings are locked.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {wings.map((wing) => {
            const allowed = canManageWing(access, wing.id);
            const selected = selectedWings.includes(wing.id);
            return (
              <button
                key={wing.id}
                type="button"
                disabled={!allowed}
                onClick={() => toggleWing(wing.id)}
                className={cn(
                  'flex items-start justify-between gap-3 p-3.5 rounded-xl border text-left transition-all',
                  selected
                    ? 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-500/20'
                    : allowed
                    ? 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 cursor-pointer'
                    : 'border-slate-100 bg-slate-50 opacity-55 cursor-not-allowed'
                )}
              >
                <div className="min-w-0">
                  <WingBadge name={wing.name} />
                  <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">
                    {wing.description}
                  </p>
                </div>
                <div
                  className={cn(
                    'w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5',
                    !allowed
                      ? 'border-slate-200 bg-slate-100 text-slate-400'
                      : selected
                      ? 'border-amber-500 bg-amber-500 text-white'
                      : 'border-slate-300 bg-white'
                  )}
                >
                  {!allowed ? (
                    <Lock className="w-3 h-3" />
                  ) : selected ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
        {fieldErrors.wing_ids && (
          <p className="text-xs text-rose-600">{fieldErrors.wing_ids}</p>
        )}
      </div>

      {/* Section 3: Hybrid Media Manager */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Event Media & Gallery
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Combine compressed WebP uploads, public Google Drive links, or existing repository folders.
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
            {mediaItems.length} {mediaItems.length === 1 ? 'item' : 'items'} attached
          </span>
        </div>

        {!canManageMedia ? (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-sm flex items-center gap-3">
            <Lock className="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              Your account does not have the <code className="font-mono text-xs bg-slate-200 px-1.5 py-0.5 rounded">media:manage</code> permission. Existing media is shown read-only.
            </span>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Source Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
              {[
                { id: 'upload', label: 'Direct Upload (WebP)', icon: UploadCloud },
                { id: 'drive', label: 'Google Drive Link', icon: Link2 },
                { id: 'repo', label: 'Existing Repo Media', icon: FolderOpen },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = mediaTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setMediaTab(tab.id);
                      setMediaError(null);
                    }}
                    className={cn(
                      'inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer',
                      active
                        ? 'bg-[#021838] text-white border-[#021838] shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {mediaError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{mediaError}</span>
              </div>
            )}

            {/* Tab 1: Direct Upload */}
            {mediaTab === 'upload' && (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFileUpload(e.dataTransfer.files);
                }}
                className="border-2 border-dashed border-slate-300 hover:border-amber-400 rounded-2xl p-6 text-center bg-slate-50/60 transition-colors"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => handleFileUpload(e.target.files)}
                  className="hidden"
                  id="event-media-upload"
                />
                <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto mb-3">
                  <ImagePlus className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-slate-800">
                  {uploading
                    ? 'Compressing to WebP (~150 KB)...'
                    : 'Drag & drop photos here, or browse'}
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  Images are automatically resized and compressed client-side to WebP (max 150 KB) under{' '}
                  <code className="font-mono text-[11px] bg-white px-1.5 py-0.5 rounded border border-slate-200">
                    events/{getSessionFromDate(isTbd ? null : eventDate)}/{primaryWing?.slug || 'wing'}/{slugifySegment(title || 'event')}/
                  </code>
                </p>
                <label
                  htmlFor="event-media-upload"
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-xs shadow-xs cursor-pointer transition-colors"
                >
                  <UploadCloud className="w-4 h-4" />
                  Select Image Files
                </label>
              </div>
            )}

            {/* Tab 2: Google Drive Link */}
            {mediaTab === 'drive' && (
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Google Drive Share URL
                    </label>
                    <input
                      type="url"
                      value={driveInput}
                      onChange={(e) => setDriveInput(e.target.value)}
                      placeholder="https://drive.google.com/file/d/<FILE_ID>/view?usp=drive_link"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Caption (optional)
                    </label>
                    <input
                      type="text"
                      value={driveCaption}
                      onChange={(e) => setDriveCaption(e.target.value)}
                      placeholder="e.g., Volunteers distributing saplings"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                    />
                  </div>
                </div>

                {normalizedDrivePreview && (
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-white border border-sky-200">
                    <div className="relative w-16 h-12 rounded-lg border border-slate-200 bg-slate-100 shrink-0 overflow-hidden">
                      <Image
                        src={normalizedDrivePreview}
                        alt="Google Drive preview"
                        fill
                        unoptimized
                        className="object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-sky-800">
                        Auto-normalized to direct renderable URL
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 truncate">
                        {normalizedDrivePreview}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 pt-1">
                  <p className="text-[11px] text-slate-500">
                    Ensure Drive sharing is set to <strong>Anyone with the link</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={handleAddDriveLink}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#021838] hover:bg-[#00256d] text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Attach Drive Image
                  </button>
                </div>
              </div>
            )}

            {/* Tab 3: Existing Repo Media */}
            {mediaTab === 'repo' && (
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Repo Folder or File Path (under <code className="font-mono">public/</code>)
                    </label>
                    <input
                      type="text"
                      value={repoInput}
                      onChange={(e) => setRepoInput(e.target.value)}
                      placeholder="events/2025-2026/environmental/cleanliness drive..."
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Caption (optional)
                    </label>
                    <input
                      type="text"
                      value={repoCaption}
                      onChange={(e) => setRepoCaption(e.target.value)}
                      placeholder="e.g., Campus gallery folder"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                    />
                  </div>
                </div>

                {repoMediaFolders.length > 0 && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={repoSearch}
                      onChange={(e) => setRepoSearch(e.target.value)}
                      placeholder="Filter existing manifest folders..."
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                    <div className="max-h-36 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                      {filteredRepoFolders.map((folder) => (
                        <button
                          key={folder.path}
                          type="button"
                          onClick={() => setRepoInput(folder.path)}
                          className={cn(
                            'text-left px-2.5 py-1.5 rounded-lg border text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer',
                            repoInput === folder.path
                              ? 'bg-amber-50 border-amber-400 text-amber-900 font-medium'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          )}
                        >
                          <span className="truncate">{folder.path}</span>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {folder.count} files
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleAddRepoPath}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#021838] hover:bg-[#00256d] text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Attach Repo Path
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Attached Media Grid */}
        {mediaItems.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
            {mediaItems.map((item) => {
              const badge = getSourceBadge(item.sourceType, item.media_url);
              const isRepoFolder =
                item.sourceType === 'repo' &&
                !item.media_url.match(/\.(jpg|jpeg|png|webp|gif|svg)$/i);
              const folderImages = isRepoFolder
                ? resolveRepoFolderImages(item.media_url)
                : [];
              const previewSrc = isRepoFolder
                ? folderImages[0]?.url || '/placeholder.svg'
                : resolveImageUrl(item.media_url);

              return (
                <div
                  key={item.id}
                  className={cn(
                    'rounded-2xl border overflow-hidden bg-white flex flex-col transition-all',
                    item.is_thumbnail
                      ? 'border-amber-400 ring-2 ring-amber-400/25'
                      : 'border-slate-200'
                  )}
                >
                  <div className="relative h-36 bg-slate-100 overflow-hidden">
                    <Image
                      src={previewSrc}
                      alt={item.caption || 'Event media'}
                      fill
                      unoptimized
                      className="object-cover"
                    />
                    <div className="absolute top-2 left-2 flex items-center gap-1.5">
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-full text-[10px] font-semibold border backdrop-blur-xs',
                          badge.cls
                        )}
                      >
                        {isRepoFolder
                          ? `Repo Folder · ${folderImages.length}`
                          : badge.label}
                      </span>
                    </div>
                    {item.is_thumbnail && (
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-slate-950 flex items-center gap-1 shadow-xs">
                        <Star className="w-3 h-3 fill-current" />
                        Thumbnail
                      </span>
                    )}
                  </div>

                  <div className="p-3 space-y-2.5 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-[11px] font-mono text-slate-500 truncate" title={item.media_url}>
                        {item.storage_path || item.media_url}
                      </p>
                      {item.meta?.compressedSize && (
                        <p className="text-[11px] text-emerald-700 font-medium mt-0.5">
                          Compressed: {formatFileSize(item.meta.originalSize)} →{' '}
                          {formatFileSize(item.meta.compressedSize)}
                        </p>
                      )}

                      {isRepoFolder && folderImages.length > 0 && (
                        <div className="mt-2.5 space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-medium text-slate-600">
                              Click an image to set as cover:
                            </span>
                            {canManageMedia && (
                              <button
                                type="button"
                                onClick={() => expandRepoFolder(item)}
                                className="text-[#00256d] hover:underline font-semibold cursor-pointer"
                              >
                                Expand all
                              </button>
                            )}
                          </div>
                          <div className="flex gap-1.5 overflow-x-auto pb-1">
                            {folderImages.map((img) => (
                              <button
                                key={img.url}
                                type="button"
                                disabled={!canManageMedia}
                                onClick={() => expandRepoFolder(item, img.url)}
                                title={`Set ${img.fileName} as cover thumbnail`}
                                className="relative w-12 h-12 rounded-lg overflow-hidden border border-slate-200 hover:border-amber-500 hover:ring-2 hover:ring-amber-400/30 shrink-0 transition-all cursor-pointer disabled:cursor-default group"
                              >
                                <Image
                                  src={img.url}
                                  alt={img.fileName}
                                  fill
                                  unoptimized
                                  className="object-cover"
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <input
                        type="text"
                        value={item.caption}
                        disabled={!canManageMedia}
                        onChange={(e) => updateMediaCaption(item.id, e.target.value)}
                        placeholder="Add caption..."
                        className="mt-2 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 focus:outline-none focus:border-amber-500 disabled:bg-slate-50"
                      />
                    </div>

                    {canManageMedia && (
                      <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => setAsThumbnail(item.id)}
                          className={cn(
                            'text-xs font-semibold flex items-center gap-1 px-2 py-1 rounded-lg transition-colors cursor-pointer',
                            item.is_thumbnail
                              ? 'text-amber-700 bg-amber-50'
                              : 'text-slate-600 hover:bg-slate-100'
                          )}
                        >
                          <Star
                            className={cn(
                              'w-3.5 h-3.5',
                              item.is_thumbnail && 'fill-amber-500 text-amber-500'
                            )}
                          />
                          {item.is_thumbnail ? 'Cover' : 'Set Cover'}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeMediaItem(item.id)}
                          className="text-xs font-semibold text-rose-600 hover:bg-rose-50 px-2 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-400 italic">
            No media items attached yet. A default placeholder image will be used if left empty.
          </p>
        )}
      </div>

      {/* Section 4: Tags, Resources & Collaborators */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <h3 className="text-base font-bold text-slate-900">
            Tags, Resources & Collaborators
          </h3>
        </div>

        {/* Tags */}
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Event Tags
          </label>
          <div className="flex flex-wrap gap-2 mb-2">
            {tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-800 text-xs font-medium border border-slate-200"
              >
                <Tag className="w-3 h-3 text-amber-600" />
                {tag}
                <button
                  type="button"
                  onClick={() => removeTag(tag)}
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  aria-label={`Remove ${tag}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addTag(tagInput);
                }
              }}
              placeholder="Add tag and press Enter..."
              className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-amber-500"
            />
            <button
              type="button"
              onClick={() => addTag(tagInput)}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Add Tag
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {SUGGESTED_TAGS.filter((t) => !tags.includes(t)).map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => addTag(suggestion)}
                className="text-[11px] px-2.5 py-1 rounded-full bg-slate-50 hover:bg-amber-50 border border-slate-200 hover:border-amber-300 text-slate-600 cursor-pointer transition-colors"
              >
                + {suggestion}
              </button>
            ))}
          </div>
        </div>

        {/* Resources */}
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Resource / Document Links
          </label>
          <div className="flex gap-2 mb-2">
            <input
              type="url"
              value={resourceInput}
              onChange={(e) => setResourceInput(e.target.value)}
              placeholder="https://example.com/report.pdf"
              className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-amber-500"
            />
            <button
              type="button"
              onClick={addResource}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Add Link
            </button>
          </div>
          {resources.length > 0 && (
            <ul className="space-y-1.5">
              {resources.map((res) => (
                <li
                  key={res}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                >
                  <span className="truncate font-mono text-slate-600">{res}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setResources((prev) => prev.filter((item) => item !== res))
                    }
                    className="text-rose-600 hover:text-rose-700 shrink-0 cursor-pointer"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Collaborators */}
        {collaborators.length > 0 && (
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Collaborating Partners
            </label>
            <div className="flex flex-wrap gap-2">
              {collaborators.map((collab) => {
                const selected = selectedCollaborators.includes(collab.id);
                return (
                  <button
                    key={collab.id}
                    type="button"
                    onClick={() => toggleCollaborator(collab.id)}
                    className={cn(
                      'inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-all cursor-pointer',
                      selected
                        ? 'bg-amber-50 border-amber-400 text-amber-950'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    )}
                  >
                    <span
                      className={cn(
                        'w-4 h-4 rounded flex items-center justify-center border',
                        selected
                          ? 'bg-amber-500 border-amber-500 text-white'
                          : 'border-slate-300'
                      )}
                    >
                      {selected && <Check className="w-3 h-3" />}
                    </span>
                    {collab.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Form Actions */}
      <div className="flex items-center justify-end gap-3 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer transition-colors"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm shadow-sm cursor-pointer disabled:opacity-60 transition-colors"
        >
          <Save className="w-4 h-4" />
          {submitting
            ? 'Saving...'
            : mode === 'edit'
            ? 'Save Event Changes'
            : 'Publish Event'}
        </button>
      </div>
    </form>
  );
}
