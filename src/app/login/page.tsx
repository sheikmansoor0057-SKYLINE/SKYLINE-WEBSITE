'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Phone, ArrowRight, ShieldCheck, UserCheck, Wrench, User, X } from 'lucide-react';

const DEMO_PROFILES = [
  {
    key: 'admin',
    label: 'Mansoor Sheik',
    roleLabel: 'Chairman',
    desc: 'All 7 sites • Full control',
    icon: ShieldCheck,
    iconBg: 'bg-white/20 text-white',
  },
  {
    key: 'supervisor_abdul',
    label: 'Abdul Jeelan',
    roleLabel: 'Supervisor',
    desc: 'KSH, JMTI, DAS',
    icon: UserCheck,
    iconBg: 'bg-white/20 text-white',
  },
  {
    key: 'supervisor_imran',
    label: 'Imran Basha',
    roleLabel: 'Supervisor',
    desc: 'Sungwoo Hitech, TAFE',
    icon: UserCheck,
    iconBg: 'bg-white/20 text-white',
  },
  {
    key: 'supervisor_ashok',
    label: 'Ashok',
    roleLabel: 'Supervisor',
    desc: 'Anatatech (16th–15th)',
    icon: UserCheck,
    iconBg: 'bg-white/20 text-white',
  },
  {
    key: 'operator_ksh',
    label: 'Venkatesh K',
    roleLabel: 'Operator',
    desc: 'KSH • Attendance & Payslip',
    icon: Wrench,
    iconBg: 'bg-white/20 text-white',
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showForgot, setShowForgot] = useState(false);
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
        setError(data.error || 'Invalid mobile number or password');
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
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center px-4 py-10 relative overflow-hidden"
      style={{
        background:
          'radial-gradient(ellipse 65% 55% at 52% 20%, rgba(230, 81, 0, 0.72) 0%, transparent 62%), radial-gradient(ellipse 75% 70% at 80% 85%, rgba(0, 94, 184, 0.92) 0%, transparent 60%), radial-gradient(ellipse 70% 65% at 15% 25%, rgba(0, 62, 128, 0.95) 0%, transparent 65%), linear-gradient(155deg, #00204A 0%, #003A75 48%, #001B3D 100%)',
      }}
    >
      {/* Subtle ambient glow accents */}
      <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-72 w-72 rounded-full bg-[#E65100]/30 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 right-0 h-80 w-80 rounded-full bg-[#005EB8]/45 blur-3xl" />

      <div className="relative z-10 w-full max-w-[390px] space-y-6">
        {/* SKYLINE AGENCY Header on Top */}
        <div className="text-center">
          <h1 className="text-[28px] sm:text-[32px] font-black tracking-[0.14em] text-white uppercase drop-shadow-[0_4px_14px_rgba(0,0,0,0.28)]">
            Skyline <span className="text-[#FF8A47]">Agency</span>
          </h1>
        </div>

        {/* Frosted Glass Login Card matching reference */}
        <div
          className="rounded-[34px] px-7 sm:px-9 py-10 border border-white/25 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.45)]"
          style={{
            background:
              'linear-gradient(155deg, rgba(230, 81, 0, 0.22) 0%, rgba(0, 94, 184, 0.26) 55%, rgba(255, 255, 255, 0.28) 100%)',
            backdropFilter: 'blur(26px)',
            WebkitBackdropFilter: 'blur(26px)',
          }}
        >
          {/* Centered Circular Avatar Silhouette */}
          <div className="mx-auto mb-9 flex h-24 w-24 items-center justify-center rounded-full bg-white/20 border border-white/25 shadow-inner">
            <User className="h-14 w-14 text-white/85" strokeWidth={1.6} />
          </div>

          <form onSubmit={handleLogin} className="space-y-6">
            {/* Underline Mobile Input */}
            <div className="flex items-center gap-3 border-b border-white/60 pb-2.5 focus-within:border-white transition">
              <Phone className="h-4.5 w-4.5 text-white/90 shrink-0" />
              <input
                type="tel"
                inputMode="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="Mobile Number"
                className="w-full bg-transparent text-base sm:text-sm font-medium text-white placeholder:text-white/75 focus:outline-none"
                required
              />
            </div>

            {/* Underline Password Input */}
            <div className="flex items-center gap-3 border-b border-white/60 pb-2.5 focus-within:border-white transition">
              <Lock className="h-4.5 w-4.5 text-white/90 shrink-0" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full bg-transparent text-base sm:text-sm font-medium text-white placeholder:text-white/75 focus:outline-none"
                required
              />
            </div>

            {/* Remember me + Forgot Password */}
            <div className="flex items-center justify-between gap-2 text-xs">
              <label className="inline-flex items-center gap-2 text-white/90 font-medium cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-white/60 accent-[#E65100]"
                />
                Remember me
              </label>
              <button
                type="button"
                onClick={() => setShowForgot(true)}
                className="italic text-white/85 hover:text-white underline-offset-2 hover:underline font-medium"
              >
                Forgot Password?
              </button>
            </div>

            {error && (
              <div className="rounded-xl bg-[#E65100]/90 border border-white/30 px-3.5 py-2.5 text-xs font-bold text-white text-center shadow">
                {error}
              </div>
            )}

            {/* Signature Horizontal Gradient LOGIN Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[50px] rounded-xl text-sm font-bold tracking-[0.16em] uppercase text-white shadow-[0_12px_26px_-8px_rgba(0,0,0,0.45)] border border-white/20 hover:brightness-110 active:scale-[0.98] disabled:opacity-60 transition"
              style={{
                background: 'linear-gradient(90deg, #E65100 0%, #005EB8 100%)',
              }}
            >
              {loading ? 'SIGNING IN...' : 'LOGIN'}
            </button>
          </form>
        </div>

        {/* Subtle Quick Demo Access (auto-disabled when ALLOW_DEMO_LOGIN=false) */}
        <div
          className="rounded-3xl p-4 border border-white/20 space-y-2.5"
          style={{
            background: 'rgba(0, 32, 74, 0.36)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
          }}
        >
          <p className="text-[11px] font-bold text-white/75 uppercase tracking-wider px-1">
            Quick Access
          </p>
          <div className="grid gap-1.5">
            {DEMO_PROFILES.map((p) => {
              const Icon = p.icon;
              return (
                <button
                  key={p.key}
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin(p.key)}
                  className="flex items-center gap-3 rounded-2xl px-3 py-2 text-left bg-white/10 hover:bg-white/20 border border-white/15 transition active:scale-[0.99] disabled:opacity-50"
                >
                  <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${p.iconBg}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white truncate">
                      {p.label} <span className="font-normal text-white/75">• {p.roleLabel}</span>
                    </p>
                    <p className="text-[11px] text-white/70 truncate">{p.desc}</p>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-white/75" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Forgot Password Helper Modal */}
      {showForgot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 space-y-4 shadow-2xl text-navy-900">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#005EB8]">Password Reset</h2>
              <button
                type="button"
                onClick={() => setShowForgot(false)}
                className="p-1 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              For security, please contact the Chairman (<strong>Mansoor Sheik</strong>) to reset your password via{' '}
              <strong>Users &amp; Access</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowForgot(false)}
              className="w-full min-h-[46px] rounded-xl font-bold text-sm text-white"
              style={{ background: 'linear-gradient(90deg, #005EB8 0%, #E65100 100%)' }}
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
