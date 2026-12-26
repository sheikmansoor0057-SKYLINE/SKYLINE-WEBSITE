'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, CheckCheck, X, AlertTriangle, MapPin, RefreshCw } from 'lucide-react';
import { GeofenceBadge, Badge } from '@/components/Badge';
import type { AttendanceRecord, Site } from '@/lib/types';

export default function SupervisorApprovalsPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [siteFilter, setSiteFilter] = useState('');
  const [shiftFilter, setShiftFilter] = useState('');
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<string | null>(null);

  const [rejectTarget, setRejectTarget] = useState<AttendanceRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewSrc, setPreviewSrc] = useState<{ src: string; title: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ status: 'pending', limit: '200' });
    if (siteFilter) params.set('siteId', siteFilter);
    if (shiftFilter) params.set('shift', shiftFilter);
    const [sRes, aRes] = await Promise.all([
      fetch('/api/sites'),
      fetch(`/api/attendance?${params.toString()}`),
    ]);
    if (sRes.ok) {
      const sd = await sRes.json();
      setSites(sd.sites ?? []);
    }
    if (aRes.ok) {
      const ad = await aRes.json();
      setRecords(ad.records ?? []);
    }
    setLoading(false);
  }, [siteFilter, shiftFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAction = async (id: string, action: 'approve' | 'reject', reason?: string) => {
    setBusyId(id);
    setBanner(null);
    try {
      const res = await fetch(`/api/attendance/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason }),
      });
      if (res.ok) {
        setRecords((prev) => prev.filter((r) => r.id !== id));
        setBanner(action === 'approve' ? 'Approved! Marked Completed / Payable.' : 'Punch rejected with reason.');
        setRejectTarget(null);
        setRejectReason('');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveAllVerified = async () => {
    setBanner(null);
    const res = await fetch('/api/attendance/bulk-approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        siteId: siteFilter || undefined,
        shiftCode: shiftFilter || undefined,
        onlyInsideGeofence: true,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setBanner(`Bulk approved ${data.approvedCount} verified on-site punch(es)!`);
      load();
    }
  };

  const verifiedCount = records.filter((r) => r.geofenceStatus === 'inside').length;
  const outsideCount = records.filter((r) => r.geofenceStatus === 'outside').length;

  return (
    <div className="space-y-4">
      {/* Site Filter (for shared supervisors like Sungwoo + Tafe) */}
      {sites.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            onClick={() => setSiteFilter('')}
            className={`rounded-full px-3.5 py-2 text-xs font-extrabold whitespace-nowrap border ${
              siteFilter === ''
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            All Sites ({sites.length})
          </button>
          {sites.map((s) => (
            <button
              key={s.id}
              onClick={() => setSiteFilter(s.id)}
              className={`rounded-full px-3.5 py-2 text-xs font-extrabold whitespace-nowrap border ${
                siteFilter === s.id
                  ? 'bg-amber-500 text-slate-950 border-amber-500'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}

      {/* Summary & Bulk Approve Card */}
      <div className="rounded-2xl bg-slate-900 text-white p-4 space-y-3 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
              Pending Verification
            </p>
            <p className="text-2xl font-black tabular-nums">
              {records.length} <span className="text-sm font-semibold text-slate-300">punch(es)</span>
            </p>
          </div>
          <button
            onClick={load}
            className="rounded-xl bg-slate-800 p-2.5 text-slate-200 hover:bg-slate-700"
            aria-label="Refresh"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Badge tone="green">{verifiedCount} Inside Site</Badge>
          {outsideCount > 0 && <Badge tone="amber">{outsideCount} Outside Geofence</Badge>}
        </div>

        {verifiedCount > 0 && (
          <button
            onClick={handleApproveAllVerified}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-black text-slate-950 hover:bg-emerald-400 active:scale-[0.98] transition"
          >
            <CheckCheck className="h-5 w-5" />
            Approve All Verified On-Site ({verifiedCount})
          </button>
        )}
      </div>

      {/* Shift Filter Pills — 48px touch targets with 8px gaps */}
      <div className="grid grid-cols-5 gap-2">
        {['', 'A', 'B', 'C', 'OT'].map((sh) => (
          <button
            key={sh || 'all'}
            onClick={() => setShiftFilter(sh)}
            className={`min-h-[48px] rounded-xl text-sm font-bold border transition ${
              shiftFilter === sh
                ? 'bg-amber-500 text-white border-transparent shadow-sm'
                : 'bg-white/85 text-[#425574] border-[#dce7fa]'
            }`}
          >
            {sh || 'All'}
          </button>
        ))}
      </div>

      {banner && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-900">
          {banner}
        </div>
      )}

      {/* Pending Punch Cards */}
      {loading ? (
        <p className="text-xs text-slate-500 py-8 text-center">Loading pending punches...</p>
      ) : records.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-1">
          <p className="text-sm font-extrabold text-slate-900">All Caught Up!</p>
          <p className="text-xs text-slate-500">No pending punches for the selected filter.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {records.map((r) => (
            <div
              key={r.id}
              className={`rounded-2xl bg-white border-2 p-4 shadow-sm space-y-3 ${
                r.geofenceStatus === 'outside' ? 'border-amber-300' : 'border-slate-200'
              }`}
            >
              <div className="flex items-start gap-3.5">
                {r.selfieFilename ? (
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewSrc({
                          src: `/api/selfies/${encodeURIComponent(r.selfieFilename!)}`,
                          title: `${r.employeeName || 'Operator'} • Punch-In Selfie`,
                        })
                      }
                      className="focus:outline-none"
                      title="Tap to enlarge Punch-In selfie"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/selfies/${encodeURIComponent(r.selfieFilename)}`}
                        alt={r.employeeName || 'Selfie'}
                        className="h-14 w-14 rounded-2xl object-cover border border-[#dce7fa] bg-slate-100"
                      />
                    </button>
                    {r.outSelfieFilename && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewSrc({
                            src: `/api/selfies/${encodeURIComponent(r.outSelfieFilename!)}`,
                            title: `${r.employeeName || 'Operator'} • Punch-Out Selfie`,
                          })
                        }
                        className="rounded-lg bg-[#fff1e6] px-1.5 py-0.5 text-[10px] font-bold text-[#E65100] border border-[#f5c7a3]"
                      >
                        OUT photo
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="h-14 w-14 rounded-2xl bg-[#ddeaff] text-[#1d4ed8] flex flex-col items-center justify-center shrink-0">
                    <span className="text-lg font-bold leading-none">{r.shiftCode}</span>
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[15px] font-bold text-navy-900 leading-snug truncate">{r.employeeName}</p>
                      <p className="text-xs font-medium text-[#4f6280] mt-0.5 tabular-nums">
                        {r.empCode} • {r.siteName}
                      </p>
                    </div>
                    <Badge tone="blue">
                      Shift {r.shiftCode}
                      {r.shiftCode === 'OT' ? ` (${r.otHours}h)` : ''}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <GeofenceBadge status={r.geofenceStatus} distanceMeters={r.distanceMeters} />
                    <span className="text-xs text-[#4f6280] tabular-nums inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {r.shiftDate}
                    </span>
                  </div>
                  {r.geofenceStatus === 'outside' && (
                    <p className="text-xs font-semibold text-[#924f00] flex items-center gap-1.5 leading-snug">
                      <AlertTriangle className="h-4 w-4 shrink-0" /> Verify presence before approving
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  disabled={busyId === r.id}
                  onClick={() => handleAction(r.id, 'approve')}
                  className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-black text-white active:scale-[0.98] disabled:opacity-50"
                >
                  <Check className="h-4 w-4" /> Approve
                </button>
                <button
                  disabled={busyId === r.id}
                  onClick={() => {
                    setRejectTarget(r);
                    setRejectReason('');
                  }}
                  className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-rose-300 bg-rose-50 text-xs font-black text-rose-800 active:scale-[0.98] disabled:opacity-50"
                >
                  <X className="h-4 w-4" /> Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 space-y-4 shadow-2xl">
            <div>
              <h3 className="text-base font-black text-slate-900">Reject Punch</h3>
              <p className="text-xs text-slate-600">
                {rejectTarget.employeeName} • Shift {rejectTarget.shiftCode} ({rejectTarget.shiftDate})
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['Outside site boundary', 'Unclear selfie', 'Wrong shift selected', 'Not reported at gate'].map(
                (preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRejectReason(preset)}
                    className="rounded-full border border-slate-300 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800"
                  >
                    {preset}
                  </button>
                )
              )}
            </div>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={2}
              placeholder="Enter rejection reason (required)"
              className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-rose-500 focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setRejectTarget(null)}
                className="min-h-[48px] rounded-xl border border-[#d6e3f7] text-sm font-bold text-[#425574]"
              >
                Cancel
              </button>
              <button
                disabled={!rejectReason.trim()}
                onClick={() => handleAction(rejectTarget.id, 'reject', rejectReason.trim())}
                className="min-h-[48px] rounded-xl bg-rose-600 text-sm font-bold text-white disabled:opacity-50"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Selfie Enlarge Modal */}
      {previewSrc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
          onClick={() => setPreviewSrc(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <p className="text-xs font-bold text-slate-900 truncate">{previewSrc.title}</p>
              <button
                type="button"
                onClick={() => setPreviewSrc(null)}
                className="p-1 rounded-full bg-slate-100 text-slate-600"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-slate-900 p-2 flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewSrc.src}
                alt={previewSrc.title}
                className="max-h-[65vh] w-auto rounded-xl object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
