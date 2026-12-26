'use client';

import React, { useEffect, useState } from 'react';
import { Calendar, Clock } from 'lucide-react';
import { AttendanceStatusBadge, GeofenceBadge } from '@/components/Badge';
import { formatShortDate } from '@/lib/client-utils';
import type { AttendanceRecord } from '@/lib/types';

export default function OperatorHistoryPage() {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/attendance?limit=90')
      .then((r) => r.json())
      .then((d) => setRecords(d.records ?? []))
      .finally(() => setLoading(false));
  }, []);

  const approvedShifts = records.filter((r) => r.status === 'approved' && r.shiftCode !== 'OT').length;
  const approvedOtHours = records
    .filter((r) => r.status === 'approved' && r.shiftCode === 'OT')
    .reduce((s, r) => s + (r.otHours || 8), 0);
  const pendingCount = records.filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5 text-center shadow-sm space-y-1">
          <p className="text-xs font-bold text-[#4f6280] leading-tight">Approved</p>
          <p className="text-2xl font-bold text-[#066d42] tabular-nums">{approvedShifts}</p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5 text-center shadow-sm space-y-1">
          <p className="text-xs font-bold text-[#4f6280] leading-tight">OT Hours</p>
          <p className="text-2xl font-bold text-[#1d4ed8] tabular-nums">{approvedOtHours}h</p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5 text-center shadow-sm space-y-1">
          <p className="text-xs font-bold text-[#4f6280] leading-tight">Pending</p>
          <p className="text-2xl font-bold text-[#924f00] tabular-nums">{pendingCount}</p>
        </div>
      </div>

      <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
        <div className="flex items-center gap-2 mb-3">
          <Calendar className="h-4 w-4 text-slate-600" />
          <h2 className="text-sm font-extrabold text-slate-900">Attendance & OT Log</h2>
        </div>

        {loading ? (
          <p className="text-xs text-slate-500 py-4 text-center">Loading history...</p>
        ) : records.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">No attendance entries found.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {records.map((r) => (
              <div key={r.id} className="py-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-xs font-black text-amber-400">
                      {r.shiftCode}
                    </span>
                    <div>
                      <p className="text-xs font-extrabold text-slate-900">
                        {formatShortDate(r.shiftDate)}
                        {r.shiftCode === 'OT' ? ` • ${r.otHours} hrs OT` : ''}
                      </p>
                      <p className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {r.siteName}
                      </p>
                    </div>
                  </div>
                  <AttendanceStatusBadge status={r.status} />
                </div>
                <div className="flex items-center gap-2 flex-wrap pl-10">
                  <GeofenceBadge status={r.geofenceStatus} distanceMeters={r.distanceMeters} />
                  {r.overrideReason && (
                    <span className="text-[11px] font-semibold text-violet-800">
                      Tag: {r.overrideReason}
                    </span>
                  )}
                  {r.rejectionReason && (
                    <span className="text-[11px] font-semibold text-rose-700">
                      Reason: {r.rejectionReason}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
