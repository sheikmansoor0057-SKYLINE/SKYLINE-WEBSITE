'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, X, MapPin, ShieldAlert, Settings2, Clock, Plus, Trash2, Sparkles, Camera } from 'lucide-react';
import { AttendanceStatusBadge, GeofenceBadge, Badge } from '@/components/Badge';
import { getTodayDate } from '@/lib/cycles';
import { DEFAULT_SHIFT_TIMINGS, type AttendanceRecord, type OtWindow, type Site, type SiteShiftTimings } from '@/lib/types';

function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export default function AdminAttendancePage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [otWindows, setOtWindows] = useState<OtWindow[]>([]);
  const [siteFilter, setSiteFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [overrideOnly, setOverrideOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const [activePanel, setActivePanel] = useState<'none' | 'ot' | 'sites'>('none');
  const [savingSiteId, setSavingSiteId] = useState<string | null>(null);
  const [cleaning, setCleaning] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{
    src: string;
    label: string;
    employeeName: string;
    siteName: string;
    shiftInfo: string;
    time: string;
  } | null>(null);

  // Add OT Day form
  const [otDate, setOtDate] = useState(getTodayDate());
  const [otSiteId, setOtSiteId] = useState('all');
  const [maxOtHours, setMaxOtHours] = useState(8);
  const [otNotes, setOtNotes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ limit: '200' });
    if (siteFilter) params.set('siteId', siteFilter);
    if (statusFilter) params.set('status', statusFilter);
    if (overrideOnly) params.set('overrideOnly', 'true');
    const [sRes, aRes, oRes] = await Promise.all([
      fetch('/api/sites'),
      fetch(`/api/attendance?${params.toString()}`),
      fetch('/api/ot-windows'),
    ]);
    if (sRes.ok) setSites((await sRes.json()).sites ?? []);
    if (aRes.ok) setRecords((await aRes.json()).records ?? []);
    if (oRes.ok) setOtWindows((await oRes.json()).windows ?? []);
    setLoading(false);
  }, [siteFilter, statusFilter, overrideOnly]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAction = async (id: string, action: 'approve' | 'reject') => {
    const body = action === 'reject' ? { action, reason: 'Admin audit rejection' } : { action };
    const res = await fetch(`/api/attendance/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      setToast(action === 'approve' ? 'Punch approved.' : 'Punch rejected.');
      load();
    }
  };

  const handleSaveSiteConfig = async (site: Site) => {
    setSavingSiteId(site.id);
    const res = await fetch(`/api/sites/${site.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        latitude: site.latitude,
        longitude: site.longitude,
        radiusMeters: site.radiusMeters,
        forkliftCount: site.forkliftCount,
        shiftTimings: site.shiftTimings ?? DEFAULT_SHIFT_TIMINGS,
      }),
    });
    setSavingSiteId(null);
    if (res.ok) setToast(`Saved geofence & shift timings for ${site.name}.`);
  };

  const updateSiteTiming = (idx: number, code: 'A' | 'B' | 'C' | 'OT', bound: 'start' | 'end', val: string) => {
    const copy = [...sites];
    const current: SiteShiftTimings = copy[idx].shiftTimings ?? { ...DEFAULT_SHIFT_TIMINGS };
    copy[idx] = {
      ...copy[idx],
      shiftTimings: {
        ...current,
        [code]: { ...current[code], [bound]: val },
      },
    };
    setSites(copy);
  };

  const handleAddOtDay = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/ot-windows', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ otDate, siteId: otSiteId, maxOtHours, notes: otNotes }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast(data.error || 'Could not enable OT day.');
      return;
    }
    setOtNotes('');
    setToast(`Enabled OT for ${data.window.siteName} on ${otDate} (up to ${maxOtHours}h).`);
    load();
  };

  const handleRemoveOtDay = async (id: string) => {
    const res = await fetch(`/api/ot-windows/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setToast('Removed OT allowed day.');
      load();
    }
  };

  const handleCleanupSelfies = async () => {
    setCleaning(true);
    try {
      const res = await fetch('/api/cron/cleanup-selfies?days=7', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setToast(
          `Cleanup complete: removed ${data.filesDeleted} selfie image(s) older than 7 days (${data.recordsCleaned} record(s) preserved).`
        );
      }
    } finally {
      setCleaning(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
          >
            <option value="">All 7 Sites</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
          >
            <option value="">All Status</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
          <label className="inline-flex items-center gap-2 rounded-xl border border-violet-300 bg-violet-50 px-3 py-2 text-xs font-bold text-violet-900 cursor-pointer">
            <input
              type="checkbox"
              checked={overrideOnly}
              onChange={(e) => setOverrideOnly(e.target.checked)}
            />
            <ShieldAlert className="h-3.5 w-3.5" /> Overrides Only
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActivePanel(activePanel === 'ot' ? 'none' : 'ot')}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-4 text-xs font-bold text-white"
          >
            <Clock className="h-4 w-4" />
            Manage OT Days ({otWindows.length})
          </button>
          <button
            onClick={() => setActivePanel(activePanel === 'sites' ? 'none' : 'sites')}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 text-xs font-bold text-white"
          >
            <Settings2 className="h-4 w-4" />
            Geofences & Shift Timings
          </button>
          <button
            disabled={cleaning}
            onClick={handleCleanupSelfies}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-full border border-[#cfe0fa] bg-white px-3.5 text-xs font-bold text-[#1d4ed8]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {cleaning ? 'Cleaning...' : 'Clean 7d+ Selfies'}
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-2xl bg-[#d4f7e7] border border-[#aae9cc] px-4 py-3 text-xs font-bold text-[#066d42]">
          {toast}
        </div>
      )}

      {/* Admin Panel 1: OT Allowed Days (Add / Remove) */}
      {activePanel === 'ot' && (
        <section className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm space-y-4">
          <div>
            <h3 className="text-base font-bold text-navy-900">OT Allowed Days (Admin Control)</h3>
            <p className="text-xs text-[#4f6280]">
              Operators only see the OT shift option on dates enabled here. Attendance records remain permanent.
            </p>
          </div>

          <form onSubmit={handleAddOtDay} className="grid sm:grid-cols-5 gap-3 items-end">
            <div>
              <label className="block text-xs font-bold text-[#4f6280] mb-1">OT Date</label>
              <input
                type="date"
                required
                value={otDate}
                onChange={(e) => setOtDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#d6e3f7] px-3 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#4f6280] mb-1">Client Site</label>
              <select
                value={otSiteId}
                onChange={(e) => setOtSiteId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#d6e3f7] bg-white px-3 text-xs font-semibold"
              >
                <option value="all">All 7 Sites</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#4f6280] mb-1">Max OT Hours</label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={16}
                value={maxOtHours}
                onChange={(e) => setMaxOtHours(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-[#d6e3f7] px-3 text-xs font-bold tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#4f6280] mb-1">Note (optional)</label>
              <input
                value={otNotes}
                onChange={(e) => setOtNotes(e.target.value)}
                placeholder="e.g. Container unload"
                className="w-full min-h-[44px] rounded-xl border border-[#d6e3f7] px-3 text-xs"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full frost-btn-primary px-4 text-xs font-bold"
            >
              <Plus className="h-4 w-4" /> Enable OT Day
            </button>
          </form>

          <div className="divide-y divide-[#e2ecfc]">
            {otWindows.length === 0 ? (
              <p className="py-4 text-xs text-[#4f6280] text-center">
                No OT days are currently enabled. Operators will only see Shifts A, B, and C.
              </p>
            ) : (
              otWindows.map((w) => (
                <div key={w.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-navy-900 tabular-nums">
                      {w.otDate} • {w.siteName}
                    </p>
                    <p className="text-xs text-[#4f6280]">
                      Max {w.maxOtHours} hrs {w.notes ? `• ${w.notes}` : ''}
                    </p>
                  </div>
                  <button
                    onClick={() => handleRemoveOtDay(w.id)}
                    className="inline-flex items-center gap-1 rounded-full bg-[#ffe0e3] px-3 py-1.5 text-xs font-bold text-[#b91c3c]"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Admin Panel 2: Site Geofences & Custom Shift Timings per Site */}
      {activePanel === 'sites' && (
        <section className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#2563eb]" />
            <h3 className="text-base font-bold text-navy-900">
              Site Geofences & Custom Shift Timings
            </h3>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {sites.map((s, idx) => {
              const t = s.shiftTimings ?? DEFAULT_SHIFT_TIMINGS;
              return (
                <div key={s.id} className="rounded-2xl border border-[#dce7fa] bg-white/80 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-navy-900">{s.name}</p>
                    <button
                      disabled={savingSiteId === s.id}
                      onClick={() => handleSaveSiteConfig(s)}
                      className="rounded-full frost-btn-primary px-4 py-1.5 text-xs font-bold"
                    >
                      {savingSiteId === s.id ? 'Saving...' : 'Save Site'}
                    </button>
                  </div>

                  {/* Geofence row */}
                  <div className="grid grid-cols-3 gap-2">
                    <label className="text-xs font-bold text-[#4f6280]">
                      Lat
                      <input
                        type="number"
                        step="0.0001"
                        value={s.latitude}
                        onChange={(e) => {
                          const copy = [...sites];
                          copy[idx] = { ...s, latitude: Number(e.target.value) };
                          setSites(copy);
                        }}
                        className="mt-1 w-full rounded-lg border border-[#d6e3f7] bg-white px-2 py-1.5 text-xs font-mono tabular-nums"
                      />
                    </label>
                    <label className="text-xs font-bold text-[#4f6280]">
                      Lon
                      <input
                        type="number"
                        step="0.0001"
                        value={s.longitude}
                        onChange={(e) => {
                          const copy = [...sites];
                          copy[idx] = { ...s, longitude: Number(e.target.value) };
                          setSites(copy);
                        }}
                        className="mt-1 w-full rounded-lg border border-[#d6e3f7] bg-white px-2 py-1.5 text-xs font-mono tabular-nums"
                      />
                    </label>
                    <label className="text-xs font-bold text-[#4f6280]">
                      Radius (m)
                      <input
                        type="number"
                        min={50}
                        max={5000}
                        value={s.radiusMeters}
                        onChange={(e) => {
                          const copy = [...sites];
                          copy[idx] = { ...s, radiusMeters: Number(e.target.value) };
                          setSites(copy);
                        }}
                        className="mt-1 w-full rounded-lg border border-[#d6e3f7] bg-white px-2 py-1.5 text-xs font-mono tabular-nums"
                      />
                    </label>
                  </div>

                  {/* Custom Shift Timings per Site */}
                  <div className="space-y-2 pt-2 border-t border-[#e2ecfc]">
                    <p className="text-xs font-bold text-navy-800">Custom Shift Timings (24h)</p>
                    <div className="grid grid-cols-2 gap-2">
                      {(['A', 'B', 'C', 'OT'] as const).map((code) => (
                        <div key={code} className="rounded-xl bg-[#f3f7ff] p-2 space-y-1">
                          <span className="text-xs font-bold text-[#1d4ed8]">Shift {code}</span>
                          <div className="flex items-center gap-1">
                            <input
                              type="time"
                              value={t[code].start}
                              onChange={(e) => updateSiteTiming(idx, code, 'start', e.target.value)}
                              className="w-full rounded border border-[#d6e3f7] bg-white px-1.5 py-1 text-xs tabular-nums"
                            />
                            <span className="text-xs text-[#4f6280]">–</span>
                            <input
                              type="time"
                              value={t[code].end}
                              onChange={(e) => updateSiteTiming(idx, code, 'end', e.target.value)}
                              className="w-full rounded border border-[#d6e3f7] bg-white px-1.5 py-1 text-xs tabular-nums"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Attendance Audit Table */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-[#e2ecfc] flex items-center justify-between flex-wrap gap-2">
          <p className="text-xs font-bold text-navy-900">Attendance & Punch In/Out Log</p>
          <span className="text-xs text-[#4f6280]">
            Selfies auto-clean after 7 days • Attendance timestamps preserved forever
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-[11px] font-bold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Date / Shift</th>
                <th className="px-3 py-3">Operator</th>
                <th className="px-3 py-3">Site</th>
                <th className="px-3 py-3">In / Out (Hrs)</th>
                <th className="px-3 py-3">Selfies (In / Out)</th>
                <th className="px-3 py-3">Geofence / Audit</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[#4f6280]">
                    Loading attendance logs...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[#4f6280]">
                    No attendance records found for this filter.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-bold text-navy-900 tabular-nums">{r.shiftDate}</p>
                      <Badge tone="blue">
                        Shift {r.shiftCode}
                        {r.shiftCode === 'OT' ? ` (${r.otHours}h)` : ''}
                      </Badge>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-bold text-navy-900">{r.employeeName}</p>
                      <p className="text-xs text-[#4f6280]">{r.empCode}</p>
                    </td>
                    <td className="px-3 py-3 font-semibold text-navy-800">{r.siteName}</td>
                    <td className="px-3 py-3 whitespace-nowrap tabular-nums">
                      <p className="font-semibold text-navy-900">
                        {formatTime(r.punchedAt)} → {r.punchedOutAt ? formatTime(r.punchedOutAt) : 'Active'}
                      </p>
                      {r.workedHours != null && (
                        <p className="text-xs font-bold text-[#066d42]">{r.workedHours} hrs</p>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      {r.selfieDeletedAt ? (
                        <span className="text-[11px] font-medium text-[#4f6280]">Auto-cleaned (7d+)</span>
                      ) : !r.selfieFilename && !r.outSelfieFilename ? (
                        <span className="text-[11px] text-[#7c8ea8]">
                          {r.isSupervisorOverride ? 'Override (no photo)' : '—'}
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          {r.selfieFilename && (
                            <button
                              type="button"
                              onClick={() =>
                                setLightbox({
                                  src: `/api/selfies/${encodeURIComponent(r.selfieFilename!)}`,
                                  label: 'Punch-In Selfie',
                                  employeeName: r.employeeName || 'Operator',
                                  siteName: r.siteName || '',
                                  shiftInfo: `${r.shiftDate} • Shift ${r.shiftCode}`,
                                  time: formatTime(r.punchedAt),
                                })
                              }
                              className="group relative flex flex-col items-center gap-0.5 focus:outline-none"
                              title="View Punch-In selfie"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={`/api/selfies/${encodeURIComponent(r.selfieFilename)}`}
                                alt="Punch In selfie"
                                className="h-11 w-11 rounded-xl object-cover border border-[#cfe0fa] bg-slate-100 group-hover:ring-2 group-hover:ring-[#005EB8] transition"
                              />
                              <span className="text-[10px] font-bold text-[#005EB8] leading-none">IN</span>
                            </button>
                          )}
                          {r.outSelfieFilename && (
                            <button
                              type="button"
                              onClick={() =>
                                setLightbox({
                                  src: `/api/selfies/${encodeURIComponent(r.outSelfieFilename!)}`,
                                  label: 'Punch-Out Selfie',
                                  employeeName: r.employeeName || 'Operator',
                                  siteName: r.siteName || '',
                                  shiftInfo: `${r.shiftDate} • Shift ${r.shiftCode}`,
                                  time: formatTime(r.punchedOutAt),
                                })
                              }
                              className="group relative flex flex-col items-center gap-0.5 focus:outline-none"
                              title="View Punch-Out selfie"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={`/api/selfies/${encodeURIComponent(r.outSelfieFilename)}`}
                                alt="Punch Out selfie"
                                className="h-11 w-11 rounded-xl object-cover border border-[#f5c7a3] bg-slate-100 group-hover:ring-2 group-hover:ring-[#E65100] transition"
                              />
                              <span className="text-[10px] font-bold text-[#E65100] leading-none">OUT</span>
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <GeofenceBadge status={r.geofenceStatus} distanceMeters={r.distanceMeters} />
                        {r.overrideReason && (
                          <span className="text-xs font-bold text-violet-800">
                            ({r.overrideReason})
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <AttendanceStatusBadge status={r.status} />
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      {r.status === 'pending' && (
                        <div className="inline-flex gap-1.5">
                          <button
                            onClick={() => handleAction(r.id, 'approve')}
                            className="rounded-lg bg-emerald-600 p-2 text-white hover:bg-emerald-500"
                            title="Approve"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleAction(r.id, 'reject')}
                            className="rounded-lg bg-rose-100 p-2 text-rose-700 hover:bg-rose-200"
                            title="Reject"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selfie Lightbox Modal */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white overflow-hidden shadow-2xl border border-[#dbe6fa]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#e2ecfc] flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <Camera className="h-4 w-4 text-[#005EB8] shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-navy-900 truncate">{lightbox.label}</p>
                  <p className="text-xs text-[#4f6280] truncate">
                    {lightbox.employeeName} • {lightbox.siteName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
                aria-label="Close selfie preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-slate-900 flex items-center justify-center p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightbox.src}
                alt={lightbox.label}
                className="max-h-[65vh] w-auto rounded-2xl object-contain"
              />
            </div>
            <div className="px-5 py-3 flex items-center justify-between text-xs text-[#4f6280]">
              <span className="font-semibold text-navy-900">{lightbox.shiftInfo}</span>
              <span className="tabular-nums font-bold">{lightbox.time}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
