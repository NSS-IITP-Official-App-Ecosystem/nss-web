'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Globe,
  RotateCcw,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  ADMIN_STATUSES,
  ASSIGNABLE_ROLES,
  PERMISSION_DEFINITIONS,
  ROLE_PRESETS,
  ROLES,
} from '@/lib/auth/constants';
import { userAccessSchema } from '@/lib/validators/admin-user.schema';
import { StatusBadge, WingBadge } from './StatusBadge';
import { cn } from '@/components/utils';

function UserAccessModalContent({ user, wings = [], isSelf = false, onClose, onSave }) {
  const initialRole = ASSIGNABLE_ROLES.includes(user.role)
    ? user.role
    : ROLES.VOLUNTEER;

  const [adminStatus, setAdminStatus] = useState(
    user.adminStatus || ADMIN_STATUSES.PENDING
  );
  const [role, setRole] = useState(initialRole);
  const [permissions, setPermissions] = useState(
    Array.isArray(user.permissions) && user.permissions.length > 0
      ? user.permissions
      : ROLE_PRESETS[initialRole]?.permissions || []
  );
  const [allWings, setAllWings] = useState(
    typeof user.allWings === 'boolean'
      ? user.allWings
      : Boolean(ROLE_PRESETS[initialRole]?.allWings)
  );
  const [allowedWingIds, setAllowedWingIds] = useState(
    Array.isArray(user.allowedWingIds) ? user.allowedWingIds : []
  );
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, saving]);

  const groupedPermissions = useMemo(() => {
    return PERMISSION_DEFINITIONS.reduce((acc, def) => {
      if (!acc[def.category]) acc[def.category] = [];
      acc[def.category].push(def);
      return acc;
    }, {});
  }, []);

  const applyRolePreset = (nextRole) => {
    setRole(nextRole);
    const preset = ROLE_PRESETS[nextRole];
    if (preset) {
      setPermissions([...preset.permissions]);
      setAllWings(preset.allWings);
      if (preset.allWings) {
        setAllowedWingIds([]);
      }
    }
  };

  const togglePermission = (key) => {
    setPermissions((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
    );
  };

  const toggleWing = (wingId) => {
    setAllowedWingIds((prev) =>
      prev.includes(wingId) ? prev.filter((id) => id !== wingId) : [...prev, wingId]
    );
  };

  const isCustomizedFromPreset = (() => {
    const preset = ROLE_PRESETS[role];
    if (!preset) return false;
    const samePerms =
      preset.permissions.length === permissions.length &&
      preset.permissions.every((p) => permissions.includes(p));
    return !samePerms || preset.allWings !== allWings;
  })();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const payload = {
      user_id: user.id,
      role,
      admin_status: adminStatus,
      permissions:
        role === ROLES.SUPER_ADMIN
          ? [...ROLE_PRESETS[ROLES.SUPER_ADMIN].permissions]
          : permissions,
      all_wings: role === ROLES.SUPER_ADMIN ? true : allWings,
      allowed_wing_ids: allWings || role === ROLES.SUPER_ADMIN ? [] : allowedWingIds,
    };

    const parsed = userAccessSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Invalid access configuration.');
      return;
    }

    setSaving(true);
    try {
      await onSave(parsed.data);
      onClose();
    } catch (err) {
      setError(err?.message || 'Failed to update user access.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50/70">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[#021838] text-amber-400 font-bold text-sm flex items-center justify-center shrink-0">
              {(user.fullName || 'U')
                .split(' ')
                .slice(0, 2)
                .map((s) => s[0]?.toUpperCase())
                .join('')}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-slate-900 truncate">
                  {user.fullName}
                </h3>
                <StatusBadge status={adminStatus} />
              </div>
              <p className="text-xs text-slate-500 truncate">
                {user.email}
                {user.rollNumber ? ` • ${user.rollNumber}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Approval Status + Role Preset */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Account Approval Status
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  {
                    id: ADMIN_STATUSES.APPROVED,
                    label: 'Approve',
                    cls: 'border-emerald-500 bg-emerald-50 text-emerald-800',
                  },
                  {
                    id: ADMIN_STATUSES.PENDING,
                    label: 'Pending',
                    cls: 'border-amber-500 bg-amber-50 text-amber-800',
                  },
                  {
                    id: ADMIN_STATUSES.REJECTED,
                    label: 'Reject',
                    cls: 'border-rose-500 bg-rose-50 text-rose-800',
                  },
                ].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    disabled={isSelf && st.id !== ADMIN_STATUSES.APPROVED}
                    onClick={() => setAdminStatus(st.id)}
                    className={cn(
                      'py-2 px-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
                      adminStatus === st.id
                        ? `${st.cls} ring-2 ring-offset-1 ring-current/20`
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    )}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="user-role-select"
                  className="text-xs font-bold uppercase tracking-wider text-slate-500"
                >
                  Role Preset
                </label>
                {isCustomizedFromPreset && (
                  <button
                    type="button"
                    onClick={() => applyRolePreset(role)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:text-amber-800 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset to preset
                  </button>
                )}
              </div>
              <select
                id="user-role-select"
                value={role}
                disabled={isSelf}
                onChange={(e) => applyRolePreset(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
              >
                {ASSIGNABLE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_PRESETS[r]?.label || r}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1.5">
                {ROLE_PRESETS[role]?.description}
              </p>
            </div>
          </div>

          {/* Granular Permissions */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#00256d]" />
                <h4 className="text-sm font-bold text-slate-900">
                  Granular Permissions
                </h4>
              </div>
              {isCustomizedFromPreset && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                  Customized
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {Object.entries(groupedPermissions).map(([category, defs]) => (
                <div
                  key={category}
                  className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/50 space-y-2.5"
                >
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {category}
                  </p>
                  {defs.map((def) => {
                    const checked =
                      role === ROLES.SUPER_ADMIN || permissions.includes(def.key);
                    const disabled = role === ROLES.SUPER_ADMIN;
                    return (
                      <label
                        key={def.key}
                        className={cn(
                          'flex items-start gap-2.5 text-xs',
                          disabled ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={disabled}
                          onChange={() => togglePermission(def.key)}
                          className="mt-0.5 rounded border-slate-300 text-amber-500 focus:ring-amber-500"
                        />
                        <span>
                          <span className="font-semibold text-slate-800 block">
                            {def.label}
                          </span>
                          <span className="text-[11px] text-slate-500 leading-tight block">
                            {def.description}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Wing Scope */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Wing Access Scope</h4>
                <p className="text-xs text-slate-500">
                  Restrict which NSS wings this admin can create or update events for.
                </p>
              </div>
              <button
                type="button"
                disabled={role === ROLES.SUPER_ADMIN}
                onClick={() => setAllWings((prev) => !prev)}
                className={cn(
                  'inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer disabled:opacity-60',
                  allWings || role === ROLES.SUPER_ADMIN
                    ? 'bg-[#021838] text-white border-[#021838]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                )}
              >
                <Globe className="w-3.5 h-3.5 text-amber-400" />
                {allWings || role === ROLES.SUPER_ADMIN
                  ? 'All Wings Enabled'
                  : 'Enable All Wings'}
              </button>
            </div>

            {!(allWings || role === ROLES.SUPER_ADMIN) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {wings.map((wing) => {
                  const selected = allowedWingIds.includes(wing.id);
                  return (
                    <button
                      key={wing.id}
                      type="button"
                      onClick={() => toggleWing(wing.id)}
                      className={cn(
                        'flex items-center justify-between gap-2 p-3 rounded-xl border text-left transition-all cursor-pointer',
                        selected
                          ? 'border-amber-500 bg-amber-50/70'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      )}
                    >
                      <WingBadge name={wing.name} />
                      <span
                        className={cn(
                          'w-5 h-5 rounded-md border flex items-center justify-center',
                          selected
                            ? 'bg-amber-500 border-amber-500 text-white'
                            : 'border-slate-300 bg-white'
                        )}
                      >
                        {selected && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Access Settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function UserAccessModal({
  user,
  wings = [],
  isSelf = false,
  isOpen,
  onClose,
  onSave,
}) {
  if (!isOpen || !user) return null;

  return (
    <UserAccessModalContent
      key={user.id}
      user={user}
      wings={wings}
      isSelf={isSelf}
      onClose={onClose}
      onSave={onSave}
    />
  );
}
