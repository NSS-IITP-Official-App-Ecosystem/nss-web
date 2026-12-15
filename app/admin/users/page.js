'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Search,
  Settings2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { ADMIN_STATUSES, PERMISSIONS } from '@/lib/auth/constants';
import { RoleBadge, StatusBadge, WingBadge } from '@/components/admin/StatusBadge';
import UserAccessModal from '@/components/admin/UserAccessModal';
import AdminGuard from '../AdminGuard';
import { useAdmin } from '../AdminContext';
import { cn } from '@/components/utils';

export default function AdminUsersPage() {
  const {
    users,
    wings,
    currentUser,
    updateUserAccess,
    quickSetUserStatus,
  } = useAdmin();

  const [statusTab, setStatusTab] = useState(ADMIN_STATUSES.APPROVED);
  const [search, setSearch] = useState('');
  const [editingUser, setEditingUser] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  const handleQuickStatus = async (userId, nextStatus) => {
    setActionError(null);
    setActionSuccess(null);
    setPendingAction({ userId, status: nextStatus });
    try {
      const updated = await quickSetUserStatus(userId, nextStatus);
      setActionSuccess(
        `${updated?.fullName || 'User'} has been ${
          nextStatus === ADMIN_STATUSES.APPROVED ? 'approved' : 'rejected'
        }.`
      );
    } catch (err) {
      setActionError(err?.message || 'Failed to update user status.');
    } finally {
      setPendingAction(null);
    }
  };

  const wingMap = useMemo(() => {
    const map = new Map();
    for (const w of wings) map.set(w.id, w);
    return map;
  }, [wings]);

  const counts = useMemo(() => {
    return {
      all: users.length,
      pending: users.filter((u) => u.adminStatus === ADMIN_STATUSES.PENDING).length,
      approved: users.filter((u) => u.adminStatus === ADMIN_STATUSES.APPROVED).length,
      rejected: users.filter((u) => u.adminStatus === ADMIN_STATUSES.REJECTED).length,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (statusTab !== 'all' && u.adminStatus !== statusTab) return false;
      if (!q) return true;
      return (
        u.fullName?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.rollNumber?.toLowerCase().includes(q)
      );
    });
  }, [users, statusTab, search]);

  return (
    <AdminGuard
      requiredPermissions={[PERMISSIONS.USERS_APPROVE, PERMISSIONS.ROLES_MANAGE]}
    >
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-slate-900">
                User Approvals & Role Access
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#00256d]/10 text-[#00256d] text-[11px] font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                Super Admin
              </span>
            </div>
            <p className="text-sm text-slate-500 mt-0.5">
              Approve @iitp.ac.in accounts, assign role presets, toggle granular permissions, and restrict wing access.
            </p>
          </div>
        </div>

        {/* Status Tabs & Search */}
        {counts.pending > 0 && statusTab !== ADMIN_STATUSES.PENDING && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>
              <strong>{counts.pending}</strong> pending {counts.pending === 1 ? 'account is' : 'accounts are'} waiting for your approval.
            </span>
            <button
              type="button"
              onClick={() => setStatusTab(ADMIN_STATUSES.PENDING)}
              className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-[11px] cursor-pointer transition-colors"
            >
              Review Pending
            </button>
          </div>
        )}
        {actionError && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}
        {actionSuccess && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
        )}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: 'All Accounts', count: counts.all },
              { id: ADMIN_STATUSES.PENDING, label: 'Pending', count: counts.pending },
              { id: ADMIN_STATUSES.APPROVED, label: 'Approved', count: counts.approved },
              { id: ADMIN_STATUSES.REJECTED, label: 'Rejected', count: counts.rejected },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusTab(tab.id)}
                className={cn(
                  'inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer',
                  statusTab === tab.id
                    ? 'bg-[#021838] text-white border-[#021838]'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    'px-1.5 py-0.5 rounded-full text-[10px] font-bold',
                    statusTab === tab.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-200 text-slate-700'
                  )}
                >
                  {tab.count}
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
              placeholder="Search name, email, roll no..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* Users List */}
        <div className="space-y-3">
          {filteredUsers.map((user) => {
            const isSelf = user.id === currentUser?.id;
            const userWings = user.allWings
              ? []
              : (user.allowedWingIds || [])
                  .map((id) => wingMap.get(id))
                  .filter(Boolean);

            return (
              <div
                key={user.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-[#021838] text-amber-400 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    {(user.fullName || 'U')
                      .split(' ')
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase())
                      .join('')}
                  </div>

                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-bold text-slate-900">
                        {user.fullName}
                      </h2>
                      {isSelf && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                          You
                        </span>
                      )}
                      <StatusBadge status={user.adminStatus} />
                      <RoleBadge role={user.role} short />
                    </div>

                    <p className="text-xs text-slate-500">
                      <span className="font-mono">{user.email}</span>
                      {user.rollNumber ? ` • ${user.rollNumber}` : ''}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {user.allWings ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          All Wings Access
                        </span>
                      ) : userWings.length > 0 ? (
                        userWings.map((w) => (
                          <WingBadge key={w.id} name={w.name} className="text-[11px]" />
                        ))
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">
                          No wings assigned
                        </span>
                      )}
                      <span className="text-[11px] text-slate-400 ml-1">
                        • {user.permissions?.length || 0} permissions
                      </span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {user.adminStatus !== ADMIN_STATUSES.APPROVED && (() => {
                    const isApproving =
                      pendingAction?.userId === user.id &&
                      pendingAction?.status === ADMIN_STATUSES.APPROVED;
                    const isBusy = pendingAction?.userId === user.id;
                    return (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleQuickStatus(user.id, ADMIN_STATUSES.APPROVED)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer transition-colors"
                      >
                        {isApproving ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        {isApproving ? 'Approving...' : 'Approve'}
                      </button>
                    );
                  })()}

                  {user.adminStatus === ADMIN_STATUSES.PENDING && (() => {
                    const isRejecting =
                      pendingAction?.userId === user.id &&
                      pendingAction?.status === ADMIN_STATUSES.REJECTED;
                    const isBusy = pendingAction?.userId === user.id;
                    return (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleQuickStatus(user.id, ADMIN_STATUSES.REJECTED)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-60 disabled:cursor-not-allowed text-rose-700 text-xs font-semibold cursor-pointer transition-colors"
                      >
                        {isRejecting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        {isRejecting ? 'Rejecting...' : 'Reject'}
                      </button>
                    );
                  })()}

                  <button
                    type="button"
                    disabled={pendingAction?.userId === user.id}
                    onClick={() => setEditingUser(user)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed text-slate-700 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    Configure Access
                  </button>
                </div>
              </div>
            );
          })}

          {filteredUsers.length === 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <p className="text-sm font-semibold text-slate-700">No users found</p>
              <p className="text-xs text-slate-500 mt-1">
                Try switching status filters or clearing the search box.
              </p>
            </div>
          )}
        </div>
      </div>

      <UserAccessModal
        user={editingUser}
        wings={wings}
        isSelf={editingUser?.id === currentUser?.id}
        isOpen={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        onSave={updateUserAccess}
      />
    </AdminGuard>
  );
}
