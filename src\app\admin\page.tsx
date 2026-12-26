'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  Clock,
  ShieldAlert,
  Wrench,
  Wallet,
  AlertTriangle,
  ChevronRight,
  FileCheck2,
  Banknote,
  UserPlus,
  Search,
  TrendingUp,
  Crown,
  ArrowUpRight,
  Building2,
} from 'lucide-react';
import { Badge } from '@/components/Badge';
import { formatINR } from '@/lib/client-utils';
import type { OperatingCalendarPhase, Site } from '@/lib/types';

interface DashboardSite extends Site {
  pendingPunches: number;
  todayPresent: number;
  overrideCount: number;
  forkliftsRunning: number;
}

interface DashboardData {
  today: string;
  month: string;
  kpis: {
    totalSites: number;
    activeOperators: number;
    activeSupervisors: number;
    exitedEmployees: number;
    age58PlusCount: number;
    pendingPunches: number;
    outsideGeofencePending: number;
    supervisorOverrides: number;
    totalForklifts: number;
    runningForklifts: number;
    pendingAdvancesTotal: number;
    anomalyErrors: number;
    anomalyWarnings: number;
  };
  currentPhase: OperatingCalendarPhase;
  sites: DashboardSite[];
}

const SITE_ICON_COLORS = [
  'bg-[#ddeaff] text-[#2563eb]',
  'bg-[#e6e8ff] text-[#4f46e5]',
  'bg-[#d4f7e7] text-[#0b8a56]',
  'bg-[#fef1cf] text-[#c2730b]',
  'bg-[#ffe0e3] text-[#d13349]',
  'bg-[#e0f2fe] text-[#0369a1]',
  'bg-[#f3e8ff] text-[#7c3aed]',
];

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [cycleTab, setCycleTab] = useState<'all' | 'standard' | 'anatatech'>('all');
  const [siteSearch, setSiteSearch] = useState('');

  useEffect(() => {
    fetch('/api/dashboard')
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="frost-card py-16 text-center text-sm font-medium text-[#5a6b89]">
        Loading 7-site operations dashboard...
      </div>
    );
  }

  const { kpis, currentPhase, sites } = data;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';

  const standardSites = sites.filter((s) => s.billingCycle === 'standard');
  const anatatechSites = sites.filter((s) => s.billingCycle === 'anatatech');

  const filteredSites = sites.filter((s) => {
    if (cycleTab !== 'all' && s.billingCycle !== cycleTab) return false;
    if (siteSearch.trim() && !s.name.toLowerCase().includes(siteSearch.toLowerCase())) return false;
    return true;
  });

  // Donut breakdown numbers
  const totalTodayPresent = sites.reduce((sum, s) => sum + s.todayPresent, 0);
  const donutApproved = Math.max(1, totalTodayPresent - kpis.pendingPunches);
  const donutPending = kpis.pendingPunches;
  const donutOverrides = kpis.supervisorOverrides;
  const donutTotal = donutApproved + donutPending + donutOverrides;

  const pct = (n: number) => Math.round((n / Math.max(1, donutTotal)) * 100);
  const r = 42;
  const circ = 2 * Math.PI * r;
  const lenApproved = (donutApproved / donutTotal) * circ;
  const lenPending = (donutPending / donutTotal) * circ;
  const lenOverrides = (donutOverrides / donutTotal) * circ;

  // Top 3 sites by operators
  const topSites = [...sites]
    .sort((a, b) => (b.activeOperatorCount ?? 0) - (a.activeOperatorCount ?? 0))
    .slice(0, 3);

  const fleetPct = Math.round((kpis.runningForklifts / Math.max(1, kpis.totalForklifts)) * 100);

  return (
    <div className="space-y-5">
      {/* Main 12-col Reference Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN (8 cols) */}
        <div className="xl:col-span-8 space-y-5 min-w-0">
          {/* Greeting Hero Card + 4 Embedded KPI Mini-Cards */}
          <section className="frost-card p-5 sm:p-6 relative overflow-hidden">
            {/* Soft blue ambient wave decoration */}
            <div className="pointer-events-none absolute -right-16 -top-16 h-60 w-60 rounded-full bg-gradient-to-br from-[#bfdbfe]/60 to-[#c7d2fe]/50 blur-2xl" />
            <div className="pointer-events-none absolute right-24 bottom-0 h-32 w-48 rounded-full bg-[#dbeafe]/40 blur-2xl" />

            <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
              <div>
                <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-navy-900 leading-tight">
                  {greeting}, Mansoor Sheik
                </h1>
                <p className="text-[13px] font-medium text-[#5a6b89] mt-1">
                  Here&apos;s what&apos;s happening across your 7 industrial sites today •{' '}
                  <span className="text-[#2563eb] font-bold">{currentPhase.title}</span>
                </p>
              </div>

              {/* Crisp soft-3D style industrial crate / forklift emblem */}
              <div className="hidden sm:flex shrink-0 items-center justify-center w-28 h-20">
                <svg viewBox="0 0 120 88" className="w-full h-full drop-shadow-[0_10px_14px_rgba(37,99,235,0.18)]">
                  <defs>
                    <linearGradient id="boxTop" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#fde68a" />
                      <stop offset="100%" stopColor="#f5b963" />
                    </linearGradient>
                    <linearGradient id="boxFront" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f6b963" />
                      <stop offset="100%" stopColor="#d99442" />
                    </linearGradient>
                    <linearGradient id="boxSide" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#e29d4c" />
                      <stop offset="100%" stopColor="#b8732a" />
                    </linearGradient>
                  </defs>
                  {/* Soft shadow oval */}
                  <ellipse cx="62" cy="78" rx="40" ry="7" fill="#93c5fd" opacity="0.38" />
                  {/* Cardboard industrial cargo box matching reference warmth */}
                  <polygon points="60,12 104,28 60,44 16,28" fill="url(#boxTop)" />
                  <polygon points="16,28 60,44 60,76 16,60" fill="url(#boxFront)" />
                  <polygon points="60,44 104,28 104,60 60,76" fill="url(#boxSide)" />
                  {/* Tape strip */}
                  <polygon points="52,15 68,20 34,34 25,31" fill="#fff7ed" opacity="0.45" />
                  {/* Smile/Skyline curve */}
                  <path d="M27 51 Q39 60 51 54" stroke="#1e293b" strokeWidth="2.8" strokeLinecap="round" fill="none" />
                  <circle cx="82" cy="52" r="5" fill="#3b82f6" opacity="0.85" />
                  <path d="M79.5 52 L81.5 54 L85 50" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" fill="none" />
                </svg>
              </div>
            </div>

            {/* 4 Embedded KPI Mini-Cards — spacious on phone screens */}
            <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <HeroKpi
                href="/admin/employees"
                icon={Users}
                iconBg="bg-[#ddeaff] text-[#2563eb]"
                label="Active Operators"
                value={String(kpis.activeOperators)}
                trend={`+${kpis.activeSupervisors} Supervisors`}
                trendTone="green"
              />
              <HeroKpi
                href="/admin/attendance"
                icon={Clock}
                iconBg="bg-[#d4f7e7] text-[#059669]"
                label="Pending Punches"
                value={String(kpis.pendingPunches)}
                trend={`${kpis.outsideGeofencePending} Outside Zone`}
                trendTone={kpis.pendingPunches > 0 ? 'amber' : 'green'}
              />
              <HeroKpi
                href="/admin/attendance"
                icon={Wrench}
                iconBg="bg-[#e6e8ff] text-[#4f46e5]"
                label="Forklifts Running"
                value={`${kpis.runningForklifts}/${kpis.totalForklifts}`}
                trend={`↑ ${fleetPct}% Fleet`}
                trendTone="green"
              />
              <HeroKpi
                href="/admin/advances"
                icon={Wallet}
                iconBg="bg-[#e0f2fe] text-[#0284c7]"
                label="Pending Advances"
                value={formatINR(kpis.pendingAdvancesTotal)}
                trend={`${kpis.anomalyErrors} PF/ESI Alerts`}
                trendTone={kpis.anomalyErrors > 0 ? 'rose' : 'green'}
              />
            </div>
          </section>

          {/* Main Table Card — 7 Industrial Client Sites (mirrors "Product Listings" card) */}
          <section className="frost-card overflow-hidden">
            <div className="p-5 pb-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-[17px] font-bold text-navy-900 tracking-tight">
                    Client Sites Overview
                  </h2>
                  <p className="text-xs font-medium text-[#6c7f9e]">
                    Manage manpower, dual billing cycles, and live forklift deployment.
                  </p>
                </div>

                <div className="relative w-full sm:w-56">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#7c8ea8]" />
                  <input
                    type="search"
                    value={siteSearch}
                    onChange={(e) => setSiteSearch(e.target.value)}
                    placeholder="Search sites..."
                    className="w-full h-9 rounded-full frost-input pl-9 pr-3 text-xs font-medium placeholder:text-[#8ea0bb]"
                  />
                </div>
              </div>

              {/* Filter Pill Tabs */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setCycleTab('all')}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                    cycleTab === 'all'
                      ? 'frost-btn-primary'
                      : 'bg-white/75 text-[#526787] border border-[#dce7fa] hover:bg-white'
                  }`}
                >
                  All ({sites.length})
                </button>
                <button
                  onClick={() => setCycleTab('standard')}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                    cycleTab === 'standard'
                      ? 'frost-btn-primary'
                      : 'bg-white/75 text-[#526787] border border-[#dce7fa] hover:bg-white'
                  }`}
                >
                  Standard Cycle ({standardSites.length})
                </button>
                <button
                  onClick={() => setCycleTab('anatatech')}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                    cycleTab === 'anatatech'
                      ? 'frost-btn-primary'
                      : 'bg-white/75 text-[#526787] border border-[#dce7fa] hover:bg-white'
                  }`}
                >
                  Anatatech 16th–15th ({anatatechSites.length})
                </button>
              </div>
            </div>

            {/* Mobile Stacked Site Cards (< md) for clean breathing space */}
            <div className="md:hidden divide-y divide-[#e2ecfc]">
              {filteredSites.map((s, idx) => {
                const iconCls = SITE_ICON_COLORS[idx % SITE_ICON_COLORS.length];
                return (
                  <div key={s.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${iconCls} font-bold text-xs shadow-sm`}
                        >
                          {s.code}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[15px] font-bold text-navy-900 truncate">{s.name}</p>
                          <p className="text-xs font-medium text-[#4f6280] mt-0.5">
                            {s.billingCycle === 'anatatech' ? '16th – 15th' : '1st – End'} • {s.radiusMeters}m
                          </p>
                        </div>
                      </div>
                      {s.overrideCount > 0 ? (
                        <Badge tone="amber">{s.overrideCount} Override</Badge>
                      ) : (
                        <Badge tone="green">Active</Badge>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-2.5 pt-1 text-center">
                      <div className="rounded-xl bg-white/75 py-2 px-1">
                        <p className="text-xs font-medium text-[#4f6280]">Operators</p>
                        <p className="text-base font-bold text-navy-900 tabular-nums mt-0.5">
                          {s.activeOperatorCount ?? 0}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white/75 py-2 px-1">
                        <p className="text-xs font-medium text-[#4f6280]">Forklifts</p>
                        <p className="text-base font-bold text-navy-900 tabular-nums mt-0.5">
                          {s.forkliftsRunning}/{s.forkliftCount}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white/75 py-2 px-1">
                        <p className="text-xs font-medium text-[#4f6280]">Pending</p>
                        <p className="text-base font-bold text-[#924f00] tabular-nums mt-0.5">
                          {s.pendingPunches}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Full Table (md+) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="text-left text-[11px] font-bold uppercase tracking-wider text-[#647999] border-y border-[#e2ecfc]">
                    <th className="px-5 py-3">Client Site</th>
                    <th className="px-3 py-3">Billing Cycle</th>
                    <th className="px-3 py-3 text-right">Operators</th>
                    <th className="px-3 py-3 text-right">Forklifts</th>
                    <th className="px-3 py-3 text-center">Status</th>
                    <th className="px-5 py-3 text-right">Pending</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e6effc]">
                  {filteredSites.map((s, idx) => {
                    const iconCls = SITE_ICON_COLORS[idx % SITE_ICON_COLORS.length];
                    return (
                      <tr key={s.id} className="transition hover:bg-[#edf4ff]/65">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <div
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${iconCls} font-bold text-xs shadow-sm`}
                            >
                              {s.code}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-navy-900 truncate">{s.name}</p>
                              <p className="text-[11px] font-medium text-[#7c8ea8]">
                                {s.supervisorCount ?? 0} Sup
                                {s.id === 'sungwoo' || s.id === 'tafe' ? ' (shared)' : ''} • {s.radiusMeters}m
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3.5">
                          <span className="text-xs font-medium text-[#526787]">
                            {s.billingCycle === 'anatatech' ? '16th – 15th' : '1st – End'}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-right font-bold tabular-nums text-navy-900">
                          {s.activeOperatorCount ?? 0}
                        </td>
                        <td className="px-3 py-3.5 text-right font-bold tabular-nums text-[#526787]">
                          {s.forkliftsRunning}/{s.forkliftCount}
                        </td>
                        <td className="px-3 py-3.5 text-center">
                          {s.overrideCount > 0 ? (
                            <Badge tone="amber">{s.overrideCount} Override</Badge>
                          ) : (
                            <Badge tone="green">Active</Badge>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {s.pendingPunches > 0 ? (
                            <Badge tone="amber">{s.pendingPunches}</Badge>
                          ) : (
                            <Badge tone="slate">0</Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Bottom 2-Card Split: Attendance Donut Overview + Recent Activity */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Donut Card (mirrors "Inventory Overview") */}
            <section className="frost-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-bold text-navy-900">Attendance Overview</h3>
                <Link
                  href="/admin/attendance"
                  className="rounded-full bg-white/80 border border-[#dce7fa] px-3 py-1 text-[11px] font-bold text-[#526787] hover:text-[#2563eb]"
                >
                  Today
                </Link>
              </div>
              <div className="flex items-center justify-between gap-4">
                <div className="relative h-28 w-28 shrink-0">
                  <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
                    <circle cx="55" cy="55" r={r} fill="none" stroke="#e4eefc" strokeWidth="12" />
                    <circle
                      cx="55"
                      cy="55"
                      r={r}
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="12"
                      strokeDasharray={`${lenApproved} ${circ}`}
                      strokeLinecap="round"
                    />
                    <circle
                      cx="55"
                      cy="55"
                      r={r}
                      fill="none"
                      stroke="#f59e0b"
                      strokeWidth="12"
                      strokeDasharray={`${lenPending} ${circ}`}
                      strokeDashoffset={-lenApproved}
                      strokeLinecap="round"
                    />
                    <circle
                      cx="55"
                      cy="55"
                      r={r}
                      fill="none"
                      stroke="#6366f1"
                      strokeWidth="12"
                      strokeDasharray={`${lenOverrides} ${circ}`}
                      strokeDashoffset={-(lenApproved + lenPending)}
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-lg font-bold text-navy-900 tabular-nums leading-none">
                      {donutTotal}
                    </span>
                    <span className="text-[10px] font-medium text-[#7c8ea8] mt-0.5">Total Logs</span>
                  </div>
                </div>

                <div className="flex-1 space-y-2.5 text-xs">
                  <LegendRow color="bg-[#10b981]" label="Approved" val={`${donutApproved} (${pct(donutApproved)}%)`} />
                  <LegendRow color="bg-[#f59e0b]" label="Pending" val={`${donutPending} (${pct(donutPending)}%)`} />
                  <LegendRow color="bg-[#6366f1]" label="Overrides" val={`${donutOverrides} (${pct(donutOverrides)}%)`} />
                </div>
              </div>
            </section>

            {/* Recent Activity Card */}
            <section className="frost-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-bold text-navy-900">Operations Alerts</h3>
                <Link
                  href="/admin/compliance"
                  className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#2563eb] hover:underline"
                >
                  View all <ChevronRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="space-y-2.5">
                <ActivityItem
                  icon={Clock}
                  iconCls="bg-[#ddeaff] text-[#2563eb]"
                  title={`${kpis.pendingPunches} punches awaiting approval`}
                  sub={`${kpis.outsideGeofencePending} flagged outside geofence`}
                />
                <ActivityItem
                  icon={AlertTriangle}
                  iconCls="bg-[#ffe0e3] text-[#d13349]"
                  title={`${kpis.anomalyErrors} PF/ESI errors detected`}
                  sub={`${kpis.anomalyWarnings} format warning(s)`}
                />
                <ActivityItem
                  icon={ShieldAlert}
                  iconCls="bg-[#e6e8ff] text-[#4f46e5]"
                  title={`${kpis.supervisorOverrides} supervisor override(s)`}
                  sub="Tagged for Admin audit review"
                />
                <ActivityItem
                  icon={Users}
                  iconCls="bg-[#d4f7e7] text-[#0b8a56]"
                  title={`${kpis.age58PlusCount} employee(s) aged 58+`}
                  sub="EPS auto-set to ₹0 in ECR"
                />
              </div>
            </section>
          </div>
        </div>

        {/* RIGHT COLUMN (4 cols) */}
        <div className="xl:col-span-4 space-y-5">
          {/* Quick Actions Card (mirrors reference) */}
          <section className="frost-card p-5 space-y-3">
            <h3 className="text-[15px] font-bold text-navy-900">Quick Actions</h3>
            <div className="space-y-2">
              <QuickAction
                href="/admin/employees"
                icon={UserPlus}
                title="Add New Operator"
                sub="Create KYC & salary record"
              />
              <QuickAction
                href="/admin/advances"
                icon={Wallet}
                title="Record Advance"
                sub="Cash, UPI, or Bank disbursement"
              />
              <QuickAction
                href="/admin/payroll"
                icon={Banknote}
                title="Dual-Cycle Payroll"
                sub="1st–End & 16th–15th bank payout"
              />
              <QuickAction
                href="/admin/compliance"
                icon={FileCheck2}
                title="PF / ESI & ECR Pack"
                sub="Export 11-field #~# ECR file"
              />
            </div>
          </section>

          {/* Payroll & Attendance Sparkline Card (mirrors "Sales Performance") */}
          <section className="frost-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-navy-900">Fleet Availability</h3>
              <span className="text-[11px] font-medium text-[#7c8ea8]">Last 7 days</span>
            </div>
            <div>
              <p className="text-[28px] font-bold text-navy-900 tabular-nums leading-tight">
                {kpis.runningForklifts} / {kpis.totalForklifts}
              </p>
              <p className="inline-flex items-center gap-1 text-xs font-bold text-[#059669] mt-0.5">
                <TrendingUp className="h-3.5 w-3.5" /> {fleetPct}% operational across sites
              </p>
            </div>
            <svg viewBox="0 0 320 96" className="w-full h-24 overflow-visible">
              <defs>
                <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity="0.02" />
                </linearGradient>
                <linearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#60a5fa" />
                  <stop offset="50%" stopColor="#3b82f6" />
                  <stop offset="100%" stopColor="#6366f1" />
                </linearGradient>
              </defs>
              <path
                d="M0,74 C32,68 48,48 78,54 C108,60 128,42 160,46 C192,50 212,26 242,32 C272,38 292,16 320,14 L320,96 L0,96 Z"
                fill="url(#areaGrad)"
              />
              <path
                d="M0,74 C32,68 48,48 78,54 C108,60 128,42 160,46 C192,50 212,26 242,32 C272,38 292,16 320,14"
                fill="none"
                stroke="url(#lineGrad)"
                strokeWidth="3"
                strokeLinecap="round"
              />
              {[
                { x: 78, y: 54 },
                { x: 160, y: 46 },
                { x: 242, y: 32 },
                { x: 318, y: 14 },
              ].map((pt, i) => (
                <circle key={i} cx={pt.x} cy={pt.y} r="4" fill="#ffffff" stroke="#2563eb" strokeWidth="2.5" />
              ))}
            </svg>
          </section>

          {/* Top Sites Card (mirrors "Top Categories") */}
          <section className="frost-card p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-navy-900">Top Sites</h3>
              <Link
                href="/admin/employees"
                className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#2563eb] hover:underline"
              >
                View all <ChevronRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="space-y-3">
              {topSites.map((s, i) => {
                const share = Math.round(
                  ((s.activeOperatorCount ?? 0) / Math.max(1, kpis.activeOperators)) * 100
                );
                const iconBg = [
                  'bg-[#ddeaff] text-[#2563eb]',
                  'bg-[#fef1cf] text-[#c2730b]',
                  'bg-[#e6e8ff] text-[#4f46e5]',
                ][i];
                return (
                  <div key={s.id} className="flex items-center gap-3">
                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
                      <Building2 className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-navy-900 truncate">{s.name}</span>
                        <span className="font-bold text-navy-800 tabular-nums">{share}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#e4eefc] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#60a5fa] to-[#2563eb]"
                          style={{ width: `${Math.min(100, Math.max(8, share))}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Soft Gradient Action Card (mirrors "Grow Your Business") */}
          <section className="rounded-3xl p-5 bg-gradient-to-br from-[#dcebff] via-[#e4e9ff] to-[#d9e7ff] border border-white/90 shadow-frost space-y-3 relative overflow-hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fef3c7] text-[#f59e0b] shadow-sm">
              <Crown className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-[15px] font-bold text-navy-900">Operating Calendar</h3>
              <p className="text-xs font-medium text-[#526787] mt-1 leading-relaxed">
                Track Standard (1st–3rd close) & Anatatech (16th–17th close) deadlines effortlessly.
              </p>
            </div>
            <Link
              href="/admin/billing"
              className="inline-flex items-center gap-1.5 rounded-full frost-btn-primary px-4 py-2 text-xs font-bold"
            >
              Open Calendar <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </section>
        </div>
      </div>

      {/* Bottom Full-Width Banner (mirrors "Optimize Your Listings") */}
      <section className="frost-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-white/85 via-[#edf4ff]/85 to-[#e4edff]/90">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white shadow-frost-sm border border-[#dbe6fa] text-[#2563eb]">
            <FileCheck2 className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-[15px] font-bold text-navy-900">Prepare Monthly Statutory Pack</h3>
            <p className="text-xs font-medium text-[#5a6b89] mt-0.5">
              One-click Master Verification Sheet, EPF ECR (#~# with ₹25,000 ceiling), ESIC Sheet & Anomaly Report.
            </p>
          </div>
        </div>
        <Link
          href="/admin/compliance"
          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-white border border-[#cfe0fa] px-5 py-2.5 text-xs font-bold text-[#2563eb] shadow-frost-sm hover:bg-[#eff5ff] shrink-0 transition"
        >
          Generate Compliance Pack <ChevronRight className="h-4 w-4" />
        </Link>
      </section>
    </div>
  );
}

function HeroKpi({
  href,
  icon: Icon,
  iconBg,
  label,
  value,
  trend,
  trendTone,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  label: string;
  value: string;
  trend: string;
  trendTone: 'green' | 'amber' | 'rose';
}) {
  const trendCls =
    trendTone === 'green'
      ? 'text-[#059669]'
      : trendTone === 'amber'
        ? 'text-[#c2730b]'
        : 'text-[#d13349]';

  return (
    <Link
      href={href}
      className="frost-inner p-4 hover:bg-white hover:-translate-y-0.5 transition flex flex-col gap-2.5"
    >
      <div className="flex items-center gap-3">
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${iconBg}`}>
          <Icon className="h-5 w-5" />
        </div>
        <span className="text-xs font-semibold text-[#4f6280] leading-snug">{label}</span>
      </div>
      <div className="pl-1 space-y-0.5">
        <p className="text-[22px] font-bold text-navy-900 tabular-nums leading-tight">{value}</p>
        <p className={`text-xs font-semibold leading-snug ${trendCls}`}>{trend}</p>
      </div>
    </Link>
  );
}

function QuickAction({
  href,
  icon: Icon,
  title,
  sub,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  sub: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-2xl p-2.5 hover:bg-white/80 transition group"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#e6e8ff] text-[#4f46e5] group-hover:scale-105 transition">
        <Icon className="h-4.5 w-4.5" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-bold text-navy-900 truncate">{title}</p>
        <p className="text-[11px] font-medium text-[#7c8ea8] truncate">{sub}</p>
      </div>
      <ChevronRight className="h-4 w-4 text-[#8ea0bb] group-hover:text-[#2563eb] shrink-0" />
    </Link>
  );
}

function LegendRow({ color, label, val }: { color: string; label: string; val: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="inline-flex items-center gap-2 font-medium text-[#526787]">
        <span className={`h-2.5 w-2.5 rounded-full ${color}`} />
        {label}
      </span>
      <span className="font-bold text-navy-900 tabular-nums">{val}</span>
    </div>
  );
}

function ActivityItem({
  icon: Icon,
  iconCls,
  title,
  sub,
}: {
  icon: React.ComponentType<{ className?: string }>;
  iconCls: string;
  title: string;
  sub: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl p-2 hover:bg-white/60 transition">
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${iconCls}`}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold text-navy-900 truncate">{title}</p>
        <p className="text-[11px] font-medium text-[#7c8ea8] truncate">{sub}</p>
      </div>
    </div>
  );
}
