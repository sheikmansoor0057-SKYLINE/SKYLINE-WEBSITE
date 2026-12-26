'use client';

import React, { useEffect, useState } from 'react';
import { Wallet } from 'lucide-react';
import { Badge } from '@/components/Badge';
import { formatINR, formatShortDate } from '@/lib/client-utils';
import type { AdvanceRecord } from '@/lib/types';

export default function OperatorAdvancesPage() {
  const [advances, setAdvances] = useState<AdvanceRecord[]>([]);
  const [pendingBalance, setPendingBalance] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/advances')
      .then((r) => r.json())
      .then((d) => {
        setAdvances(d.advances ?? []);
        setPendingBalance(d.totalPendingBalance ?? 0);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-slate-900 text-white p-5 shadow-sm">
        <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase tracking-wider">
          <Wallet className="h-4 w-4" /> Pending Advance Balance
        </div>
        <p className="text-3xl font-black tabular-nums mt-1">{formatINR(pendingBalance)}</p>
        <p className="text-xs text-slate-300 mt-1">
          EMI deductions are finalized by Admin during monthly payroll.
        </p>
      </div>

      <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
        <h2 className="text-sm font-extrabold text-slate-900 mb-3">
          Salary Advances Taken (అడ్వాన్స్ వివరాలు)
        </h2>
        {loading ? (
          <p className="text-xs text-slate-500 py-4 text-center">Loading advances...</p>
        ) : advances.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">No salary advances recorded.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {advances.map((a) => (
              <div key={a.id} className="py-3 flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-extrabold text-slate-900 tabular-nums">
                    {formatINR(a.amount)}
                  </p>
                  <p className="text-xs font-medium text-slate-700">{a.reason}</p>
                  <p className="text-[11px] text-slate-500">
                    {formatShortDate(a.advanceDate)} • {a.mode} • By {a.approvedBy}
                  </p>
                </div>
                <Badge tone={a.status === 'Approved' ? 'green' : a.status === 'Rejected' ? 'red' : 'amber'}>
                  {a.status}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
