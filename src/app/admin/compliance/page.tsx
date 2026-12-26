'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { FileCheck2, Download, AlertTriangle, CheckCircle2, FileSpreadsheet, FileText } from 'lucide-react';
import { Badge } from '@/components/Badge';
import { formatINR } from '@/lib/client-utils';
import { getCurrentMonth } from '@/lib/cycles';
import type { ComplianceAnomaly } from '@/lib/types';

interface ComplianceResponse {
  month: string;
  cycle: string;
  epfWageCeiling: number;
  stats: {
    totalEmployees: number;
    pfMembers: number;
    age58PlusCount: number;
    esiMembers: number;
    zeroDayEsicCount: number;
    errorCount: number;
    warningCount: number;
    totalEeEpf: number;
    totalEps: number;
    totalErDiff: number;
    totalEeEsi: number;
    totalErEsi: number;
  };
  ecrPreviewLines: string[];
  anomalies: ComplianceAnomaly[];
}

export default function AdminCompliancePage() {
  const [month, setMonth] = useState(getCurrentMonth());
  const [cycle, setCycle] = useState<'all' | 'standard' | 'anatatech'>('all');
  const [data, setData] = useState<ComplianceResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/compliance?month=${month}&cycle=${cycle}`);
    if (res.ok) setData(await res.json());
    setLoading(false);
  }, [month, cycle]);

  useEffect(() => {
    load();
  }, [load]);

  const exportUrl = (type: string) => `/api/compliance/export?month=${month}&cycle=${cycle}&type=${type}`;

  return (
    <div className="space-y-5">
      {/* Header Control */}
      <div className="rounded-2xl bg-slate-900 text-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400">
            <FileCheck2 className="h-4 w-4" /> One-Click PF & ESI Compliance Pack Generator
          </p>
          <h2 className="text-xl font-black mt-0.5">
            EPF ECR (#~#) • ESIC Monthly • Master Verification • Anomalies
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Statutory deadline: <strong>15th of every month</strong> • EPF Wage Ceiling: <strong>₹{data?.epfWageCeiling ?? 25000}</strong> • Age 58+ automatically sets EPS = 0
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={cycle}
            onChange={(e) => setCycle(e.target.value as 'all' | 'standard' | 'anatatech')}
            className="min-h-[42px] rounded-xl bg-slate-800 border border-slate-700 px-3 text-xs font-bold text-white"
          >
            <option value="all">All 7 Sites (Combined Filing)</option>
            <option value="standard">Standard Cycle (6 Sites)</option>
            <option value="anatatech">Anatatech Cycle Only</option>
          </select>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="min-h-[42px] rounded-xl bg-slate-800 border border-slate-700 px-3 text-xs font-bold text-white"
          />
        </div>
      </div>

      {/* 4 Export Artifact Cards */}
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <PackCard
          title="1. Master Verification Sheet"
          desc="Site-by-site breakdown: UAN, ESI, Paid Days, NCP, Gross, EPF/EPS/EDLI, EE & ER shares."
          icon={FileSpreadsheet}
          actions={[
            { label: 'CSV', href: exportUrl('master-csv'), cls: 'bg-slate-900 text-white' },
            { label: 'Excel (.xlsx)', href: exportUrl('master-xlsx'), cls: 'bg-emerald-600 text-white' },
          ]}
        />
        <PackCard
          title="2. EPF ECR Upload (.txt)"
          desc="Exact 11-field #~# delimited format with ₹25,000 ceiling & EPS=0 for age 58+."
          icon={FileText}
          actions={[
            { label: 'Download ECR .txt', href: exportUrl('ecr'), cls: 'bg-amber-500 text-slate-950' },
          ]}
        />
        <PackCard
          title="3. ESIC Contribution Sheet"
          desc="IP Number, IP Name, Days Worked, Wages, Reason Code (0-day/exited), Last Working Day."
          icon={FileSpreadsheet}
          actions={[
            { label: 'CSV', href: exportUrl('esic-csv'), cls: 'bg-slate-900 text-white' },
            { label: 'Excel (.xlsx)', href: exportUrl('esic-xlsx'), cls: 'bg-sky-700 text-white' },
          ]}
        />
        <PackCard
          title="4. Exception & Anomaly Report"
          desc="Missing UAN/ESI, invalid lengths, duplicates, & multi-site attendance in same month."
          icon={AlertTriangle}
          actions={[
            { label: 'Download CSV', href: exportUrl('anomalies-csv'), cls: 'bg-rose-700 text-white' },
          ]}
        />
      </div>

      {loading || !data ? (
        <p className="text-center text-xs text-slate-500 py-8">Generating compliance pack preview...</p>
      ) : (
        <>
          {/* Statutory Totals */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <MiniStat label="PF Members" value={String(data.stats.pfMembers)} sub={`${data.stats.age58PlusCount} Age 58+ (EPS=0)`} />
            <MiniStat label="EE EPF (12%)" value={formatINR(data.stats.totalEeEpf)} sub="Deducted from salary" />
            <MiniStat label="ER EPS + Diff" value={formatINR(data.stats.totalEps + data.stats.totalErDiff)} sub={`EPS ${formatINR(data.stats.totalEps)} • Diff ${formatINR(data.stats.totalErDiff)}`} />
            <MiniStat label="ESI Members" value={String(data.stats.esiMembers)} sub={`${data.stats.zeroDayEsicCount} Zero-Day / Exited`} />
            <MiniStat label="Total ESI (EE+ER)" value={formatINR(data.stats.totalEeEsi + data.stats.totalErEsi)} sub={`EE ${formatINR(data.stats.totalEeEsi)} • ER ${formatINR(data.stats.totalErEsi)}`} />
          </div>

          {/* EPF ECR Raw #~# Preview */}
          <section className="rounded-2xl bg-slate-950 text-emerald-300 border border-slate-800 p-4 shadow-sm">
            <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
              <p className="text-xs font-extrabold text-white">
                EPF ECR Preview (First 20 lines • Exact 11-field #~# format)
              </p>
              <span className="text-[10px] font-mono text-slate-400">
                UAN#~#Member Name#~#Gross#~#EPF#~#EPS#~#EDLI#~#EE#~#EPS Share#~#ER#~#NCP#~#Refund
              </span>
            </div>
            <pre className="text-[11px] font-mono overflow-x-auto leading-relaxed max-h-60">
              {data.ecrPreviewLines.join('\n')}
            </pre>
          </section>

          {/* Exception & Anomaly Report Table */}
          <section className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-sm font-black text-slate-900">
                Exception & Anomaly Report
              </h3>
              <div className="flex items-center gap-2">
                {data.stats.errorCount > 0 ? (
                  <Badge tone="red">{data.stats.errorCount} Error(s)</Badge>
                ) : (
                  <Badge tone="green">
                    <CheckCircle2 className="h-3 w-3" /> 0 Errors
                  </Badge>
                )}
                {data.stats.warningCount > 0 && (
                  <Badge tone="amber">{data.stats.warningCount} Warning(s)</Badge>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-left text-[11px] font-extrabold uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Severity</th>
                    <th className="px-3 py-2.5">Category</th>
                    <th className="px-3 py-2.5">Employee</th>
                    <th className="px-3 py-2.5">Site</th>
                    <th className="px-4 py-2.5">Issue Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.anomalies.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-emerald-700 font-bold">
                        All records passed PF/ESI validation checks!
                      </td>
                    </tr>
                  ) : (
                    data.anomalies.map((a, i) => (
                      <tr key={`${a.employeeId}-${a.category}-${i}`} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5">
                          <Badge tone={a.severity === 'error' ? 'red' : 'amber'}>
                            {a.severity.toUpperCase()}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 font-bold text-slate-900">{a.category}</td>
                        <td className="px-3 py-2.5">
                          <p className="font-bold text-slate-800">{a.employeeName}</p>
                          <p className="text-[11px] text-slate-500">{a.empCode}</p>
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-700">{a.siteName}</td>
                        <td className="px-4 py-2.5 text-slate-700">{a.message}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function PackCard({
  title,
  desc,
  icon: Icon,
  actions,
}: {
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  actions: Array<{ label: string; href: string; cls: string }>;
}) {
  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm flex flex-col justify-between gap-3">
      <div>
        <div className="flex items-center gap-2 text-slate-900">
          <Icon className="h-4.5 w-4.5 text-amber-600 shrink-0" />
          <h3 className="text-sm font-black">{title}</h3>
        </div>
        <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{desc}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {actions.map((a) => (
          <a
            key={a.label}
            href={a.href}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black hover:opacity-90 ${a.cls}`}
          >
            <Download className="h-3.5 w-3.5" /> {a.label}
          </a>
        ))}
      </div>
    </div>
  );
}

function MiniStat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-3.5 shadow-sm">
      <p className="text-[10px] font-bold uppercase text-slate-500">{label}</p>
      <p className="text-lg font-black text-slate-900 tabular-nums mt-0.5">{value}</p>
      <p className="text-[10px] text-slate-500 truncate">{sub}</p>
    </div>
  );
}
