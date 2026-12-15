'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { PERMISSIONS } from '@/lib/auth/constants';
import EventForm from '@/components/admin/EventForm';
import AdminGuard from '../../AdminGuard';
import { useAdmin } from '../../AdminContext';

export default function NewAdminEventPage() {
  const router = useRouter();
  const {
    currentUser,
    browserSupabase,
    wings,
    collaborators,
    repoMediaFolders,
    createEvent,
  } = useAdmin();

  const handleCreate = async (payload) => {
    await createEvent(payload);
    router.push('/admin/events');
  };

  return (
    <AdminGuard requiredPermissions={[PERMISSIONS.EVENTS_CREATE]}>
      <div className="space-y-6 max-w-4xl">
        <div className="flex items-center justify-between gap-4">
          <div>
            <Link
              href="/admin/events"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Events
            </Link>
            <h1 className="text-2xl font-bold text-slate-900">Create New Event</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Publish a wing activity with hybrid media (WebP upload, Google Drive link, or repo path).
            </p>
          </div>
        </div>

        <EventForm
          mode="create"
          wings={wings}
          collaborators={collaborators}
          repoMediaFolders={repoMediaFolders}
          access={currentUser}
          supabaseClient={browserSupabase}
          onSubmit={handleCreate}
          onCancel={() => router.push('/admin/events')}
        />
      </div>
    </AdminGuard>
  );
}
