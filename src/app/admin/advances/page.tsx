'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Wallet, Check, X, Trash2 } from 'lucide-react';
import { Badge } from '@/components/Badge';
import { formatINR, formatShortDate } from '@/lib/client-utils';
import { getTodayDate } from '@/lib/cycles';
import type { AdvanceRecord, Employee, EmployeeAdvanceSummary } from '@/lib/types';

export default function AdminAdvancesPage() {
  const [advances, setAdvances] = useState<AdvanceRecord[]>([]);
  const [summaries, setSummaries] = useState<EmployeeAdvanceSummary[]>([]);
  const [totalPending, setTotalPending] = useState(0);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [showForm, setShowForm] = useState(false);

  const [employeeId, setEmployeeId] = useState('');
  const [amount, setAmount] = useState('2000');
  const [reason, setReason] = useState('');
  const [mode, setMode] = useState<'Cash' | 'UPI' | 'Bank'>('UPI');
  const [advanceDate, setAdvanceDate] = useState(getTodayDate());
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [aRes, eRes] = await Promise.all([fetch('/api/advances'), fetch('/api/employees')]);
    if (aRes.ok) {
      const d = await aRes.json();
      setAdvances(d.advances ?? []);
      setSummaries(d.summaries ?? []);
      setTotalPending(d.totalPendingBalance ?? 0);
    }
    if (eRes.ok) {
      const ed = await eRes.json();
      const list: Employee[] = ed.employees ?? [];
      setEmployees(list);
      if (list[0] && !employeeId) setEmployeeId(list[0].id);
    }
  }, [employeeId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await fetch('/api/advances', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employeeId,
        amount: Number(amount),
        reason,
        mode,
        advanceDate,
        status: 'Approved',
      }),
    });
    if (res.ok) {
      setReason('');
      setAmount('2000');
      setShowForm(false);
      setMsg('Advance recorded and added to employee pending balance.');
      load();
    }
  };

  const handleStatus = async (id: string, status: 'Approved' | 'Rejected') => {
    const res = await fetch(`/api/advances/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) load();
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/advances/${id}`, { method: 'DELETE' });
    if (res.ok) load();
  };

  return (
    <div className="space-y-5">
      {/* Header Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl bg-slate-900 text-white p-5 shadow-sm">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400">
            <Wallet className="h-4 w-4" /> Total Pending Advance Balance
          </p>
          <p className="text-3xl font-black tabular-nums mt-1">{formatINR(totalPending)}</p>
          <p className="text-xs text-slate-300 mt-0.5">
            {summaries.length} employee(s) currently hold recoverable advances
          </p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 text-xs font-black text-slate-950 hover:bg-amber-400"
        >
          <Plus className="h-4 w-4" /> Record New Advance
        </button>
      </div>

      {msg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-4 py-2.5 text-xs font-bold text-emerald-900">
          {msg}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleCreate} className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm grid sm:grid-cols-5 gap-3 items-end">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Employee</label>
            <select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} ({emp.empCode} • {emp.siteName})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Amount (₹)</label>
            <input
              type="number"
              inputMode="numeric"
              min={100}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full min-h-[46px] rounded-xl border border-[#d6e3f7] px-3 text-sm font-bold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Mode</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as 'Cash' | 'UPI' | 'Bank')}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
            >
              <option value="Cash">Cash</option>
              <option value="UPI">UPI</option>
              <option value="Bank">Bank Transfer</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Date</label>
            <input
              type="date"
              value={advanceDate}
              onChange={(e) => setAdvanceDate(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs font-semibold"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Reason</label>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Medical emergency, Festival advance..."
              className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs"
            />
          </div>
          <button type="submit" className="min-h-[42px] rounded-xl bg-emerald-600 px-4 text-xs font-black text-white hover:bg-emerald-500">
            Save Advance
          </button>
        </form>
      )}

      {/* Pending Balances per Employee */}
      <div className="grid lg:grid-cols-3 gap-5">
        <section className="lg:col-span-1 rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h3 className="text-sm font-black text-slate-900">Pending Balance by Employee</h3>
          </div>
          <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
            {summaries.map((s) => (
              <div key={s.employeeId} className="p-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 truncate">{s.employeeName}</p>
                  <p className="text-[11px] text-slate-500">
                    {s.empCode} • {s.siteName}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Taken {formatINR(s.totalApprovedAdvances)} • Recovered {formatINR(s.totalRecovered)}
                  </p>
                </div>
                <span className="text-sm font-black text-rose-700 tabular-nums shrink-0">
                  {formatINR(s.pendingBalance)}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Full Advance Ledger */}
        <section className="lg:col-span-2 rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h3 className="text-sm font-black text-slate-900">Advance Disbursement Ledger</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-left text-[11px] font-extrabold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Employee / Site</th>
                  <th className="px-3 py-2.5">Reason & Mode</th>
                  <th className="px-3 py-2.5 text-right">Amount</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {advances.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 whitespace-nowrap font-semibold text-slate-700 tabular-nums">
                      {formatShortDate(a.advanceDate)}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-bold text-slate-900">{a.employeeName}</p>
                      <p className="text-[11px] text-slate-500">
                        {a.empCode} • {a.siteName}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium text-slate-800">{a.reason}</p>
                      <p className="text-[11px] text-slate-500">
                        {a.mode} • By {a.approvedBy}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-right font-black text-slate-900 tabular-nums">
                      {formatINR(a.amount)}
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={a.status === 'Approved' ? 'green' : a.status === 'Rejected' ? 'red' : 'amber'}>
                        {a.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex gap-1">
                        {a.status === 'Pending' && (
                          <>
                            <button
                              onClick={() => handleStatus(a.id, 'Approved')}
                              className="rounded-lg bg-emerald-600 p-1.5 text-white"
                              title="Approve"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => handleStatus(a.id, 'Rejected')}
                              className="rounded-lg bg-rose-100 p-1.5 text-rose-700"
                              title="Reject"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => handleDelete(a.id)}
                          className="rounded-lg bg-slate-100 p-1.5 text-slate-500 hover:text-rose-700"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
