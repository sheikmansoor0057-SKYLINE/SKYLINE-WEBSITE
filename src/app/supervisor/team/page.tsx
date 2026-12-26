'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Phone, MapPin, Plus, UserMinus, RotateCcw, X } from 'lucide-react';
import { Badge } from '@/components/Badge';
import type { Site } from '@/lib/types';

interface SafeEmp {
  id: string;
  empCode: string;
  fullName: string;
  siteId: string;
  siteName: string;
  role: string;
  status: string;
  mobile: string;
  place: string;
}

export default function SupervisorTeamPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [employees, setEmployees] = useState<SafeEmp[]>([]);
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [place, setPlace] = useState('');
  const [siteId, setSiteId] = useState('');
  const [uan, setUan] = useState('');
  const [esiNo, setEsiNo] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [s, e] = await Promise.all([fetch('/api/sites'), fetch('/api/employees?role=operator')]);
    if (s.ok) {
      const sList: Site[] = (await s.json()).sites ?? [];
      setSites(sList);
      if (sList[0] && !siteId) setSiteId(sList[0].id);
    }
    if (e.ok) {
      setEmployees((await e.json()).employees ?? []);
    }
  }, [siteId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setToast(null);
    setSaving(true);
    try {
      const res = await fetch('/api/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, mobile, place, siteId, uan, esiNo, role: 'operator' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: 'err', text: data.error || 'Could not add operator' });
        return;
      }
      setShowAdd(false);
      setFullName('');
      setMobile('');
      setPlace('');
      setUan('');
      setEsiNo('');
      setToast({
        type: 'ok',
        text: `Added ${data.employee.fullName} (${data.employee.empCode}) to ${data.employee.siteName}.`,
      });
      load();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (emp: SafeEmp) => {
    setToast(null);
    const nextStatus = emp.status === 'Active' ? 'Exited' : 'Active';
    const res = await fetch(`/api/employees/${emp.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: nextStatus,
        exitReasonCode: nextStatus === 'Exited' ? '2' : undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setToast({ type: 'err', text: data.error || 'Could not update operator' });
      return;
    }
    setToast({
      type: 'ok',
      text:
        nextStatus === 'Exited'
          ? `Removed ${emp.fullName} from active roster (marked Exited to keep PF/ESI records intact).`
          : `Restored ${emp.fullName} to Active roster.`,
    });
    load();
  };

  const filtered = employees.filter(
    (e) =>
      e.fullName.toLowerCase().includes(search.toLowerCase()) ||
      e.empCode.toLowerCase().includes(search.toLowerCase()) ||
      e.siteName.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-2.5">
        {sites.map((s) => (
          <div key={s.id} className="rounded-2xl bg-slate-900 text-white p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-base font-bold truncate">{s.name}</p>
              <p className="text-xs text-slate-300 truncate">{s.address}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-xl font-bold text-amber-400 tabular-nums">{s.activeOperatorCount ?? 0}</p>
              <p className="text-xs text-slate-300">Active Ops</p>
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => setShowAdd(true)}
        className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 rounded-full frost-btn-primary text-sm font-bold"
      >
        <Plus className="h-5 w-5" /> Add New Operator
      </button>

      {toast && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs font-bold ${
            toast.type === 'ok'
              ? 'bg-[#d4f7e7] border-[#aae9cc] text-[#066d42]'
              : 'bg-[#ffe0e3] border-[#ffc0c8] text-[#b91c3c]'
          }`}
        >
          {toast.text}
        </div>
      )}

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search operator name or code..."
        className="w-full min-h-[48px] rounded-full border border-[#d6e3f7] bg-white px-4 text-sm font-medium"
      />

      <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-[#e2ecfc] shadow-sm">
        {filtered.map((emp) => (
          <div key={emp.id} className="p-4 flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-[15px] font-bold text-navy-900">{emp.fullName}</p>
                <Badge tone={emp.status === 'Active' ? 'green' : 'red'}>{emp.status}</Badge>
              </div>
              <p className="text-xs text-[#4f6280] tabular-nums">
                {emp.empCode} • {emp.siteName}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs text-[#4f6280]">
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Phone className="h-3.5 w-3.5" /> {emp.mobile || '—'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" /> {emp.place || '—'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleToggleStatus(emp)}
              className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-full border px-3 text-xs font-bold shrink-0 transition ${
                emp.status === 'Active'
                  ? 'bg-[#ffe0e3] border-[#ffc0c8] text-[#b91c3c]'
                  : 'bg-[#d4f7e7] border-[#aae9cc] text-[#066d42]'
              }`}
            >
              {emp.status === 'Active' ? (
                <>
                  <UserMinus className="h-3.5 w-3.5" /> Remove
                </>
              ) : (
                <>
                  <RotateCcw className="h-3.5 w-3.5" /> Restore
                </>
              )}
            </button>
          </div>
        ))}
      </div>

      {/* Add Operator Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden border border-[#dce7fa]">
            <div className="px-5 py-4 bg-gradient-to-r from-[#2b6ef2] to-[#3b82f6] text-white flex items-center justify-between">
              <h3 className="text-base font-bold">Add Operator to Your Site</h3>
              <button onClick={() => setShowAdd(false)} className="p-1 rounded-full hover:bg-white/20">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#4f6280] mb-1">Client Site</label>
                <select
                  value={siteId}
                  onChange={(e) => setSiteId(e.target.value)}
                  className="w-full min-h-[48px] rounded-xl border border-[#d6e3f7] bg-white px-3 text-sm font-semibold"
                >
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#4f6280] mb-1">Operator Full Name</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter full name"
                  className="w-full min-h-[48px] rounded-xl border border-[#d6e3f7] px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#4f6280] mb-1">Mobile</label>
                  <input
                    required
                    inputMode="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="10-digit mobile"
                    className="w-full min-h-[48px] rounded-xl border border-[#d6e3f7] px-3 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#4f6280] mb-1">Place</label>
                  <input
                    value={place}
                    onChange={(e) => setPlace(e.target.value)}
                    placeholder="e.g. Sri City"
                    className="w-full min-h-[48px] rounded-xl border border-[#d6e3f7] px-3 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#4f6280] mb-1">UAN (optional)</label>
                  <input
                    inputMode="numeric"
                    value={uan}
                    onChange={(e) => setUan(e.target.value)}
                    placeholder="12 digits"
                    className="w-full min-h-[48px] rounded-xl border border-[#d6e3f7] px-3 text-sm tabular-nums font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#4f6280] mb-1">ESI No (optional)</label>
                  <input
                    inputMode="numeric"
                    value={esiNo}
                    onChange={(e) => setEsiNo(e.target.value)}
                    placeholder="17 digits"
                    className="w-full min-h-[48px] rounded-xl border border-[#d6e3f7] px-3 text-sm tabular-nums font-mono"
                  />
                </div>
              </div>
              <p className="text-xs text-[#4f6280]">
                Salary structure & KYC verification can be completed later by Admin (Mansoor Sheik).
              </p>
              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="min-h-[48px] rounded-full border border-[#d6e3f7] text-sm font-bold text-[#4f6280]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[48px] rounded-full frost-btn-primary text-sm font-bold disabled:opacity-50"
                >
                  {saving ? 'Adding...' : 'Add Operator'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
