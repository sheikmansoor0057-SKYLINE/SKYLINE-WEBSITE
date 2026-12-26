'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  UserPlus,
  UserMinus,
  RotateCcw,
  ArrowLeftRight,
  Phone,
  MapPin,
  X,
  Search,
} from 'lucide-react';
import { Badge } from '@/components/Badge';
import type { Site } from '@/lib/types';

interface SafeOperator {
  id: string;
  empCode: string;
  fullName: string;
  siteId: string;
  siteName: string;
  role: string;
  status: 'Active' | 'Exited';
  mobile: string;
  place: string;
}

export default function SupervisorOperatorsPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [operators, setOperators] = useState<SafeOperator[]>([]);
  const [viewScope, setViewScope] = useState<'mine' | 'all'>('all');
  const [siteFilter, setSiteFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Active' | 'Exited' | 'All'>('Active');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add Operator modal state
  const [showAdd, setShowAdd] = useState(false);
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [place, setPlace] = useState('');
  const [siteId, setSiteId] = useState('');
  const [uan, setUan] = useState('');
  const [esiNo, setEsiNo] = useState('');
  const [saving, setSaving] = useState(false);

  // Realign / Transfer modal state
  const [realignTarget, setRealignTarget] = useState<SafeOperator | null>(null);
  const [targetSiteId, setTargetSiteId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const [sRes, eRes] = await Promise.all([
      fetch('/api/sites'),
      fetch('/api/employees?role=operator&scope=all'),
    ]);
    if (sRes.ok) {
      const sList: Site[] = (await sRes.json()).sites ?? [];
      setSites(sList);
      if (sList[0] && !siteId) setSiteId(sList[0].id);
    }
    if (eRes.ok) {
      setOperators((await eRes.json()).employees ?? []);
    }
    setLoading(false);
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

  const handleToggleStatus = async (op: SafeOperator) => {
    setToast(null);
    const nextStatus = op.status === 'Active' ? 'Exited' : 'Active';
    const res = await fetch(`/api/employees/${op.id}`, {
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
          ? `Removed ${op.fullName} from active shifts (history preserved for PF/ESI).`
          : `Restored ${op.fullName} to Active roster.`,
    });
    load();
  };

  const handleRealign = async () => {
    if (!realignTarget || !targetSiteId || targetSiteId === realignTarget.siteId) {
      setRealignTarget(null);
      return;
    }
    setToast(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/employees/${realignTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ siteId: targetSiteId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({ type: 'err', text: data.error || 'Could not realign operator' });
        return;
      }
      setToast({
        type: 'ok',
        text: `Realigned ${realignTarget.fullName} → ${data.employee.siteName}.`,
      });
      setRealignTarget(null);
      load();
    } finally {
      setSaving(false);
    }
  };

  const mySiteIds = new Set(sites.map((s) => s.id));
  const myOps = operators.filter((o) => mySiteIds.has(o.siteId));
  const scopedOps = viewScope === 'mine' ? myOps : operators;

  const filtered = scopedOps.filter((op) => {
    if (viewScope === 'mine' && siteFilter && op.siteId !== siteFilter) return false;
    if (statusFilter !== 'All' && op.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      if (
        !op.fullName.toLowerCase().includes(q) &&
        !op.empCode.toLowerCase().includes(q) &&
        !op.siteName.toLowerCase().includes(q) &&
        !op.mobile.includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const activeCount = scopedOps.filter((o) => o.status === 'Active').length;
  const exitedCount = scopedOps.filter((o) => o.status === 'Exited').length;

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="rounded-2xl bg-slate-900 text-white p-4 space-y-3 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Manage Operators
            </p>
            <p className="text-xl font-bold mt-0.5 tabular-nums">
              {activeCount} Active <span className="text-sm font-medium text-slate-300">• {exitedCount} Removed</span>
            </p>
          </div>
          <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
            {sites.length} {sites.length === 1 ? 'Site' : 'Sites'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full bg-white text-[#005EB8] text-sm font-bold shadow hover:bg-blue-50 active:scale-[0.98] transition"
        >
          <UserPlus className="h-4.5 w-4.5" /> Add &amp; Align New Operator
        </button>
      </div>

      {/* Scope Toggle: All Operators vs My Sites */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            setViewScope('all');
            setSiteFilter('');
          }}
          className={`min-h-[46px] rounded-xl text-xs font-bold border transition ${
            viewScope === 'all'
              ? 'bg-[#005EB8] text-white border-[#005EB8] shadow-sm'
              : 'bg-white text-[#425574] border-[#dce7fa]'
          }`}
        >
          All Operators ({operators.length})
        </button>
        <button
          type="button"
          onClick={() => setViewScope('mine')}
          className={`min-h-[46px] rounded-xl text-xs font-bold border transition ${
            viewScope === 'mine'
              ? 'bg-[#E65100] text-white border-[#E65100] shadow-sm'
              : 'bg-white text-[#425574] border-[#dce7fa]'
          }`}
        >
          My Sites ({myOps.length})
        </button>
      </div>

      {/* Site filter chips (for multi-site supervisors inside My Sites) */}
      {viewScope === 'mine' && sites.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSiteFilter('')}
            className={`rounded-full px-3.5 py-2 text-xs font-bold whitespace-nowrap border ${
              siteFilter === ''
                ? 'bg-[#005EB8] text-white border-[#005EB8]'
                : 'bg-white text-[#425574] border-[#dce7fa]'
            }`}
          >
            All Sites
          </button>
          {sites.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSiteFilter(s.id)}
              className={`rounded-full px-3.5 py-2 text-xs font-bold whitespace-nowrap border ${
                siteFilter === s.id
                  ? 'bg-[#E65100] text-white border-[#E65100]'
                  : 'bg-white text-[#425574] border-[#dce7fa]'
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}

      {/* Status filter + search */}
      <div className="grid grid-cols-3 gap-2">
        {(['Active', 'Exited', 'All'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`min-h-[44px] rounded-xl text-xs font-bold border transition ${
              statusFilter === st
                ? 'bg-[#005EB8] text-white border-[#005EB8]'
                : 'bg-white text-[#425574] border-[#dce7fa]'
            }`}
          >
            {st === 'Exited' ? 'Removed' : st}
          </button>
        ))}
      </div>

      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#647999]" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search operator name, code, mobile..."
          className="w-full min-h-[48px] rounded-full border border-[#d6e3f7] bg-white pl-11 pr-4 text-sm font-medium"
        />
      </div>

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

      {/* Operator Action Cards */}
      {loading ? (
        <p className="py-8 text-center text-sm text-[#4f6280]">Loading operators...</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-1">
          <p className="text-sm font-bold text-navy-900">No operators found</p>
          <p className="text-xs text-[#4f6280]">Try switching filters or add a new operator above.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((op) => {
            const isMine = mySiteIds.has(op.siteId);
            const canRealign = isMine ? sites.length > 1 && op.status === 'Active' : sites.length > 0 && op.status === 'Active';
            return (
              <div key={op.id} className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <p className="text-[15px] font-bold text-navy-900 truncate">{op.fullName}</p>
                    <p className="text-xs font-medium text-[#4f6280] tabular-nums">
                      {op.empCode} • <span className={isMine ? 'text-[#005EB8] font-bold' : 'text-[#E65100] font-bold'}>{op.siteName}</span>
                      {!isMine && <span className="text-[#647999]"> (Other Site)</span>}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs text-[#4f6280]">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Phone className="h-3.5 w-3.5" /> {op.mobile || '—'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" /> {op.place || '—'}
                      </span>
                    </div>
                  </div>
                  <Badge tone={op.status === 'Active' ? 'green' : 'red'}>
                    {op.status === 'Active' ? 'Active' : 'Removed'}
                  </Badge>
                </div>

                {isMine ? (
                  <div className={`grid gap-2.5 ${canRealign ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    {canRealign && (
                      <button
                        type="button"
                        onClick={() => {
                          setRealignTarget(op);
                          setTargetSiteId(op.siteId);
                        }}
                        className="min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-full border border-[#005EB8]/30 bg-[#eef6fc] text-xs font-bold text-[#005EB8] active:scale-[0.98]"
                      >
                        <ArrowLeftRight className="h-4 w-4" /> Realign Site
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(op)}
                      className={`min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-full border text-xs font-bold active:scale-[0.98] ${
                        op.status === 'Active'
                          ? 'bg-[#ffe0e3] border-[#ffc0c8] text-[#b91c3c]'
                          : 'bg-[#d4f7e7] border-[#aae9cc] text-[#066d42]'
                      }`}
                    >
                      {op.status === 'Active' ? (
                        <>
                          <UserMinus className="h-4 w-4" /> Remove
                        </>
                      ) : (
                        <>
                          <RotateCcw className="h-4 w-4" /> Restore to Active
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  canRealign && (
                    <button
                      type="button"
                      onClick={() => {
                        setRealignTarget(op);
                        setTargetSiteId(sites[0]?.id || '');
                      }}
                      className="w-full min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-full border border-[#E65100]/35 bg-[#fff3eb] text-xs font-bold text-[#E65100] active:scale-[0.98]"
                    >
                      <ArrowLeftRight className="h-4 w-4" /> Align to My Site
                    </button>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add & Align New Operator Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden border border-[#dce7fa]">
            <div className="px-5 py-4 bg-gradient-to-r from-[#005EB8] to-[#E65100] text-white flex items-center justify-between">
              <h3 className="text-base font-bold">Add &amp; Align New Operator</h3>
              <button onClick={() => setShowAdd(false)} className="p-1 rounded-full hover:bg-white/20">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#4f6280] mb-1">Align to Client Site</label>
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
                Salary &amp; KYC verification can be completed later by the Chairman (Mansoor Sheik).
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

      {/* Realign Site Modal */}
      {realignTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-5 space-y-4 shadow-2xl border border-[#dce7fa]">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-[#005EB8]">Realign Operator Site</h3>
                <p className="text-xs text-[#4f6280] mt-0.5">
                  {realignTarget.fullName} ({realignTarget.empCode}) • Currently at{' '}
                  <strong>{realignTarget.siteName}</strong>
                </p>
              </div>
              <button onClick={() => setRealignTarget(null)} className="p-1 rounded-full hover:bg-slate-100">
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <div className="space-y-2">
              {sites.map((s) => {
                const selected = targetSiteId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setTargetSiteId(s.id)}
                    className={`w-full min-h-[48px] rounded-xl border-2 px-4 text-left text-sm font-bold flex items-center justify-between ${
                      selected
                        ? 'border-[#005EB8] bg-[#eef6fc] text-[#005EB8]'
                        : 'border-[#dce7fa] text-[#425574]'
                    }`}
                  >
                    <span>{s.name}</span>
                    {s.id === realignTarget.siteId && (
                      <span className="text-xs font-semibold text-[#4f6280]">Current</span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setRealignTarget(null)}
                className="min-h-[48px] rounded-full border border-[#d6e3f7] text-sm font-bold text-[#4f6280]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleRealign}
                className="min-h-[48px] rounded-full text-sm font-bold text-white"
                style={{ background: 'linear-gradient(90deg, #005EB8 0%, #E65100 100%)' }}
              >
                {saving ? 'Moving...' : 'Confirm Realign'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
