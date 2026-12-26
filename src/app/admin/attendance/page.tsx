'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, X, MapPin, ShieldAlert, Settings2 } from 'lucide-react';
import { AttendanceStatusBadge, GeofenceBadge, Badge } from '@/components/Badge';
import type { AttendanceRecord, Site } from '@/lib/types';

export default function AdminAttendancePage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [siteFilter, setSiteFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [overrideOnly, setOverrideOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showGeofence, setShowGeofence] = useState(false);
  const [savingSiteId, setSavingSiteId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ limit: '200' });
    if (siteFilter) params.set('siteId', siteFilter);
    if (statusFilter) params.set('status', statusFilter);
    if (overrideOnly) params.set('overrideOnly', 'true');
    const [sRes, aRes] = await Promise.all([
      fetch('/api/sites'),
      fetch(`/api/attendance?${params.toString()}`),
    ]);
    if (sRes.ok) setSites((await sRes.json()).sites ?? []);
    if (aRes.ok) setRecords((await aRes.json()).records ?? []);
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

  const handleSaveSiteGeofence = async (site: Site) => {
    setSavingSiteId(site.id);
    const res = await fetch(`/api/sites/${site.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        latitude: site.latitude,
        longitude: site.longitude,
        radiusMeters: site.radiusMeters,
        forkliftCount: site.forkliftCount,
      }),
    });
    setSavingSiteId(null);
    if (res.ok) setToast(`Updated geofence for ${site.name} (${site.radiusMeters}m).`);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
          >
            <option value="">All 7 Sites</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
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
            <ShieldAlert className="h-3.5 w-3.5" /> Supervisor Overrides Only
          </label>
        </div>

        <button
          onClick={() => setShowGeofence(!showGeofence)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white"
        >
          <Settings2 className="h-4 w-4 text-amber-400" />
          {showGeofence ? 'Hide Geofence Config' : 'Configure Site Geofences'}
        </button>
      </div>

      {toast && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-4 py-2.5 text-xs font-bold text-emerald-900">
          {toast}
        </div>
      )}

      {showGeofence && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-sky-600" />
            <h3 className="text-sm font-black text-slate-900">Client Site Geofence Coordinates & Radius (300m–500m)</h3>
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            {sites.map((s, idx) => (
              <div key={s.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-black text-slate-900">{s.name}</p>
                  <button
                    disabled={savingSiteId === s.id}
                    onClick={() => handleSaveSiteGeofence(s)}
                    className="rounded-lg bg-amber-500 px-3 py-1 text-[11px] font-black text-slate-950"
                  >
                    {savingSiteId === s.id ? 'Saving...' : 'Save'}
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <label className="text-[10px] font-bold text-slate-600">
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
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                    />
                  </label>
                  <label className="text-[10px] font-bold text-slate-600">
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
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                    />
                  </label>
                  <label className="text-[10px] font-bold text-slate-600">
                    Radius (m)
                    <input
                      type="number"
                      min={100}
                      max={2000}
                      value={s.radiusMeters}
                      onChange={(e) => {
                        const copy = [...sites];
                        copy[idx] = { ...s, radiusMeters: Number(e.target.value) };
                        setSites(copy);
                      }}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Attendance Audit Table */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-[11px] font-extrabold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Date / Shift</th>
                <th className="px-3 py-3">Operator</th>
                <th className="px-3 py-3">Site</th>
                <th className="px-3 py-3">Geofence / Audit</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Loading attendance logs...
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-bold text-slate-900 tabular-nums">{r.shiftDate}</p>
                      <Badge tone="blue">
                        Shift {r.shiftCode}
                        {r.shiftCode === 'OT' ? ` (${r.otHours}h)` : ''}
                      </Badge>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-bold text-slate-900">{r.employeeName}</p>
                      <p className="text-[11px] text-slate-500">{r.empCode}</p>
                    </td>
                    <td className="px-3 py-3 font-semibold text-slate-800">{r.siteName}</td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <GeofenceBadge status={r.geofenceStatus} distanceMeters={r.distanceMeters} />
                        {r.overrideReason && (
                          <span className="text-[11px] font-bold text-violet-800">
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
                            className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-500"
                            title="Approve"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleAction(r.id, 'reject')}
                            className="rounded-lg bg-rose-100 p-1.5 text-rose-700 hover:bg-rose-200"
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
    </div>
  );
}
