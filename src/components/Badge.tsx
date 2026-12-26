'use client';

import React from 'react';

export type BadgeTone = 'green' | 'amber' | 'red' | 'violet' | 'blue' | 'slate';

const TONE_CLASSES: Record<BadgeTone, string> = {
  green: 'bg-[#d4f7e7] text-[#066d42] border-[#aae9cc]',
  amber: 'bg-[#fef1cf] text-[#924f00] border-[#f9db92]',
  red: 'bg-[#ffe0e3] text-[#b91c3c] border-[#ffc0c8]',
  violet: 'bg-[#e6e8ff] text-[#4338ca] border-[#c7cdfe]',
  blue: 'bg-[#ddeaff] text-[#1d4ed8] border-[#bed6ff]',
  slate: 'bg-[#e9eff8] text-[#425574] border-[#d2def2]',
};

export function Badge({
  children,
  tone = 'slate',
  className = '',
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold leading-none whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function GeofenceBadge({ status, distanceMeters }: { status: string; distanceMeters?: number | null }) {
  if (status === 'inside') {
    return (
      <Badge tone="green">
        <span className="h-1.5 w-1.5 rounded-full bg-[#10b981]" />
        Inside Site{distanceMeters != null ? ` (${distanceMeters}m)` : ''}
      </Badge>
    );
  }
  if (status === 'override') {
    return (
      <Badge tone="violet">
        <span className="h-1.5 w-1.5 rounded-full bg-[#6366f1]" />
        Supervisor Override
      </Badge>
    );
  }
  return (
    <Badge tone="amber">
      <span className="h-1.5 w-1.5 rounded-full bg-[#f59e0b]" />
      Outside Geofence{distanceMeters != null ? ` (${distanceMeters}m)` : ''}
    </Badge>
  );
}

export function AttendanceStatusBadge({ status }: { status: string }) {
  if (status === 'approved') return <Badge tone="green">Completed</Badge>;
  if (status === 'rejected') return <Badge tone="red">Rejected</Badge>;
  return <Badge tone="amber">Pending</Badge>;
}

export function BillingPill({ status }: { status: string }) {
  if (status === 'Done') return <Badge tone="green">Done</Badge>;
  if (status === 'In Progress') return <Badge tone="amber">In Progress</Badge>;
  return <Badge tone="slate">Pending</Badge>;
}
