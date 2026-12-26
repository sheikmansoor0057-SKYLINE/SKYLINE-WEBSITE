'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardList, Wrench, Send } from 'lucide-react';
import { Badge } from '@/components/Badge';
import { getTodayDate } from '@/lib/cycles';
import type { ShiftCode, ShiftNote, Site } from '@/lib/types';

export default function SupervisorNotesPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [notes, setNotes] = useState<ShiftNote[]>([]);
  const [siteId, setSiteId] = useState('');
  const [shiftCode, setShiftCode] = useState<ShiftCode>('A');
  const [running, setRunning] = useState(0);
  const [total, setTotal] = useState(0);
  const [breakdowns, setBreakdowns] = useState('');
  const [relievers, setRelievers] = useState('');
  const [generalNotes, setGeneralNotes] = useState('');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [sRes, nRes] = await Promise.all([fetch('/api/sites'), fetch('/api/shift-notes')]);
    if (sRes.ok) {
      const sd = await sRes.json();
      const sList: Site[] = sd.sites ?? [];
      setSites(sList);
      if (sList[0] && !siteId) {
        setSiteId(sList[0].id);
        setRunning(sList[0].forkliftCount);
        setTotal(sList[0].forkliftCount);
      }
    }
    if (nRes.ok) {
      const nd = await nRes.json();
      setNotes(nd.notes ?? []);
    }
  }, [siteId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSiteChange = (id: string) => {
    setSiteId(id);
    const s = sites.find((x) => x.id === id);
    if (s) {
      setTotal(s.forkliftCount);
      setRunning(s.forkliftCount);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    const res = await fetch('/api/shift-notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        siteId,
        noteDate: getTodayDate(),
        shiftCode,
        forkliftsRunning: running,
        forkliftsTotal: total,
        breakdowns,
        relievers,
        generalNotes,
      }),
    });
    if (res.ok) {
      setBreakdowns('');
      setRelievers('');
      setGeneralNotes('');
      setSavedMsg('Shift note logged successfully!');
      load();
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3.5">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-amber-600" />
          <h2 className="text-sm font-black text-slate-900">Log Shift Notes & Forklift Status</h2>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Site</label>
            <select
              value={siteId}
              onChange={(e) => handleSiteChange(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-[#d6e3f7] bg-white px-3 text-sm font-semibold"
            >
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Shift</label>
            <select
              value={shiftCode}
              onChange={(e) => setShiftCode(e.target.value as ShiftCode)}
              className="w-full min-h-[48px] rounded-xl border border-[#d6e3f7] bg-white px-3 text-sm font-semibold"
            >
              <option value="A">Shift A</option>
              <option value="B">Shift B</option>
              <option value="C">Shift C</option>
              <option value="OT">OT</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Forklifts Running</label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={running}
              onChange={(e) => setRunning(Number(e.target.value))}
              className="w-full min-h-[48px] rounded-xl border border-[#d6e3f7] px-3 text-sm font-bold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Total Forklifts</label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={total}
              onChange={(e) => setTotal(Number(e.target.value))}
              className="w-full min-h-[48px] rounded-xl border border-[#d6e3f7] px-3 text-sm font-bold tabular-nums"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Breakdowns</label>
          <input
            type="text"
            value={breakdowns}
            onChange={(e) => setBreakdowns(e.target.value)}
            placeholder="e.g., FL-07 hydraulic leak / None"
            className="w-full min-h-[48px] rounded-xl border border-[#d6e3f7] px-3.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Relievers Deployed</label>
          <input
            type="text"
            value={relievers}
            onChange={(e) => setRelievers(e.target.value)}
            placeholder="e.g., 2 relievers from Shift A"
            className="w-full min-h-[48px] rounded-xl border border-[#d6e3f7] px-3.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">General Notes</label>
          <textarea
            rows={2}
            value={generalNotes}
            onChange={(e) => setGeneralNotes(e.target.value)}
            placeholder="Safety notes, client requests, extra OT needs..."
            className="w-full rounded-xl border border-slate-300 p-3 text-sm"
          />
        </div>

        {savedMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-300 p-2.5 text-xs font-bold text-emerald-900">
            {savedMsg}
          </div>
        )}

        <button
          type="submit"
          className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-black text-white hover:bg-slate-800 active:scale-[0.98]"
        >
          <Send className="h-4 w-4 text-amber-400" /> Save Shift Log
        </button>
      </form>

      <section className="space-y-2.5">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 px-1">
          Recent Shift Logs
        </h3>
        {notes.map((n) => (
          <div key={n.id} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-black text-slate-900">
                  {n.siteName} • Shift {n.shiftCode}
                </p>
                <p className="text-[11px] text-slate-500">
                  {n.noteDate} • By {n.createdByName || 'Supervisor'}
                </p>
              </div>
              <Badge tone={n.forkliftsRunning < n.forkliftsTotal ? 'amber' : 'green'}>
                <Wrench className="h-3 w-3" /> {n.forkliftsRunning}/{n.forkliftsTotal} Running
              </Badge>
            </div>
            {n.breakdowns && (
              <p className="text-xs text-slate-700">
                <strong className="text-rose-700">Breakdowns:</strong> {n.breakdowns}
              </p>
            )}
            {n.relievers && (
              <p className="text-xs text-slate-700">
                <strong className="text-sky-800">Relievers:</strong> {n.relievers}
              </p>
            )}
            {n.generalNotes && <p className="text-xs text-slate-600">{n.generalNotes}</p>}
          </div>
        ))}
      </section>
    </div>
  );
}
