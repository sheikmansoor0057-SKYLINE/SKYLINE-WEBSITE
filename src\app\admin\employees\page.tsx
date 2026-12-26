'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Pencil, X } from 'lucide-react';
import { Badge } from '@/components/Badge';
import { formatINR } from '@/lib/client-utils';
import type { Employee, Site } from '@/lib/types';

const EMPTY_FORM = {
  id: '',
  empCode: '',
  fullName: '',
  role: 'operator' as 'operator' | 'supervisor',
  siteId: 'ksh',
  joiningDate: new Date().toISOString().slice(0, 10),
  status: 'Active' as 'Active' | 'Exited',
  lastWorkingDay: '',
  exitReasonCode: '2',
  uan: '',
  esiNo: '',
  aadhaar: '',
  pan: '',
  mobile: '',
  bankAccountNo: '',
  ifsc: '',
  place: '',
  monthlyBasicDa: 14500,
  monthlyHra: 3000,
  dailyRate: 673,
  otRate: 112,
  paidDaysCap: 26,
  pfApplicable: true,
  esiApplicable: true,
  isAge58Plus: false,
};

export default function AdminEmployeesPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [siteFilter, setSiteFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (siteFilter) params.set('siteId', siteFilter);
    if (statusFilter) params.set('status', statusFilter);
    if (search) params.set('search', search);
    const [sRes, eRes] = await Promise.all([
      fetch('/api/sites'),
      fetch(`/api/employees?${params.toString()}`),
    ]);
    if (sRes.ok) setSites((await sRes.json()).sites ?? []);
    if (eRes.ok) setEmployees((await eRes.json()).employees ?? []);
    setLoading(false);
  }, [siteFilter, statusFilter, search]);

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [load]);

  const openNew = () => {
    setError(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (emp: Employee) => {
    setError(null);
    setForm({
      id: emp.id,
      empCode: emp.empCode,
      fullName: emp.fullName,
      role: emp.role,
      siteId: emp.siteId,
      joiningDate: emp.joiningDate,
      status: emp.status,
      lastWorkingDay: emp.lastWorkingDay || '',
      exitReasonCode: emp.exitReasonCode || '2',
      uan: emp.uan,
      esiNo: emp.esiNo,
      aadhaar: emp.aadhaar,
      pan: emp.pan,
      mobile: emp.mobile,
      bankAccountNo: emp.bankAccountNo,
      ifsc: emp.ifsc,
      place: emp.place,
      monthlyBasicDa: emp.monthlyBasicDa,
      monthlyHra: emp.monthlyHra,
      dailyRate: emp.dailyRate,
      otRate: emp.otRate,
      paidDaysCap: emp.paidDaysCap,
      pfApplicable: emp.pfApplicable,
      esiApplicable: emp.esiApplicable,
      isAge58Plus: emp.isAge58Plus,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const isEdit = Boolean(form.id);
      const res = await fetch(isEdit ? `/api/employees/${form.id}` : '/api/employees', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not save employee');
        setSaving(false);
        return;
      }
      setModalOpen(false);
      load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, code, UAN, ESI, mobile..."
              className="w-full min-h-[42px] rounded-xl border border-slate-300 pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
          >
            <option value="">All 7 Sites</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
          >
            <option value="">All Status</option>
            <option value="Active">Active</option>
            <option value="Exited">Exited</option>
          </select>
        </div>

        <button
          onClick={openNew}
          className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-black text-white hover:bg-slate-800 shrink-0"
        >
          <Plus className="h-4 w-4 text-amber-400" /> Add Employee
        </button>
      </div>

      {/* Employee Master Table */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <p className="text-xs font-extrabold text-slate-700">
            Showing <span className="text-slate-950">{employees.length}</span> record(s) • All KYC IDs stored as plain text (leading zeros preserved)
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-[11px] font-extrabold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-3 py-3">Site / Role</th>
                <th className="px-3 py-3">UAN (Text)</th>
                <th className="px-3 py-3">ESI No (Text)</th>
                <th className="px-3 py-3">Bank Account / IFSC</th>
                <th className="px-3 py-3 text-right">Basic+DA / HRA</th>
                <th className="px-3 py-3">Flags</th>
                <th className="px-3 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    Loading employee master database...
                  </td>
                </tr>
              ) : (
                employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-extrabold text-slate-900">{emp.fullName}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {emp.empCode} • {emp.mobile}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-bold text-slate-800">{emp.siteName}</p>
                      <p className="text-[11px] text-slate-500 capitalize">{emp.role}</p>
                    </td>
                    <td className="px-3 py-3 font-mono tabular-nums">
                      {emp.uan ? emp.uan : <span className="text-rose-700 font-bold">MISSING</span>}
                    </td>
                    <td className="px-3 py-3 font-mono tabular-nums">
                      {emp.esiNo ? (
                        emp.esiNo
                      ) : emp.esiApplicable ? (
                        <span className="text-rose-700 font-bold">MISSING</span>
                      ) : (
                        <span className="text-slate-400">N/A</span>
                      )}
                    </td>
                    <td className="px-3 py-3 font-mono tabular-nums">
                      <p>{emp.bankAccountNo}</p>
                      <p className="text-[10px] text-slate-500">{emp.ifsc}</p>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      <p className="font-bold text-slate-900">{formatINR(emp.monthlyBasicDa)}</p>
                      <p className="text-[10px] text-slate-500">+{formatINR(emp.monthlyHra)} HRA</p>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1">
                        <Badge tone={emp.status === 'Active' ? 'green' : 'red'}>{emp.status}</Badge>
                        {emp.pfApplicable && <Badge tone="blue">PF</Badge>}
                        {emp.esiApplicable && <Badge tone="blue">ESI</Badge>}
                        {emp.isAge58Plus && <Badge tone="violet">58+ EPS=0</Badge>}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        onClick={() => openEdit(emp)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-slate-700 hover:bg-slate-100"
                      >
                        <Pencil className="h-3 w-3" /> Edit
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="w-full max-w-3xl rounded-2xl bg-white shadow-2xl overflow-hidden my-8">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-base font-black">
                {form.id ? `Edit Employee • ${form.empCode}` : 'Add New Employee'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="p-1 rounded hover:bg-slate-800">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
              {error && (
                <div className="rounded-xl bg-rose-50 border border-rose-300 p-3 text-xs font-bold text-rose-800">
                  {error}
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-3">
                <Input label="Employee Code" value={form.empCode} disabled={Boolean(form.id)} onChange={(v) => setForm({ ...form, empCode: v })} required />
                <Input label="Full Name" value={form.fullName} onChange={(v) => setForm({ ...form, fullName: v })} required />
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Role</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value as 'operator' | 'supervisor' })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="operator">Operator</option>
                    <option value="supervisor">Supervisor</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Assigned Site</label>
                  <select
                    value={form.siteId}
                    onChange={(e) => setForm({ ...form, siteId: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                  >
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <Input label="Joining Date" type="date" value={form.joiningDate} onChange={(v) => setForm({ ...form, joiningDate: v })} />
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as 'Active' | 'Exited' })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="Active">Active</option>
                    <option value="Exited">Exited</option>
                  </select>
                </div>
              </div>

              {form.status === 'Exited' && (
                <div className="grid sm:grid-cols-2 gap-3 rounded-xl bg-rose-50 border border-rose-200 p-3">
                  <Input label="Last Working Day" type="date" value={form.lastWorkingDay} onChange={(v) => setForm({ ...form, lastWorkingDay: v })} />
                  <Input label="Exit Reason Code (ESIC)" value={form.exitReasonCode} onChange={(v) => setForm({ ...form, exitReasonCode: v })} />
                </div>
              )}

              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 mb-2">
                  KYC & Payroll IDs (Plain Text — Preserves Leading Zeros)
                </h4>
                <div className="grid sm:grid-cols-4 gap-3">
                  <Input label="UAN (12 digits)" value={form.uan} inputMode="numeric" onChange={(v) => setForm({ ...form, uan: v })} />
                  <Input label="ESI Number" value={form.esiNo} inputMode="numeric" onChange={(v) => setForm({ ...form, esiNo: v })} />
                  <Input label="Aadhaar" value={form.aadhaar} inputMode="numeric" onChange={(v) => setForm({ ...form, aadhaar: v })} />
                  <Input label="PAN" value={form.pan} onChange={(v) => setForm({ ...form, pan: v })} />
                  <Input label="Mobile" value={form.mobile} inputMode="tel" onChange={(v) => setForm({ ...form, mobile: v })} />
                  <Input label="Bank Account No" value={form.bankAccountNo} inputMode="numeric" onChange={(v) => setForm({ ...form, bankAccountNo: v })} />
                  <Input label="IFSC" value={form.ifsc} onChange={(v) => setForm({ ...form, ifsc: v })} />
                  <Input label="Place" value={form.place} onChange={(v) => setForm({ ...form, place: v })} />
                </div>
              </div>

              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 mb-2">
                  Salary Structure & Paid Days Cap
                </h4>
                <div className="grid sm:grid-cols-5 gap-3">
                  <Input label="Basic + DA (₹)" type="number" value={String(form.monthlyBasicDa)} onChange={(v) => setForm({ ...form, monthlyBasicDa: Number(v) })} />
                  <Input label="HRA / Allow (₹)" type="number" value={String(form.monthlyHra)} onChange={(v) => setForm({ ...form, monthlyHra: Number(v) })} />
                  <Input label="Daily Rate (₹)" type="number" value={String(form.dailyRate)} onChange={(v) => setForm({ ...form, dailyRate: Number(v) })} />
                  <Input label="OT Rate / hr (₹)" type="number" value={String(form.otRate)} onChange={(v) => setForm({ ...form, otRate: Number(v) })} />
                  <Input label="Paid Days Cap" type="number" value={String(form.paidDaysCap)} onChange={(v) => setForm({ ...form, paidDaysCap: Number(v) })} />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 rounded-xl bg-slate-50 border border-slate-200 p-3">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800">
                  <input type="checkbox" checked={form.pfApplicable} onChange={(e) => setForm({ ...form, pfApplicable: e.target.checked })} />
                  PF Applicable
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800">
                  <input type="checkbox" checked={form.esiApplicable} onChange={(e) => setForm({ ...form, esiApplicable: e.target.checked })} />
                  ESI Applicable
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-violet-900">
                  <input type="checkbox" checked={form.isAge58Plus} onChange={(e) => setForm({ ...form, isAge58Plus: e.target.checked })} />
                  Age 58+ (sets EPS to 0)
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-400 disabled:opacity-50">
                  {saving ? 'Saving...' : 'Save Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function Input({
  label,
  value,
  onChange,
  type = 'text',
  inputMode,
  required = false,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  type?: string;
  inputMode?: 'numeric' | 'tel' | 'decimal' | 'text';
  required?: boolean;
  disabled?: boolean;
}) {
  return (
    <div>
      <label className="block text-xs font-bold text-[#4f6280] mb-1.5">{label}</label>
      <input
        type={type}
        inputMode={inputMode}
        value={value}
        disabled={disabled}
        required={required}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-h-[44px] rounded-xl border border-[#d6e3f7] px-3 py-2 text-sm sm:text-xs font-mono text-navy-900 disabled:bg-slate-100 tabular-nums"
      />
    </div>
  );
}
