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
} from 'lucide-react';
import { SelfieCamera } from '@/components/SelfieCamera';
import { GeofenceBadge, AttendanceStatusBadge } from '@/components/Badge';
import { evaluateGeofence } from '@/lib/geofence';
import { getTodayDate } from '@/lib/cycles';
import {
  enqueueOfflinePunch,
  getOfflinePunchQueue,
  removeOfflinePunch,
  type QueuedPunch,
} from '@/lib/client-utils';
import type { AttendanceRecord, ShiftCode, Site } from '@/lib/types';

const SHIFTS: Array<{ code: ShiftCode; label: string; telugu: string; hours: string }> = [
  { code: 'A', label: 'Shift A', telugu: 'ఉదయం షిఫ్ట్', hours: '06:00 – 14:00' },
  { code: 'B', label: 'Shift B', telugu: 'మధ్యాహ్నం షిఫ్ట్', hours: '14:00 – 22:00' },
  { code: 'C', label: 'Shift C', telugu: 'రాత్రి షిఫ్ట్', hours: '22:00 – 06:00' },
  { code: 'OT', label: 'OT Shift', telugu: 'ఓవర్‌టైమ్ (OT)', hours: 'Extra Hours' },
];

export default function OperatorPunchPage() {
  const [site, setSite] = useState<Site | null>(null);
  const [shiftCode, setShiftCode] = useState<ShiftCode>('A');
  const [otHours, setOtHours] = useState<number>(8);
  const [selfieDataUrl, setSelfieDataUrl] = useState<string | null>(null);

  const [coords, setCoords] = useState<{ lat: number; lon: number; acc: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err' | 'warn'; text: string } | null>(null);
  const [recentPunches, setRecentPunches] = useState<AttendanceRecord[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<QueuedPunch[]>([]);

  const loadData = useCallback(async () => {
    try {
      const [sRes, aRes] = await Promise.all([
        fetch('/api/sites'),
        fetch('/api/attendance?limit=5'),
      ]);
      if (sRes.ok) {
        const sData = await sRes.json();
        setSite(sData.sites?.[0] ?? null);
      }
      if (aRes.ok) {
        const aData = await aRes.json();
        setRecentPunches(aData.records ?? []);
      }
    } catch {
      // Offline mode continues gracefully
    }
    setOfflineQueue(getOfflinePunchQueue());
  }, []);

  const fetchGps = useCallback(() => {
    setGpsStatus('loading');
    setGpsError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('error');
      setGpsError('GPS not supported on this device.');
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
      setMessage({ type: 'ok', text: `Synced ${synced} offline punch(es) successfully!` });
      loadData();
    }
  };

  const handleSubmit = async () => {
    setMessage(null);
    if (!selfieDataUrl) {
      setMessage({
        type: 'err',
        text: 'Please take a live selfie first (దయచేసి ముందుగా లైవ్ సెల్ఫీ తీయండి).',
      });
      return;
    }

    setSubmitting(true);
    const payload = {
      shiftDate: getTodayDate(),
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
        setMessage({ type: 'err', text: data.error || 'Could not submit attendance.' });
        setSubmitting(false);
        return;
      }
      setSelfieDataUrl(null);
      setMessage({
        type: 'ok',
        text: `Shift ${shiftCode} submitted! Status: Pending Supervisor Approval (సూపర్‌వైజర్ ఆమోదం కోసం పంపబడింది).`,
      });
      loadData();
    } catch {
      // Save locally for offline retry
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
        text: 'No internet! Punch saved offline on your phone. Tap Sync when network returns.',
      });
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
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
              Assigned Site (కేటాయించిన సైట్)
            </p>
            <h2 className="text-xl font-black mt-0.5">{site ? site.name : 'Loading...'}</h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {site ? `${site.address} • Geofence ${site.radiusMeters}m` : ''}
            </p>
          </div>
          <div className="rounded-xl bg-slate-800 px-3 py-1.5 text-center shrink-0">
            <p className="text-[10px] text-slate-400 font-semibold">TODAY</p>
            <p className="text-xs font-extrabold tabular-nums">{getTodayDate().slice(5)}</p>
          </div>
        </div>
      </div>

      {/* Offline Queue Banner */}
      {offlineQueue.length > 0 && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-3.5">
          <div className="flex items-center gap-2 text-amber-900">
            <WifiOff className="h-5 w-5 shrink-0" />
            <div>
              <p className="text-xs font-extrabold">{offlineQueue.length} Offline Punch(es) Queued</p>
              <p className="text-[11px] text-amber-800">Waiting to upload to server</p>
            </div>
          </div>
          <button
            onClick={syncOfflineQueue}
            className="rounded-xl bg-amber-500 px-3 py-2 text-xs font-extrabold text-slate-950"
          >
            Sync Now
          </button>
        </div>
      )}

      {/* Step 1: Select Shift */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900">
            1. Select Shift <span className="text-slate-500 font-semibold">(షిఫ్ట్ ఎంచుకోండి)</span>
          </h3>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {SHIFTS.map((s) => {
            const active = shiftCode === s.code;
            return (
              <button
                key={s.code}
                type="button"
                onClick={() => setShiftCode(s.code)}
                className={`min-h-[86px] rounded-2xl border-2 p-3.5 text-left transition active:scale-[0.98] space-y-1 ${
                  active
                    ? 'border-amber-500 bg-amber-50 shadow-sm'
                    : 'border-[#dce7fa] bg-white/70 hover:border-[#b9cff4]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-base font-bold text-navy-900">{s.label}</span>
                  {active && <CheckCircle2 className="h-5 w-5 text-[#2563eb] shrink-0" />}
                </div>
                <p className="text-xs font-semibold text-navy-800 leading-snug">{s.telugu}</p>
                <p className="text-xs text-[#4f6280] leading-none pt-0.5 tabular-nums">{s.hours}</p>
              </button>
            );
          })}
        </div>

        {shiftCode === 'OT' && (
          <div className="pt-1 flex items-center justify-between rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2.5">
            <label className="text-xs font-bold text-sky-900">OT Hours (ఓవర్‌టైమ్ గంటలు)</label>
            <select
              value={otHours}
              onChange={(e) => setOtHours(Number(e.target.value))}
              className="rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-900"
            >
              {[2, 4, 6, 8, 10, 12].map((h) => (
                <option key={h} value={h}>
                  {h} hrs
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {/* Step 2: Live GPS Geofence Check */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900">
            2. Site Location <span className="text-slate-500 font-semibold">(లొకేషన్)</span>
          </h3>
          <button
            type="button"
            onClick={fetchGps}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${gpsStatus === 'loading' ? 'animate-spin' : ''}`} />
            Refresh GPS
          </button>
        </div>

        {gpsStatus === 'loading' && (
          <div className="flex items-center gap-2 rounded-xl bg-slate-100 p-3 text-xs font-semibold text-slate-700">
            <MapPin className="h-4 w-4 animate-pulse text-sky-600" />
            Checking live GPS coordinates... (GPS లొకేషన్ చూస్తోంది)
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
              <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                ±{coords?.acc}m accuracy
              </span>
            </div>
            <p className="text-xs font-medium text-slate-700">
              {geofenceEval.status === 'inside'
                ? 'You are inside your assigned site boundary. (మీరు సైట్ లోపల ఉన్నారు)'
                : 'Warning: You appear outside the site geofence. You can still submit — it will be flagged for Supervisor review. (సైట్ బయట ఉన్నారు - సూపర్‌వైజర్ తనిఖీ చేస్తారు)'}
            </p>
          </div>
        )}

        {gpsStatus === 'error' && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
            <div>
              <p className="font-bold">Outside Geofence Warning (GPS unavailable)</p>
              <p className="mt-0.5">{gpsError}</p>
            </div>
          </div>
        )}
      </section>

      {/* Step 3: Live Selfie Capture (No Gallery Upload) */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
        <h3 className="text-sm font-extrabold text-slate-900">
          3. Live Selfie <span className="text-slate-500 font-semibold">(లైవ్ సెల్ఫీ)</span>
        </h3>
        <SelfieCamera capturedDataUrl={selfieDataUrl} onCapture={setSelfieDataUrl} />
      </section>

      {/* Feedback Message */}
      {message && (
        <div
          className={`rounded-2xl border p-3.5 text-xs font-bold ${
            message.type === 'ok'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : message.type === 'warn'
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Big Thumb-Friendly Submit Button */}
      <button
        type="button"
        disabled={submitting}
        onClick={handleSubmit}
        className="w-full min-h-[58px] inline-flex items-center justify-center gap-2 rounded-full frost-btn-primary px-5 text-base font-bold disabled:opacity-60"
      >
        <Send className="h-5 w-5" />
        {submitting
          ? 'Submitting...'
          : `Submit Shift ${shiftCode} Attendance (హాజరు సబ్మిట్ చేయండి)`}
      </button>

      {/* Recent Punches Snapshot */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-2.5">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-slate-500" />
          <h3 className="text-sm font-extrabold text-slate-900">Recent Punches (ఇటీవలి హాజరు)</h3>
        </div>
        {recentPunches.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">No punches recorded yet.</p>
        ) : (
            <div className="divide-y divide-[#e2ecfc]">
            {recentPunches.map((p) => (
              <div key={p.id} className="py-3.5 flex items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-sm font-bold text-navy-900 tabular-nums leading-snug">
                    {p.shiftDate} • Shift {p.shiftCode}
                    {p.shiftCode === 'OT' ? ` (${p.otHours}h)` : ''}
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
