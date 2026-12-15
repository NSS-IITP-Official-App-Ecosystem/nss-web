'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { PERMISSIONS } from '@/lib/auth/constants';
import MegaEventForm from '@/components/admin/MegaEventForm';
import AdminGuard from '../../../AdminGuard';
import { useAdmin } from '../../../AdminContext';

export default function EditMegaEventPage() {
  const { id } = useParams();
  const router = useRouter();
  const { megaEvents, events, wings, updateMegaEvent } = useAdmin();

  const megaEvent = useMemo(
    () => megaEvents.find((me) => me.id === id) || null,
    [megaEvents, id]
  );

  const handleUpdate = async (payload) => {
    await updateMegaEvent(id, payload);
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
          <h1 className="text-2xl font-bold text-slate-900">Edit Mega Event</h1>
        </div>

        {!megaEvent ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
            <p className="text-sm font-semibold text-slate-800">Mega Event not found</p>
          </div>
        ) : (
          <MegaEventForm
            mode="edit"
            initialData={megaEvent}
            availableEvents={events}
            wings={wings}
            onSubmit={handleUpdate}
            onCancel={() => router.push('/admin/mega-events')}
          />
        )}
      </div>
    </AdminGuard>
  );
}
