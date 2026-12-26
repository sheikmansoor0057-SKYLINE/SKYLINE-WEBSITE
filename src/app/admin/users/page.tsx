'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, ShieldCheck, KeyRound, Trash2, X, Users } from 'lucide-react';
import { Badge } from '@/components/Badge';
import type { Employee, Role, Site } from '@/lib/types';

interface LoginUser {
  id: string;
  employeeId: string | null;
  empCode: string | null;
  name: string;
  mobile: string;
  role: Role;
  siteIds: string[];
  createdAt: string;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<LoginUser[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('admin');
  const [employeeId, setEmployeeId] = useState('');
  const [selectedSiteIds, setSelectedSiteIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [uRes, sRes, eRes] = await Promise.all([
      fetch('/api/users'),
      fetch('/api/sites'),
      fetch('/api/employees'),
    ]);
    if (uRes.ok) setUsers((await uRes.json()).users ?? []);
    if (sRes.ok) setSites((await sRes.json()).sites ?? []);
    if (eRes.ok) setEmployees((await eRes.json()).employees ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = (defaultRole: Role = 'admin') => {
    setEditingId(null);
    setName('');
    setMobile('');
    setPassword('');
    setRole(defaultRole);
    setEmployeeId('');
    setSelectedSiteIds(sites.map((s) => s.id));
    setFormErr(null);
    setModalOpen(true);
  };

  const openEdit = (u: LoginUser) => {
    setEditingId(u.id);
    setName(u.name);
    setMobile(u.mobile);
    setPassword('');
    setRole(u.role);
    setEmployeeId(u.employeeId || '');
    setSelectedSiteIds(u.siteIds);
    setFormErr(null);
    setModalOpen(true);
  };

  const toggleSite = (siteId: string) => {
    setSelectedSiteIds((prev) =>
      prev.includes(siteId) ? prev.filter((x) => x !== siteId) : [...prev, siteId]
    );
  };

  const handleLinkEmployee = (empId: string) => {
    setEmployeeId(empId);
    const emp = employees.find((e) => e.id === empId);
    if (emp && !editingId) {
      setName(emp.fullName);
      setMobile(emp.mobile);
      setRole(emp.role);
      setSelectedSiteIds([emp.siteId]);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    setSaving(true);
    try {
      const payload = editingId
        ? {
            name,
            mobile,
            role,
            employeeId: role === 'admin' ? null : employeeId || null,
            siteIds: role === 'admin' ? sites.map((s) => s.id) : selectedSiteIds,
            ...(password ? { newPassword: password } : {}),
          }
        : {
            name,
            mobile,
            password,
            role,
            employeeId: role === 'admin' ? null : employeeId || null,
            siteIds: role === 'admin' ? sites.map((s) => s.id) : selectedSiteIds,
          };

      const res = await fetch(editingId ? `/api/users/${editingId}` : '/api/users', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormErr(data.error || 'Could not save user account');
        setSaving(false);
        return;
      }
      setModalOpen(false);
      setToast({
        type: 'ok',
        text: editingId
          ? `Updated login for ${name}${password ? ' (password reset)' : ''}.`
          : `Created ${role} login for ${name}.`,
      });
      load();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (u: LoginUser) => {
    setToast(null);
    const res = await fetch(`/api/users/${u.id}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setToast({ type: 'err', text: data.error || 'Could not delete user' });
      return;
    }
    setToast({ type: 'ok', text: `Removed login account for ${u.name}.` });
    load();
  };

  const siteNameMap = new Map(sites.map((s) => [s.id, s.name]));
  const adminCount = users.filter((u) => u.role === 'admin').length;
  const supCount = users.filter((u) => u.role === 'supervisor').length;
  const opCount = users.filter((u) => u.role === 'operator').length;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl bg-slate-900 text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400">
            <ShieldCheck className="h-4 w-4" /> Users, Roles & Password Control
          </p>
          <h2 className="text-xl font-bold mt-1">Manage Login Access Across All 7 Sites</h2>
          <p className="text-xs text-slate-300 mt-0.5">
            {adminCount} Chairman / Admin • {supCount} Supervisor(s) • {opCount} Operator Login(s)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => openCreate('admin')}
            className="min-h-[46px] inline-flex items-center gap-1.5 rounded-full bg-white text-[#1d4ed8] px-4 text-xs font-bold shadow-sm hover:bg-blue-50"
          >
            <Plus className="h-4 w-4" /> Add Co-Admin / Chairman
          </button>
          <button
            onClick={() => openCreate('supervisor')}
            className="min-h-[46px] inline-flex items-center gap-1.5 rounded-full bg-slate-800 border border-white/30 px-4 text-xs font-bold text-white hover:bg-white/25"
          >
            <Plus className="h-4 w-4" /> Add Supervisor
          </button>
          <button
            onClick={() => openCreate('operator')}
            className="min-h-[46px] inline-flex items-center gap-1.5 rounded-full bg-slate-800 border border-white/30 px-4 text-xs font-bold text-white hover:bg-white/25"
          >
            <Users className="h-4 w-4" /> Add Operator Login
          </button>
        </div>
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

      {/* Account List */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        {/* Mobile stacked cards */}
        <div className="md:hidden divide-y divide-[#e2ecfc]">
          {loading ? (
            <p className="p-6 text-center text-sm text-[#4f6280]">Loading accounts...</p>
          ) : (
            users.map((u) => (
              <div key={u.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[15px] font-bold text-navy-900">{u.name}</p>
                    <p className="text-xs text-[#4f6280] tabular-nums">
                      {u.mobile}
                      {u.empCode ? ` • ${u.empCode}` : ''}
                    </p>
                  </div>
                  <Badge tone={u.role === 'admin' ? 'violet' : u.role === 'supervisor' ? 'blue' : 'green'}>
                    {u.role === 'admin' ? 'CHAIRMAN' : u.role.toUpperCase()}
                  </Badge>
                </div>
                <p className="text-xs text-[#4f6280]">
                  Sites:{' '}
                  {u.role === 'admin'
                    ? 'All 7 Sites'
                    : u.siteIds.map((id) => siteNameMap.get(id) ?? id).join(', ') || 'None'}
                </p>
                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => openEdit(u)}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full border border-[#cfe0fa] bg-white px-3 text-xs font-bold text-[#1d4ed8]"
                  >
                    <KeyRound className="h-3.5 w-3.5" /> Reassign / Reset
                  </button>
                  <button
                    onClick={() => handleDelete(u)}
                    className="min-h-[44px] px-3.5 rounded-full bg-[#ffe0e3] text-[#b91c3c]"
                    title="Delete login"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-[11px] font-bold uppercase text-slate-600">
              <tr>
                <th className="px-5 py-3">User</th>
                <th className="px-3 py-3">Mobile Login</th>
                <th className="px-3 py-3">Role</th>
                <th className="px-3 py-3">Assigned Sites</th>
                <th className="px-3 py-3">Linked Employee</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e6effc]">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3.5 font-bold text-navy-900">{u.name}</td>
                  <td className="px-3 py-3.5 font-mono tabular-nums text-[#4f6280]">{u.mobile}</td>
                  <td className="px-3 py-3.5">
                    <Badge tone={u.role === 'admin' ? 'violet' : u.role === 'supervisor' ? 'blue' : 'green'}>
                      {u.role === 'admin' ? 'CHAIRMAN' : u.role.toUpperCase()}
                    </Badge>
                  </td>
                  <td className="px-3 py-3.5 text-[#4f6280]">
                    {u.role === 'admin'
                      ? 'All 7 Sites'
                      : u.siteIds.map((id) => siteNameMap.get(id) ?? id).join(', ') || 'None'}
                  </td>
                  <td className="px-3 py-3.5 font-mono text-[#4f6280]">{u.empCode || '—'}</td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex gap-2">
                      <button
                        onClick={() => openEdit(u)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#cfe0fa] bg-white px-3 py-1.5 font-bold text-[#1d4ed8] hover:bg-[#eff5ff]"
                      >
                        <KeyRound className="h-3.5 w-3.5" /> Reassign / Reset
                      </button>
                      <button
                        onClick={() => handleDelete(u)}
                        className="rounded-full bg-[#ffe0e3] p-1.5 text-[#b91c3c] hover:opacity-80"
                        title="Remove login"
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

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl overflow-hidden border border-[#dce7fa]">
            <div className="px-5 py-4 bg-gradient-to-r from-[#2b6ef2] to-[#3b82f6] text-white flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingId ? 'Edit User / Reset Password' : 'Create New Login Account'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="p-1 rounded-full hover:bg-white/20">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              {formErr && (
                <div className="rounded-xl bg-[#ffe0e3] border border-[#ffc0c8] p-3 text-xs font-bold text-[#b91c3c]">
                  {formErr}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#4f6280] mb-1.5">Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as Role)}
                  className="w-full min-h-[46px] rounded-xl border border-[#d6e3f7] bg-white px-3 text-sm font-semibold"
                >
                  <option value="admin">Chairman / Admin (Full Access — All 7 Sites)</option>
                  <option value="supervisor">Supervisor (Assigned Site(s) + Own Payslip)</option>
                  <option value="operator">Operator (Own Attendance + Own Payslip)</option>
                </select>
              </div>

              {role !== 'admin' && (
                <div>
                  <label className="block text-xs font-bold text-[#4f6280] mb-1.5">
                    Link Employee Record (Required for Own Payslip)
                  </label>
                  <select
                    value={employeeId}
                    onChange={(e) => handleLinkEmployee(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl border border-[#d6e3f7] bg-white px-3 text-sm font-semibold"
                  >
                    <option value="">-- Select Employee --</option>
                    {employees
                      .filter((e) => (role === 'supervisor' ? e.role === 'supervisor' : true))
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.fullName} ({e.empCode} • {e.siteName})
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#4f6280] mb-1.5">Full Name</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl border border-[#d6e3f7] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#4f6280] mb-1.5">Mobile Number</label>
                  <input
                    required
                    inputMode="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl border border-[#d6e3f7] px-3 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#4f6280] mb-1.5">
                  {editingId ? 'Reset Password (leave blank to keep current)' : 'Initial Password (min 6 chars)'}
                </label>
                <input
                  type="password"
                  required={!editingId}
                  minLength={password ? 6 : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={editingId ? 'Enter new password to reset' : 'Set login password'}
                  className="w-full min-h-[46px] rounded-xl border border-[#d6e3f7] px-3 text-sm"
                />
              </div>

              {role === 'supervisor' && (
                <div>
                  <label className="block text-xs font-bold text-[#4f6280] mb-2">
                    Assigned Sites (multi-site allowed)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {sites.map((s) => {
                      const checked = selectedSiteIds.includes(s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => toggleSite(s.id)}
                          className={`rounded-full border px-3.5 py-2 text-xs font-bold transition ${
                            checked
                              ? 'bg-[#2563eb] text-white border-[#2563eb]'
                              : 'bg-white text-[#4f6280] border-[#d6e3f7]'
                          }`}
                        >
                          {s.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-[#e6effc]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[46px] rounded-full border border-[#d6e3f7] px-5 text-xs font-bold text-[#4f6280]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[46px] rounded-full frost-btn-primary px-6 text-xs font-bold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
