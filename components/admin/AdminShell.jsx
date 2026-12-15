'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  CalendarDays,
  Layers,
  Users,
  LogOut,
  Menu,
  X,
  ExternalLink,
  ChevronRight,
  Compass,
  History,
  Sparkles,
} from 'lucide-react';
import { PERMISSIONS } from '@/lib/auth/constants';
import { hasAnyPermission, hasPermission } from '@/lib/auth/permissions';
import { RoleBadge } from './StatusBadge';
import { cn } from '@/components/utils';

export default function AdminShell({
  access,
  wings = [],
  pendingUsersCount = 0,
  onSignOut,
  demoPersonas = [],
  activePersonaId,
  onSwitchPersona,
  children,
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    {
      label: 'Overview',
      href: '/admin',
      icon: LayoutDashboard,
      visible: true,
      exact: true,
    },
    {
      label: 'Events',
      href: '/admin/events',
      icon: CalendarDays,
      visible: hasPermission(access, PERMISSIONS.EVENTS_VIEW),
    },
    {
      label: 'Mega Events',
      href: '/admin/mega-events',
      icon: Layers,
      visible: hasAnyPermission(access, [
        PERMISSIONS.EVENTS_VIEW,
        PERMISSIONS.MEGA_EVENTS_MANAGE,
      ]),
    },
    {
      label: 'Users & Access',
      href: '/admin/users',
      icon: Users,
      badge: pendingUsersCount > 0 ? pendingUsersCount : null,
      visible: hasAnyPermission(access, [
        PERMISSIONS.USERS_APPROVE,
        PERMISSIONS.ROLES_MANAGE,
      ]),
    },
    {
      label: 'Audit Logs',
      href: '/admin/audit-logs',
      icon: History,
      visible: hasPermission(access, PERMISSIONS.AUDIT_VIEW),
    },
  ].filter((item) => item.visible);

  const isRouteActive = (item) => {
    if (item.exact) return pathname === item.href;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  const allowedWingNames = access?.allWings
    ? 'All Wings'
    : wings
        .filter((w) => access?.allowedWingIds?.includes(w.id))
        .map((w) => w.name.replace(' Wing', ''))
        .join(', ') || 'No Wing Assigned';

  const initials = (access?.fullName || 'Admin')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#021838] text-white">
      {/* Brand */}
      <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
        <Link href="/admin" className="flex items-center gap-3 group" onClick={() => setMobileOpen(false)}>
          <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center p-1.5 shrink-0">
            <Image
              src="/nss iitp logo.png"
              width={32}
              height={32}
              alt="NSS IIT Patna"
              className="object-contain"
            />
          </div>
          <div>
            <p className="text-sm font-extrabold tracking-tight text-white leading-none">
              NSS IITP
            </p>
            <p className="text-[11px] font-medium text-amber-400 mt-1 tracking-wide uppercase">
              Admin Portal
            </p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto">
        <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-white/45">
          Workspace
        </p>
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isRouteActive(item);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-150',
                active
                  ? 'bg-amber-500 text-slate-950 font-semibold shadow-sm'
                  : 'text-white/80 hover:text-white hover:bg-white/10'
              )}
            >
              <span className="flex items-center gap-3">
                <Icon className={cn('w-4 h-4 shrink-0', active ? 'text-slate-950' : 'text-amber-400/90')} />
                <span>{item.label}</span>
              </span>
              {item.badge ? (
                <span
                  className={cn(
                    'px-2 py-0.5 text-[11px] font-bold rounded-full',
                    active ? 'bg-slate-950 text-amber-400' : 'bg-amber-500 text-slate-950'
                  )}
                >
                  {item.badge}
                </span>
              ) : (
                active && <ChevronRight className="w-4 h-4 opacity-70" />
              )}
            </Link>
          );
        })}

        <div className="pt-6">
          <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-white/45">
            Public Portal
          </p>
          <Link
            href="/events"
            target="_blank"
            className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition-all"
          >
            <span className="flex items-center gap-3">
              <Compass className="w-4 h-4 text-sky-400" />
              <span>View Public Events</span>
            </span>
            <ExternalLink className="w-3.5 h-3.5 opacity-60" />
          </Link>
        </div>
      </nav>

      {/* Wing scope + Profile footer */}
      <div className="p-4 border-t border-white/10 space-y-3 bg-[#01122b]">
        <div className="rounded-xl bg-white/[0.06] border border-white/10 p-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-amber-500 text-slate-950 font-bold text-xs flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                {access?.fullName || 'NSS Admin'}
              </p>
              <p className="text-xs text-white/60 truncate">{access?.email}</p>
            </div>
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-white/10 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-white/50">Wing Scope</span>
              <span className="text-amber-300 font-medium truncate max-w-[140px]" title={allowedWingNames}>
                {allowedWingNames}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/20 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-68 shrink-0 border-r border-slate-200 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2.5 min-w-0">
              <RoleBadge role={access?.role} />
              <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200 truncate max-w-[220px]">
                {allowedWingNames}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {demoPersonas.length > 0 && onSwitchPersona && (
              <div className="flex items-center gap-2 bg-amber-50/90 border border-amber-200 rounded-xl px-2.5 py-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0 hidden sm:block" />
                <label htmlFor="demo-persona-select" className="text-[11px] font-semibold text-amber-800 hidden md:inline">
                  Preview Role:
                </label>
                <select
                  id="demo-persona-select"
                  value={activePersonaId || ''}
                  onChange={(e) => onSwitchPersona(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-amber-950 focus:outline-none cursor-pointer"
                >
                  {demoPersonas.map((persona) => (
                    <option key={persona.id} value={persona.id}>
                      {persona.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
