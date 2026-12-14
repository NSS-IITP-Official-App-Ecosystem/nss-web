'use client';

import React from 'react';
import { CheckCircle2, Clock, XCircle, ShieldCheck, Shield } from 'lucide-react';
import { ADMIN_STATUSES, ROLE_PRESETS, ROLES } from '@/lib/auth/constants';
import { getWingBadgeStyle } from '@/app/gallery/wing-utils';
import { cn } from '@/components/utils';

const STATUS_STYLES = {
  [ADMIN_STATUSES.APPROVED]: {
    label: 'Approved',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Icon: CheckCircle2,
  },
  [ADMIN_STATUSES.PENDING]: {
    label: 'Pending Approval',
    classes: 'bg-amber-50 text-amber-700 border-amber-200',
    Icon: Clock,
  },
  [ADMIN_STATUSES.REJECTED]: {
    label: 'Rejected',
    classes: 'bg-rose-50 text-rose-700 border-rose-200',
    Icon: XCircle,
  },
};

const ROLE_STYLES = {
  [ROLES.SUPER_ADMIN]: 'bg-[#00256d]/10 text-[#00256d] border-[#00256d]/25',
  [ROLES.PIC]: 'bg-purple-50 text-purple-700 border-purple-200',
  [ROLES.GENERAL_SECRETARY]: 'bg-blue-50 text-blue-700 border-blue-200',
  [ROLES.CELL_SECRETARY]: 'bg-amber-50 text-amber-700 border-amber-200',
  [ROLES.VOLUNTEER]: 'bg-slate-100 text-slate-700 border-slate-200',
};

export function StatusBadge({ status, className }) {
  const config = STATUS_STYLES[status] || STATUS_STYLES[ADMIN_STATUSES.PENDING];
  const { Icon, label, classes } = config;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border whitespace-nowrap',
        classes,
        className
      )}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {label}
    </span>
  );
}

export function RoleBadge({ role, short = false, className }) {
  const preset = ROLE_PRESETS[role];
  const label = short ? preset?.shortLabel || role : preset?.label || role || 'Unassigned';
  const style = ROLE_STYLES[role] || 'bg-slate-100 text-slate-600 border-slate-200';
  const Icon = role === ROLES.SUPER_ADMIN ? ShieldCheck : Shield;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border whitespace-nowrap',
        style,
        className
      )}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {label}
    </span>
  );
}

export function WingBadge({ name, className }) {
  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap',
        getWingBadgeStyle(name || ''),
        className
      )}
    >
      {name}
    </span>
  );
}
