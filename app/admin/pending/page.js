'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Clock, LogOut, RefreshCw, ShieldX, Sparkles } from 'lucide-react';
import { ADMIN_STATUSES } from '@/lib/auth/constants';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { useAdmin } from '../AdminContext';

export default function AdminPendingPage() {
  const router = useRouter();
  const {
    hydrated,
    currentUser,
    signOut,
    refreshWorkspace,
    demoPersonas,
    switchPersona,
  } = useAdmin();
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!hydrated) return;
    if (!currentUser) {
      router.replace('/admin/login');
      return;
    }
    if (currentUser.adminStatus === ADMIN_STATUSES.APPROVED) {
      router.replace('/admin');
    }
  }, [hydrated, currentUser, router]);

  if (!hydrated || !currentUser) {
    const handleCheckStatus = async () => {
    setChecking(true);
    try {
      await refreshWorkspace?.();
      router.refresh();
    } finally {
      setChecking(false);
    }
  };

  return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="w-8 h-8 border-3 border-amber-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const isRejected = currentUser.adminStatus === ADMIN_STATUSES.REJECTED;

  const handleSignOut = async () => {
    await signOut();
    router.push('/admin/login');
  };

  const handleCheckStatus = async () => {
    setChecking(true);
    try {
      await refreshWorkspace?.();
      router.refresh();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center space-y-6">
        <div className="flex items-center justify-center gap-2.5">
          <Image
            src="/nss iitp logo.png"
            width={36}
            height={36}
            alt="NSS IIT Patna"
            className="object-contain"
          />
          <span className="text-sm font-extrabold text-[#00256d] tracking-tight">
            NSS IIT Patna Admin
          </span>
        </div>

        <div
          className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center ${
            isRejected ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-600'
          }`}
        >
          {isRejected ? <ShieldX className="w-8 h-8" /> : <Clock className="w-8 h-8" />}
        </div>

        <div className="space-y-2">
          <div className="flex justify-center">
            <StatusBadge status={currentUser.adminStatus} />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 pt-1">
            {isRejected ? 'Admin Access Declined' : 'Awaiting Super Admin Approval'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {isRejected
              ? 'Your request for NSS Admin Portal access was declined. Please reach out to the NSS Professor in Charge or General Secretary if you believe this is a mistake.'
              : 'Your @iitp.ac.in account is verified, and your admin request is in the approval queue. Once a Super Admin assigns your role and wing access, you can enter the dashboard.'}
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-left space-y-1.5 text-xs">
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Account Name</span>
            <span className="font-semibold text-slate-900">{currentUser.fullName}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Institutional Email</span>
            <span className="font-mono text-slate-800">{currentUser.email}</span>
          </div>
          {currentUser.rollNumber && (
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Roll Number</span>
              <span className="font-semibold text-slate-900">{currentUser.rollNumber}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            disabled={checking}
            onClick={handleCheckStatus}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Checking...' : 'Check Status'}
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#021838] hover:bg-[#00256d] text-white text-xs font-semibold cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>

        {/* Preview switcher so reviewer can jump to Super Admin and approve this user */}
        {demoPersonas.length > 0 && (
          <div className="pt-4 border-t border-slate-100 text-left">
            <label
              htmlFor="pending-demo-switch"
              className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 mb-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              Frontend Preview: Switch Persona
            </label>
            <select
              id="pending-demo-switch"
              value={currentUser.id}
              onChange={(e) => {
                switchPersona(e.target.value);
              }}
              className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-950"
            >
              {demoPersonas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <Link
          href="/"
          className="inline-block text-xs font-medium text-slate-500 hover:text-slate-800"
        >
          ← Return to NSS Public Website
        </Link>
      </div>
    </div>
  );
}
