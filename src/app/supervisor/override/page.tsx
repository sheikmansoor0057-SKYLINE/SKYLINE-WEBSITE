'use client';

import React, { useEffect, useState } from 'react';
import { ShieldAlert, CheckCircle2 } from 'lucide-react';
import { getTodayDate } from '@/lib/cycles';
import type { ShiftCode } from '@/lib/types';

interface RosterEmp {
  id: string;
  empCode: string;
  fullName: string;
  siteId: string;
  siteName: string;
  status: string;
}

const REASON_TAGS = [
  'Low Battery',
  'No Network',
  'Camera Issue',
  'Phone Dead / Offline',
  'Gate Rush Reliever',
];

export default function SupervisorOverridePage() {
  const [employees, setEmployees] = useState<RosterEmp[]>([]);
  const [employeeId, setEmployeeId] = useState('');
  const [shiftDate, setShiftDate] = useState(getTodayDate());
  const [shiftCode, setShiftCode] = useState<ShiftCode>('A');
  const [otHours, setOtHours] = useState(8);
  const [reasonTag, setReasonTag] = useState('Low Battery');
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    fetch('/api/employees?role=operator&status=Active')
      .then((r) => r.json())
      .then((d) => {
        const list = d.employees ?? [];
        setEmployees(list);
        if (list[0]) setEmployeeId(list[0].id);
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (!employeeId) return;
    setSubmitting(true);
    try {
      const emp = employees.find((x) => x.id === employeeId);
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isSupervisorOverride: true,
          employeeId,
          siteId: emp?.siteId,
          shiftDate,
          shiftCode,
          otHours: shiftCode === 'OT' ? otHours : 0,
          overrideReason: reasonTag,
          autoApprove: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: 'err', text: data.error || 'Could not log override.' });
      } else {
        setMsg({
          type: 'ok',
          text: `Logged Supervisor Override for ${data.record.employeeName} (Shift ${shiftCode}). Flagged for Admin audit.`,
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-violet-300 bg-violet-50 p-4 flex items-start gap-3">
        <ShieldAlert className="h-5 w-5 text-violet-700 shrink-0 mt-0.5" />
        <div>
          <h2 className="text-sm font-black text-violet-950">Manual Attendance Override</h2>
          <p className="text-xs text-violet-800 mt-0.5">
            Use only when an operator&apos;s phone is dead, offline, or damaged. Every entry is flagged
            as <strong>Supervisor Override</strong> for Chairman (Mansoor Sheik) audit visibility.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-4">
        <div>
          <label className="block text-xs font-extrabold text-slate-700 mb-1.5">Operator</label>
          <select
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
            className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
          >
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName} ({e.empCode} • {e.siteName})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-extrabold text-slate-700 mb-1.5">Shift Date</label>
            <input
              type="date"
              value={shiftDate}
              onChange={(e) => setShiftDate(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-[#d6e3f7] px-3 text-sm font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-extrabold text-slate-700 mb-1.5">Shift</label>
            <select
              value={shiftCode}
              onChange={(e) => setShiftCode(e.target.value as ShiftCode)}
              className="w-full min-h-[48px] rounded-xl border border-[#d6e3f7] bg-white px-3 text-sm font-semibold"
            >
              <option value="A">Shift A</option>
              <option value="B">Shift B</option>
              <option value="C">Shift C</option>
              <option value="OT">OT Shift</option>
            </select>
          </div>
        </div>

        {shiftCode === 'OT' && (
          <div>
            <label className="block text-xs font-extrabold text-slate-700 mb-1.5">OT Hours</label>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={12}
              value={otHours}
              onChange={(e) => setOtHours(Number(e.target.value))}
              className="w-full min-h-[48px] rounded-xl border border-[#d6e3f7] px-3 text-sm font-semibold tabular-nums"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
            Reason Tag (Required for Audit)
          </label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {REASON_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setReasonTag(tag)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold border ${
                  reasonTag === tag
                    ? 'bg-violet-700 text-white border-violet-700'
                    : 'bg-slate-50 text-slate-700 border-slate-300'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={reasonTag}
            onChange={(e) => setReasonTag(e.target.value)}
            required
            className="w-full min-h-[48px] rounded-xl border border-[#d6e3f7] px-3.5 text-sm"
            placeholder="Custom reason tag..."
          />
        </div>

        {msg && (
          <div
            className={`flex items-center gap-2 rounded-xl border p-3 text-xs font-bold ${
              msg.type === 'ok'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-rose-50 border-rose-300 text-rose-900'
            }`}
          >
            {msg.type === 'ok' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
            {msg.text}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-[54px] rounded-xl bg-violet-700 px-4 text-sm font-black text-white shadow hover:bg-violet-600 disabled:opacity-60 active:scale-[0.98] transition"
        >
          {submitting ? 'Saving...' : 'Mark Manual Override (Admin Audited)'}
        </button>
      </form>
    </div>
  );
}
