'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Send,
  RefreshCw,
  WifiOff,
  Clock,
  LogOut,
  LogIn,
} from 'lucide-react';
import { SelfieCamera } from '@/components/SelfieCamera';
import { GeofenceBadge, AttendanceStatusBadge, Badge } from '@/components/Badge';
import { evaluateGeofence } from '@/lib/geofence';
import { getTodayDate } from '@/lib/cycles';
import {
  enqueueOfflinePunch,
  getOfflinePunchQueue,
  removeOfflinePunch,
  type QueuedPunch,
} from '@/lib/client-utils';
import { DEFAULT_SHIFT_TIMINGS, type AttendanceRecord, type OtWindow, type ShiftCode, type Site } from '@/lib/types';

function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export default function OperatorPunchPage() {
  const [site, setSite] = useState<Site | null>(null);
  const [otWindowToday, setOtWindowToday] = useState<OtWindow | null>(null);
  const [shiftCode, setShiftCode] = useState<ShiftCode>('A');
  const [otHours, setOtHours] = useState<number>(4);
  const [selfieDataUrl, setSelfieDataUrl] = useState<string | null>(null);

  const [coords, setCoords] = useState<{ lat: number; lon: number; acc: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err' | 'warn'; text: string } | null>(null);
  const [recentPunches, setRecentPunches] = useState<AttendanceRecord[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<QueuedPunch[]>([]);

  const today = getTodayDate();

  const loadData = useCallback(async () => {
    try {
      const [sRes, aRes, oRes] = await Promise.all([
        fetch('/api/sites'),
        fetch('/api/attendance?limit=10'),
        fetch(`/api/ot-windows?date=${today}`),
      ]);
      if (sRes.ok) {
        const sData = await sRes.json();
        setSite(sData.sites?.[0] ?? null);
      }
      if (aRes.ok) {
        const aData = await aRes.json();
        setRecentPunches(aData.records ?? []);
      }
      if (oRes.ok) {
        const oData = await oRes.json();
        const wins: OtWindow[] = oData.windows ?? [];
        const matched = wins[0] ?? null;
        setOtWindowToday(matched);
        if (matched) {
          setOtHours(Math.min(4, matched.maxOtHours));
        } else {
          setShiftCode((prev) => (prev === 'OT' ? 'A' : prev));
        }
      }
    } catch {
      // Offline mode continues gracefully
    }
    setOfflineQueue(getOfflinePunchQueue());
  }, [today]);

  const fetchGps = useCallback(() => {
    setGpsStatus('loading');
    setGpsError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('error');
      setGpsError('GPS is not supported on this device.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          acc: Math.round(pos.coords.accuracy),
        });
        setGpsStatus('ready');
      },
      (err) => {
        setGpsStatus('error');
        setGpsError(
          err.code === 1
            ? 'Location permission denied. Enable GPS for site verification.'
            : 'Unable to fetch GPS lock. You can still submit — it will be flagged for Supervisor review.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  }, []);

  useEffect(() => {
    loadData();
    fetchGps();
  }, [loadData, fetchGps]);

  const activeShiftRecord = recentPunches.find(
    (p) => !p.punchedOutAt && p.status !== 'rejected' && p.shiftDate === today
  );

  const timings = site?.shiftTimings ?? DEFAULT_SHIFT_TIMINGS;
  const availableShifts: Array<{ code: ShiftCode; label: string; desc: string; hours: string }> = [
    { code: 'A', label: 'Shift A', desc: 'Morning Shift', hours: `${timings.A.start} – ${timings.A.end}` },
    { code: 'B', label: 'Shift B', desc: 'Afternoon Shift', hours: `${timings.B.start} – ${timings.B.end}` },
    { code: 'C', label: 'Shift C', desc: 'Night Shift', hours: `${timings.C.start} – ${timings.C.end}` },
  ];

  // Show OT ONLY when Admin explicitly enabled OT for this site & date
  if (otWindowToday) {
    availableShifts.push({
      code: 'OT',
      label: 'OT Shift',
      desc: `Approved up to ${otWindowToday.maxOtHours}h`,
      hours: `${timings.OT.start} – ${timings.OT.end}`,
    });
  }

  const geofenceEval =
    coords && site
      ? evaluateGeofence(coords.lat, coords.lon, site.latitude, site.longitude, site.radiusMeters)
      : null;

  const syncOfflineQueue = async () => {
    const queue = getOfflinePunchQueue();
    if (queue.length === 0) return;
    let synced = 0;
    for (const item of queue) {
      try {
        const res = await fetch('/api/attendance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...item, offlineQueued: true }),
        });
        if (res.ok) {
          removeOfflinePunch(item.localId);
          synced += 1;
        }
      } catch {
        break;
      }
    }
    setOfflineQueue(getOfflinePunchQueue());
    if (synced > 0) {
      setMessage({ type: 'ok', text: `Synced ${synced} offline punch(es) successfully.` });
      loadData();
    }
  };

  const handlePunchIn = async () => {
    setMessage(null);
    if (!selfieDataUrl) {
      setMessage({ type: 'err', text: 'Please capture a live selfie before punching in.' });
      return;
    }

    setSubmitting(true);
    const payload = {
      shiftDate: today,
      shiftCode,
      otHours: shiftCode === 'OT' ? otHours : 0,
      latitude: coords?.lat ?? null,
      longitude: coords?.lon ?? null,
      selfieDataUrl,
    };

    try {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: 'err', text: data.error || 'Could not submit punch in.' });
        return;
      }
      setSelfieDataUrl(null);
      setMessage({
        type: 'ok',
        text: `Punched In for Shift ${shiftCode}. Remember to Punch Out with a live selfie when your shift ends.`,
      });
      loadData();
    } catch {
      const queuedItem: QueuedPunch = {
        localId: `q-${Date.now()}`,
        shiftDate: payload.shiftDate,
        shiftCode: payload.shiftCode,
        otHours: payload.otHours,
        latitude: payload.latitude,
        longitude: payload.longitude,
        selfieDataUrl: payload.selfieDataUrl,
        queuedAt: new Date().toISOString(),
      };
      enqueueOfflinePunch(queuedItem);
      setOfflineQueue(getOfflinePunchQueue());
      setSelfieDataUrl(null);
      setMessage({
        type: 'warn',
        text: 'No internet detected. Punch In saved offline — tap Sync Now once network returns.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePunchOut = async () => {
    if (!activeShiftRecord) return;
    setMessage(null);
    if (!selfieDataUrl) {
      setMessage({ type: 'err', text: 'Please capture a live selfie before punching out.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/attendance/punch-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attendanceId: activeShiftRecord.id,
          latitude: coords?.lat ?? null,
          longitude: coords?.lon ?? null,
          selfieDataUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: 'err', text: data.error || 'Could not submit punch out.' });
        return;
      }
      setSelfieDataUrl(null);
      const hrs = data.record?.workedHours != null ? `${data.record.workedHours} hrs` : 'logged';
      setMessage({
        type: 'ok',
        text: `Punched Out of Shift ${activeShiftRecord.shiftCode} successfully (${hrs} worked).`,
      });
      loadData();
    } catch {
      setMessage({ type: 'err', text: 'Network error during Punch Out. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Assigned Site Banner */}
      <div className="rounded-2xl bg-slate-900 text-white p-4 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amber-400">Assigned Site</p>
            <h2 className="text-xl font-bold mt-0.5">{site ? site.name : 'Loading...'}</h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {site ? `${site.address} • Geofence ${site.radiusMeters}m` : ''}
            </p>
          </div>
          <div className="rounded-xl bg-slate-800 px-3 py-1.5 text-center shrink-0">
            <p className="text-[10px] text-slate-400 font-semibold">TODAY</p>
            <p className="text-xs font-bold tabular-nums">{today.slice(5)}</p>
          </div>
        </div>
      </div>

      {/* Offline Queue Banner */}
      {offlineQueue.length > 0 && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-3.5">
          <div className="flex items-center gap-2 text-amber-900">
            <WifiOff className="h-5 w-5 shrink-0" />
            <div>
              <p className="text-xs font-bold">{offlineQueue.length} Offline Punch(es) Queued</p>
              <p className="text-xs text-amber-800">Waiting to upload to server</p>
            </div>
          </div>
          <button
            onClick={syncOfflineQueue}
            className="rounded-full frost-btn-primary px-4 py-2 text-xs font-bold"
          >
            Sync Now
          </button>
        </div>
      )}

      {/* Active Clocked-In Card (Punch Out Mode) vs Shift Picker (Punch In Mode) */}
      {activeShiftRecord ? (
        <section className="rounded-2xl bg-[#d4f7e7] border border-[#aae9cc] p-4 space-y-2 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#066d42]">
              <LogIn className="h-4 w-4" /> Currently Clocked In
            </span>
            <Badge tone="green">Shift {activeShiftRecord.shiftCode}</Badge>
          </div>
          <p className="text-lg font-bold text-navy-900 tabular-nums">
            Started at {formatTime(activeShiftRecord.punchedAt)}
          </p>
          <p className="text-xs text-[#066d42]">
            Capture a live selfie & verify GPS below, then tap <strong>Punch Out</strong> to end your shift.
          </p>
        </section>
      ) : (
        <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-navy-900">1. Select Shift</h3>
            {!otWindowToday && (
              <span className="text-xs font-medium text-[#4f6280]">OT not scheduled today</span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {availableShifts.map((s) => {
              const active = shiftCode === s.code;
              return (
                <button
                  key={s.code}
                  type="button"
                  onClick={() => setShiftCode(s.code)}
                  className={`min-h-[84px] rounded-2xl border-2 p-3.5 text-left transition active:scale-[0.98] space-y-1 ${
                    active
                      ? 'border-amber-500 bg-amber-50 shadow-sm'
                      : 'border-[#dce7fa] bg-white/70 hover:border-[#b9cff4]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-base font-bold text-navy-900">{s.label}</span>
                    {active && <CheckCircle2 className="h-5 w-5 text-[#2563eb] shrink-0" />}
                  </div>
                  <p className="text-xs font-semibold text-navy-800 leading-snug">{s.desc}</p>
                  <p className="text-xs text-[#4f6280] leading-none pt-0.5 tabular-nums">{s.hours}</p>
                </button>
              );
            })}
          </div>

          {shiftCode === 'OT' && otWindowToday && (
            <div className="pt-1 flex items-center justify-between rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2.5">
              <label className="text-xs font-bold text-sky-900">
                OT Hours (Max {otWindowToday.maxOtHours}h)
              </label>
              <select
                value={otHours}
                onChange={(e) => setOtHours(Number(e.target.value))}
                className="rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-sm font-bold text-navy-900"
              >
                {[2, 4, 6, 8, 10, 12]
                  .filter((h) => h <= otWindowToday.maxOtHours)
                  .map((h) => (
                    <option key={h} value={h}>
                      {h} hrs
                    </option>
                  ))}
              </select>
            </div>
          )}
        </section>
      )}

      {/* GPS Geofence Check */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-navy-900">
            {activeShiftRecord ? '1. Exit Location' : '2. Site Location'}
          </h3>
          <button
            type="button"
            onClick={fetchGps}
            className="inline-flex items-center gap-1 rounded-full border border-[#cfe0fa] bg-white px-3 py-1.5 text-xs font-bold text-[#1d4ed8]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${gpsStatus === 'loading' ? 'animate-spin' : ''}`} />
            Refresh GPS
          </button>
        </div>

        {gpsStatus === 'loading' && (
          <div className="flex items-center gap-2 rounded-xl bg-slate-100 p-3 text-xs font-semibold text-slate-700">
            <MapPin className="h-4 w-4 animate-pulse text-[#2563eb]" />
            Checking live GPS coordinates...
          </div>
        )}

        {gpsStatus === 'ready' && geofenceEval && (
          <div
            className={`rounded-xl border p-3 space-y-1.5 ${
              geofenceEval.status === 'inside'
                ? 'bg-emerald-50 border-emerald-300'
                : 'bg-amber-50 border-amber-300'
            }`}
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <GeofenceBadge status={geofenceEval.status} distanceMeters={geofenceEval.distanceMeters} />
              <span className="text-xs font-semibold text-[#4f6280] tabular-nums">
                ±{coords?.acc}m accuracy
              </span>
            </div>
            <p className="text-xs font-medium text-slate-700">
              {geofenceEval.status === 'inside'
                ? 'You are inside your assigned site boundary.'
                : 'Warning: You appear outside the site geofence. You can still submit — it will be flagged for Supervisor review.'}
            </p>
          </div>
        )}

        {gpsStatus === 'error' && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
            <div>
              <p className="font-bold">GPS Unavailable</p>
              <p className="mt-0.5">{gpsError}</p>
            </div>
          </div>
        )}
      </section>

      {/* Live Selfie Capture (Required for BOTH Punch In & Punch Out; compressed ~25KB; auto-deleted after 7 days) */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-navy-900">
            {activeShiftRecord ? '2. Live Punch-Out Selfie' : '3. Live Punch-In Selfie'}
          </h3>
          <span className="text-xs font-medium text-[#4f6280]">Auto-deleted after 7 days</span>
        </div>
        <SelfieCamera capturedDataUrl={selfieDataUrl} onCapture={setSelfieDataUrl} />
      </section>

      {message && (
        <div
          className={`rounded-2xl border p-3.5 text-xs font-bold ${
            message.type === 'ok'
              ? 'bg-[#d4f7e7] border-[#aae9cc] text-[#066d42]'
              : message.type === 'warn'
                ? 'bg-[#fef1cf] border-[#f9db92] text-[#924f00]'
                : 'bg-[#ffe0e3] border-[#ffc0c8] text-[#b91c3c]'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Primary Action Button: Punch In OR Punch Out */}
      {activeShiftRecord ? (
        <button
          type="button"
          disabled={submitting}
          onClick={handlePunchOut}
          className="w-full min-h-[58px] inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#4f46e5] to-[#2563eb] text-white px-5 text-base font-bold shadow-frost-glow disabled:opacity-60 active:scale-[0.98] transition"
        >
          <LogOut className="h-5 w-5" />
          {submitting ? 'Punching Out...' : `Punch Out (End Shift ${activeShiftRecord.shiftCode})`}
        </button>
      ) : (
        <button
          type="button"
          disabled={submitting}
          onClick={handlePunchIn}
          className="w-full min-h-[58px] inline-flex items-center justify-center gap-2 rounded-full frost-btn-primary px-5 text-base font-bold disabled:opacity-60"
        >
          <Send className="h-5 w-5" />
          {submitting ? 'Submitting...' : `Punch In (Start Shift ${shiftCode})`}
        </button>
      )}

      {/* Recent Punches Snapshot */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-2.5">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-[#4f6280]" />
          <h3 className="text-sm font-bold text-navy-900">Recent Shifts</h3>
        </div>
        {recentPunches.length === 0 ? (
          <p className="text-xs text-[#4f6280] py-2">No punches recorded yet.</p>
        ) : (
          <div className="divide-y divide-[#e2ecfc]">
            {recentPunches.slice(0, 6).map((p) => (
              <div key={p.id} className="py-3.5 flex items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-sm font-bold text-navy-900 tabular-nums leading-snug">
                    {p.shiftDate} • Shift {p.shiftCode}
                    {p.shiftCode === 'OT' ? ` (${p.otHours}h)` : ''}
                  </p>
                  <p className="text-xs font-medium text-[#4f6280] tabular-nums">
                    In: {formatTime(p.punchedAt)} • Out: {p.punchedOutAt ? formatTime(p.punchedOutAt) : 'Active'}
                    {p.workedHours != null ? ` • ${p.workedHours}h` : ''}
                  </p>
                  <GeofenceBadge status={p.geofenceStatus} distanceMeters={p.distanceMeters} />
                </div>
                <AttendanceStatusBadge status={p.status} />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
