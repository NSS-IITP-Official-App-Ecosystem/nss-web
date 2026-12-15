'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { isApprovedAdmin, hasAnyPermission } from '@/lib/auth/permissions';
import AdminShell from '@/components/admin/AdminShell';
import { useAdmin } from './AdminContext';

export default function AdminGuard({
  requiredPermissions = [],
  children,
}) {
  const router = useRouter();
  const {
    hydrated,
    currentUser,
    wings,
    pendingUsersCount,
    demoPersonas,
    switchPersona,
    signOut,
  } = useAdmin();

  useEffect(() => {
    if (!hydrated) return;
    if (!currentUser) {
      router.replace('/admin/login');
      return;
    }
    if (!isApprovedAdmin(currentUser)) {
      router.replace('/admin/pending');
    }
  }, [hydrated, currentUser, router]);

  if (!hydrated || !currentUser || !isApprovedAdmin(currentUser)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <div className="w-8 h-8 border-3 border-amber-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium">Verifying admin session...</p>
        </div>
      </div>
    );
  }

  const handleSignOut = async () => {
    await signOut();
    router.push('/admin/login');
  };

  const hasAccess =
    requiredPermissions.length === 0 ||
    hasAnyPermission(currentUser, requiredPermissions);

  return (
    <AdminShell
      access={currentUser}
      wings={wings}
      pendingUsersCount={pendingUsersCount}
      onSignOut={handleSignOut}
      demoPersonas={demoPersonas}
      activePersonaId={currentUser.id}
      onSwitchPersona={switchPersona}
    >
      {hasAccess ? (
        children
      ) : (
        <div className="max-w-lg mx-auto mt-12 bg-white rounded-2xl border border-slate-200 shadow-xs p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">Access Restricted</h2>
          <p className="text-sm text-slate-600 mt-2">
            Your current role does not include permission to view this section. Contact a Super Admin if you need access.
          </p>
          <Link
            href="/admin"
            className="mt-6 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#021838] text-white text-xs font-semibold hover:bg-[#00256d] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Dashboard
          </Link>
        </div>
      )}
    </AdminShell>
  );
}
