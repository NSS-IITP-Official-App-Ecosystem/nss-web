'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { PERMISSIONS } from '@/lib/auth/constants';
import MegaEventForm from '@/components/admin/MegaEventForm';
import AdminGuard from '../../AdminGuard';
import { useAdmin } from '../../AdminContext';

export default function NewMegaEventPage() {
  const router = useRouter();
  const { events, wings, createMegaEvent } = useAdmin();

  const handleCreate = async (payload) => {
    await createMegaEvent(payload);
    router.push('/admin/mega-events');
  };

  return (
    <AdminGuard requiredPermissions={[PERMISSIONS.MEGA_EVENTS_MANAGE]}>
      <div className="space-y-6 max-w-5xl">
        <div>
          <Link
            href="/admin/mega-events"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Mega Events
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">Create Mega Event</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Bundle multiple events under a unified flagship campaign showcase.
          </p>
        </div>

        <MegaEventForm
          mode="create"
          availableEvents={events}
          wings={wings}
          onSubmit={handleCreate}
          onCancel={() => router.push('/admin/mega-events')}
        />
      </div>
    </AdminGuard>
  );
}
