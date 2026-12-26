'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Banknote, Save } from 'lucide-react';
import { Badge } from '@/components/Badge';
import { formatINR } from '@/lib/client-utils';
import { getCurrentMonth } from '@/lib/cycles';
import type { CycleType, PayrollRunSummary } from '@/lib/types';

export default function AdminPayrollPage() {
  const [month, setMonth] = useState(getCurrentMonth());
  const [cycle, setCycle] = useState<CycleType>('standard');
  const [summary, setSummary] = useState<PayrollRunSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [dedEdits, setDedEdits] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/payroll?month=${month}&cycle=${cycle}`);
    if (res.ok) {
      const data = await res.json();
      setSummary(data.summary);
      const map: Record<string, string> = {};
      for (const r of data.summary?.rows ?? []) {
        map[r.employeeId] = String(r.advanceDeduction);
      }
      setDedEdits(map);
    }
    setLoading(false);
  }, [month, cycle]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveDeduction = async (employeeId: string) => {
    const val = Math.max(0, Math.round(Number(dedEdits[employeeId] || 0)));
    const res = await fetch('/api/payroll/deduction', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId, month, cycle, advanceDeduction: val }),
    });
    if (res.ok) {
      setToast(`Saved advance EMI deduction (${formatINR(val)}) and recalculated net pay.`);
      load();
    }
  };

  return (
    <div className="space-y-5">
      {/* Strictly Separated Dual-Cycle Switcher */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setCycle('standard')}
            className={`rounded-full px-5 py-2.5 text-xs font-bold border transition ${
              cycle === 'standard'
                ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                : 'bg-white/80 text-[#526787] border-[#dce7fa] hover:bg-white'
            }`}
          >
            Standard Cycle (1st – End) • 6 Sites
          </button>
          <button
            onClick={() => setCycle('anatatech')}
            className={`rounded-full px-5 py-2.5 text-xs font-bold border transition ${
              cycle === 'anatatech'
                ? 'bg-violet-800 text-white border-violet-800 shadow-sm'
                : 'bg-white/80 text-[#526787] border-[#dce7fa] hover:bg-white'
            }`}
          >
            Anatatech Cycle (16th – 15th) • Separate
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-300 px-3 text-xs font-bold text-slate-900"
          />
          <a
            href={`/api/payroll/export?month=${month}&cycle=${cycle}&format=csv`}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-black text-white hover:bg-emerald-500"
          >
            <Download className="h-3.5 w-3.5" /> Bank Payout CSV
          </a>
          <a
            href={`/api/payroll/export?month=${month}&cycle=${cycle}&format=xlsx`}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-sky-700 px-3.5 text-xs font-black text-white hover:bg-sky-600"
          >
            <Download className="h-3.5 w-3.5" /> Bank Payout XLSX
          </a>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-4 py-2.5 text-xs font-bold text-emerald-900">
          {toast}
        </div>
      )}

      {/* Cycle Summary KPIs */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <Stat label="Cycle Window" val={`${summary.periodStart} → ${summary.periodEnd}`} sub={`${summary.employeeCount} Employees`} />
          <Stat label="Gross Wages" val={formatINR(summary.totalGrossWages)} sub={`EPF Ceiling ${formatINR(summary.epfWageCeiling)}`} />
          <Stat label="Employee PF + ESI" val={formatINR(summary.totalEeEpf + summary.totalEeEsi)} sub={`PF ${formatINR(summary.totalEeEpf)} • ESI ${formatINR(summary.totalEeEsi)}`} />
          <Stat label="Advances Deducted" val={formatINR(summary.totalAdvanceDeduction)} sub="Editable EMI per employee" />
          <Stat label="Net Bank Payout" val={formatINR(summary.totalNetPayable)} sub="After PF, ESI & EMI" highlight />
        </div>
      )}

      {/* Payroll Calculation Table */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Banknote className="h-4 w-4 text-emerald-700" />
            <h3 className="text-sm font-black text-slate-900">
              {cycle === 'anatatech' ? 'Anatatech Cycle Payroll (16th–15th)' : 'Standard Cycle Payroll (1st–End)'}
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            Paid Days capped at 26 • Excess shifts auto-bucketed into Incentive Days
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-[10px] font-extrabold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Employee / Site</th>
                <th className="px-2 py-3 text-right">Shifts</th>
                <th className="px-2 py-3 text-right">Paid</th>
                <th className="px-2 py-3 text-right">Incen.</th>
                <th className="px-2 py-3 text-right">OT (h)</th>
                <th className="px-2 py-3 text-right">NCP</th>
                <th className="px-3 py-3 text-right">Gross</th>
                <th className="px-2 py-3 text-right">EE PF</th>
                <th className="px-2 py-3 text-right">EE ESI</th>
                <th className="px-3 py-3 text-right">Pending Adv / EMI</th>
                <th className="px-4 py-3 text-right">Net Payable</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading || !summary ? (
                <tr>
                  <td colSpan={11} className="px-4 py-8 text-center text-slate-500">
                    Computing dual-cycle payroll...
                  </td>
                </tr>
              ) : (
                summary.rows.map((r) => (
                  <tr key={r.employeeId} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-extrabold text-slate-900">{r.fullName}</span>
                        {r.isAge58Plus && <Badge tone="violet">58+</Badge>}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {r.empCode} • {r.siteName}
                      </p>
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums font-semibold">{r.approvedRegularShifts}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums font-bold text-slate-900">{r.paidDays}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">
                      {r.incentiveDays > 0 ? <Badge tone="green">+{r.incentiveDays}</Badge> : '0'}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-sky-800 font-semibold">{r.otHours}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-amber-800 font-semibold">{r.ncpDays}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-bold text-slate-900">{formatINR(r.grossWages)}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-slate-700">{formatINR(r.eeEpf)}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-slate-700">{formatINR(r.eeEsi)}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {r.pendingAdvance > 0 ? (
                        <div className="inline-flex items-center gap-1 justify-end">
                          <span className="text-[10px] font-bold text-rose-700">Bal {formatINR(r.pendingAdvance)}</span>
                          <input
                            type="number"
                            min={0}
                            max={r.pendingAdvance}
                            value={dedEdits[r.employeeId] ?? '0'}
                            onChange={(e) =>
                              setDedEdits((prev) => ({ ...prev, [r.employeeId]: e.target.value }))
                            }
                            className="w-16 rounded border border-slate-300 px-1.5 py-0.5 text-xs text-right tabular-nums"
                          />
                          <button
                            onClick={() => handleSaveDeduction(r.employeeId)}
                            className="rounded bg-slate-900 p-1 text-amber-400 hover:bg-slate-800"
                            title="Save EMI Deduction"
                          >
                            <Save className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-black text-emerald-800 tabular-nums">
                      {formatINR(r.netPayable)}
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

function Stat({ label, val, sub, highlight = false }: { label: string; val: string; sub: string; highlight?: boolean }) {
  return (
    <div className={`rounded-2xl border p-4 shadow-sm ${highlight ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-200'}`}>
      <p className={`text-[10px] font-bold uppercase tracking-wider ${highlight ? 'text-amber-400' : 'text-slate-500'}`}>{label}</p>
      <p className={`text-sm sm:text-base font-black tabular-nums mt-1 ${highlight ? 'text-white' : 'text-slate-900'}`}>{val}</p>
      <p className={`text-[11px] mt-0.5 ${highlight ? 'text-slate-300' : 'text-slate-500'}`}>{sub}</p>
    </div>
  );
}
