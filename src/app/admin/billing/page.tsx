'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Receipt } from 'lucide-react';
import { Badge } from '@/components/Badge';
import { formatINR } from '@/lib/client-utils';
import { getCurrentMonth, getTodayDate } from '@/lib/cycles';
import type { BillingStatusValue, OperatingCalendarPhase, SiteBillingStatus } from '@/lib/types';

const NEXT_STATUS: Record<BillingStatusValue, BillingStatusValue> = {
  Pending: 'In Progress',
  'In Progress': 'Done',
  Done: 'Pending',
};

const PILL_CLS: Record<BillingStatusValue, string> = {
  Pending: 'bg-slate-200 text-slate-800 border-slate-300 hover:bg-slate-300',
  'In Progress': 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200',
  Done: 'bg-emerald-100 text-emerald-900 border-emerald-300 hover:bg-emerald-200',
};

const ACCENT_CLS: Record<string, string> = {
  skyline: 'border-l-sky-500',
  amber: 'border-l-amber-500',
  emerald: 'border-l-emerald-500',
  rose: 'border-l-rose-500',
  violet: 'border-l-violet-500',
};

export default function AdminBillingPage() {
  const [month, setMonth] = useState(getCurrentMonth());
  const [items, setItems] = useState<SiteBillingStatus[]>([]);
  const [phases, setPhases] = useState<OperatingCalendarPhase[]>([]);
  const [loading, setLoading] = useState(true);
  const currentDay = Number(getTodayDate().slice(8, 10));

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/billing?month=${month}`);
    if (res.ok) {
      const data = await res.json();
      setItems(data.items ?? []);
      setPhases(data.calendarPhases ?? []);
    }
    setLoading(false);
  }, [month]);

  useEffect(() => {
    load();
  }, [load]);

  const cycleField = async (
    item: SiteBillingStatus,
    field:
      | 'attendanceLocked'
      | 'invoiceSubmitted'
      | 'paymentReceived'
      | 'payrollReleased'
      | 'pfFiled'
      | 'esiFiled'
  ) => {
    const nextVal = NEXT_STATUS[item[field]];
    setItems((prev) =>
      prev.map((x) => (x.siteId === item.siteId ? { ...x, [field]: nextVal } : x))
    );
    await fetch('/api/billing', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ siteId: item.siteId, month, [field]: nextVal }),
    });
  };

  const totalBilled = items.reduce((s, i) => s + i.invoiceAmount, 0);
  const totalReceived = items
    .filter((i) => i.paymentReceived === 'Done')
    .reduce((s, i) => s + i.invoiceAmount, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl bg-slate-900 text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400">
            <Receipt className="h-4 w-4" /> Company Billing & Ops Tracker
          </p>
          <p className="text-2xl font-black tabular-nums mt-1">
            {formatINR(totalReceived)}{' '}
            <span className="text-sm font-semibold text-slate-300">/ {formatINR(totalBilled)} received</span>
          </p>
          <p className="text-xs text-slate-400 mt-0.5">
            Tap any status pill to cycle: Pending → In Progress → Done
          </p>
        </div>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="min-h-[42px] rounded-xl bg-slate-800 border border-slate-700 px-3 text-xs font-bold text-white"
        />
      </div>

      {/* Site-wise Billing Matrix */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-[10px] font-extrabold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Client Site</th>
                <th className="px-3 py-3 text-right">Est. Invoice</th>
                <th className="px-2 py-3 text-center">Attendance Locked</th>
                <th className="px-2 py-3 text-center">Invoice Submitted</th>
                <th className="px-2 py-3 text-center">Payment Received</th>
                <th className="px-2 py-3 text-center">Payroll Released</th>
                <th className="px-2 py-3 text-center">PF Filed</th>
                <th className="px-2 py-3 text-center">ESI Filed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    Loading site billing tracker...
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.siteId} className="hover:bg-slate-50">
                    <td className="px-4 py-3.5">
                      <p className="font-extrabold text-slate-900">{item.siteName}</p>
                      <Badge tone={item.billingCycle === 'anatatech' ? 'violet' : 'blue'} className="mt-0.5">
                        {item.billingCycle === 'anatatech' ? '16th–15th' : '1st–End'}
                      </Badge>
                    </td>
                    <td className="px-3 py-3.5 text-right whitespace-nowrap">
                      <p className="font-black text-slate-900 tabular-nums">{formatINR(item.invoiceAmount)}</p>
                      <p className="text-[10px] text-slate-500 font-mono">{item.invoiceNumber || 'Not invoiced'}</p>
                    </td>
                    {(
                      [
                        'attendanceLocked',
                        'invoiceSubmitted',
                        'paymentReceived',
                        'payrollReleased',
                        'pfFiled',
                        'esiFiled',
                      ] as const
                    ).map((field) => (
                      <td key={field} className="px-2 py-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => cycleField(item, field)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition whitespace-nowrap ${PILL_CLS[item[field]]}`}
                        >
                          {item[field]}
                        </button>
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Monthly Master Operating Calendar */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-5 w-5 text-slate-800" />
          <h2 className="text-base font-black text-slate-900">
            Monthly Master Operating Calendar
          </h2>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {phases.map((p) => {
            const active = currentDay >= p.startDay && currentDay <= p.endDay;
            return (
              <div
                key={p.dayRange}
                className={`rounded-2xl bg-white border border-l-4 p-4 shadow-sm space-y-2 ${
                  ACCENT_CLS[p.accent] || 'border-l-slate-500'
                } ${active ? 'ring-2 ring-amber-400 border-amber-300' : 'border-slate-200'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-900 bg-slate-100 px-2.5 py-0.5 rounded-full">
                    {p.dayRange}
                  </span>
                  {active && <Badge tone="amber">Active Today</Badge>}
                </div>
                <h3 className="text-sm font-black text-slate-900 leading-snug">{p.title}</h3>
                <p className="text-[11px] font-semibold text-slate-500">{p.scope}</p>
                <ul className="space-y-1 pt-1 border-t border-slate-100">
                  {p.tasks.map((t) => (
                    <li key={t} className="text-[11px] text-slate-700 leading-snug flex gap-1.5">
                      <span className="text-amber-600 font-black">•</span>
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
