'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { HardHat, Lock, Phone, ArrowRight, ShieldCheck, UserCheck, Wrench } from 'lucide-react';

const DEMO_PROFILES = [
  {
    key: 'admin',
    label: 'Mansoor Sheik',
    roleLabel: 'Owner / Admin',
    desc: 'All 7 sites • Reassign sites, Users, Payroll & PF/ESI',
    icon: ShieldCheck,
    iconBg: 'bg-[#ddeaff] text-[#2563eb]',
  },
  {
    key: 'supervisor_abdul',
    label: 'Abdul Jeelan',
    roleLabel: 'Supervisor',
    desc: 'KSH, JMTI, DAS • Approvals & Add/Remove Ops',
    icon: UserCheck,
    iconBg: 'bg-[#e6e8ff] text-[#4f46e5]',
  },
  {
    key: 'supervisor_imran',
    label: 'Imran Basha',
    roleLabel: 'Supervisor',
    desc: 'Sungwoo Hitech, TAFE • Shared across 2 sites',
    icon: UserCheck,
    iconBg: 'bg-[#fef1cf] text-[#c2730b]',
  },
  {
    key: 'supervisor_ashok',
    label: 'Ashok',
    roleLabel: 'Supervisor',
    desc: 'Anatatech (16th–15th cycle) & Own Payslip',
    icon: UserCheck,
    iconBg: 'bg-[#e0f2fe] text-[#0369a1]',
  },
  {
    key: 'operator_ksh',
    label: 'Venkatesh K',
    roleLabel: 'Operator (KSH)',
    desc: 'Selfie punch, OT, Advances & Payslip PDF',
    icon: Wrench,
    iconBg: 'bg-[#d4f7e7] text-[#0b8a56]',
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const navigateForRole = (role: string) => {
    if (role === 'admin') router.push('/admin');
    else if (role === 'supervisor') router.push('/supervisor');
    else router.push('/operator');
    router.refresh();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Login failed');
        setLoading(false);
        return;
      }
      navigateForRole(data.user.role);
    } catch {
      setError('Network error. Please try again.');
      setLoading(false);
    }
  };

  const handleDemoLogin = async (profileKey: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/demo-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile: profileKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Demo sign-in unavailable');
        setLoading(false);
        return;
      }
      navigateForRole(data.user.role);
    } catch {
      setError('Network error. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md space-y-5">
        {/* Brand Header */}
        <div className="text-center space-y-2.5">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-[#3b82f6] to-[#2563eb] text-white shadow-frost-glow">
            <HardHat className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            Skyline <span className="text-[#2563eb]">Agency Ops</span>
          </h1>
          <p className="text-[13px] font-medium text-[#5a6b89]">
            Industrial Manpower • Attendance • Payroll • PF/ESI • Billing
          </p>
          <span className="inline-flex items-center rounded-full bg-[#ddeaff] border border-[#bed6ff] px-3.5 py-1.5 text-xs font-bold text-[#1d4ed8]">
            7 Client Sites • 168+ Forklift Operators • 6 Supervisors
          </span>
        </div>

        {/* Frosted Login Card */}
        <div className="frost-card p-6">
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-navy-800 mb-1.5">
                Registered Mobile Number (మొబైల్ నంబర్)
              </label>
              <div className="relative">
                <Phone className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7c8ea8]" />
                <input
                  type="tel"
                  inputMode="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="Enter 10-digit mobile number"
                  className="w-full min-h-[50px] rounded-full frost-input pl-11 pr-4 text-base sm:text-sm font-medium placeholder:text-[#647999]"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-navy-800 mb-1.5">
                Password (పాస్‌వర్డ్)
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7c8ea8]" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full min-h-[50px] rounded-full frost-input pl-11 pr-4 text-base sm:text-sm font-medium placeholder:text-[#647999]"
                  required
                />
              </div>
            </div>

            {error && (
              <div className="rounded-2xl border border-[#ffc3ca] bg-[#ffe0e3] px-3.5 py-2.5 text-xs font-bold text-[#d13349]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-full frost-btn-primary px-5 text-sm font-bold disabled:opacity-60"
            >
              {loading ? 'Signing in...' : 'Sign In'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>

        {/* One-Click Server-Verified Role Switcher */}
        <div className="frost-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-navy-800 uppercase tracking-wider">
              Quick Demo Access
            </p>
            <span className="text-[10.5px] font-medium text-[#7c8ea8]">Server-verified</span>
          </div>
          <div className="grid gap-3">
            {DEMO_PROFILES.map((p) => {
              const Icon = p.icon;
              return (
                <button
                  key={p.key}
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin(p.key)}
                  className="frost-inner flex items-center gap-3.5 px-4 py-3 text-left hover:bg-white hover:shadow-frost-sm transition active:scale-[0.99] disabled:opacity-50"
                >
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${p.iconBg}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span className="text-sm font-bold text-navy-900">{p.label}</span>
                      <span className="text-xs font-semibold text-[#1d4ed8]">• {p.roleLabel}</span>
                    </div>
                    <p className="text-xs text-[#4f6280] leading-snug">{p.desc}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#647999]" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
