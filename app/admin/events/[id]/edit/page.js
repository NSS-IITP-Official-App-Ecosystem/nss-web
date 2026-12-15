'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Lock } from 'lucide-react';
import { PERMISSIONS } from '@/lib/auth/constants';
import { canManageAnyWing } from '@/lib/auth/permissions';
import EventForm from '@/components/admin/EventForm';
import AdminGuard from '../../../AdminGuard';
import { useAdmin } from '../../../AdminContext';

export default function EditAdminEventPage() {
  const { id } = useParams();
  const router = useRouter();
  const {
    currentUser,
    browserSupabase,
    wings,
    collaborators,
    repoMediaFolders,
    events,
    updateEvent,
  } = useAdmin();

  const event = useMemo(
    () => events.find((ev) => ev.id === id) || null,
    [events, id]
  );

  const allowedWingScope = event
    ? canManageAnyWing(currentUser, event.wing_ids)
    : false;

  const handleUpdate = async (payload) => {
    await updateEvent(id, payload);
    router.push('/admin/events');
  };

  return (
    <AdminGuard requiredPermissions={[PERMISSIONS.EVENTS_UPDATE]}>
      <div className="space-y-6 max-w-4xl">
        <div>
          <Link
            href="/admin/events"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Events
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">Edit Event</h1>
        </div>

        {!event ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
            <p className="text-sm font-semibold text-slate-800">Event not found</p>
            <p className="text-xs text-slate-500 mt-1">
              The requested event may have been deleted.
            </p>
          </div>
        ) : !allowedWingScope ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">Wing Access Required</h2>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              This event belongs to a wing outside your assigned wing scope. Ask a Super Admin to grant access if you need to edit it.
            </p>
          </div>
        ) : (
          <EventForm
            mode="edit"
            initialData={event}
            wings={wings}
            collaborators={collaborators}
            repoMediaFolders={repoMediaFolders}
            access={currentUser}
            supabaseClient={browserSupabase}
            onSubmit={handleUpdate}
            onCancel={() => router.push('/admin/events')}
          />
        )}
      </div>
    </AdminGuard>
  );
}
