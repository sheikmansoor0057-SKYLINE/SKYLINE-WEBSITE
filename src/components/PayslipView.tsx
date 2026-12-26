'use client';

import React, { useEffect, useState } from 'react';
import { FileText, Download, Printer, ShieldCheck } from 'lucide-react';
import { formatINR, maskTail } from '@/lib/client-utils';
import { getCurrentMonth, formatMonthLong } from '@/lib/cycles';
import type { PayrollEmployeeRow } from '@/lib/types';

export function PayslipView({ roleLabel }: { roleLabel: 'Operator' | 'Supervisor' }) {
  const [month, setMonth] = useState(getCurrentMonth());
  const [payslip, setPayslip] = useState<PayrollEmployeeRow | null>(null);
  const [period, setPeriod] = useState<{ start: string; end: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetch(`/api/payroll?month=${month}`)
      .then(async (r) => {
        if (!r.ok) {
          const d = await r.json().catch(() => ({}));
          throw new Error(d.error || 'Could not load payslip');
        }
        return r.json();
      })
      .then((d) => {
        setPayslip(d.payslip ?? null);
        if (d.periodStart && d.periodEnd) {
          setPeriod({ start: d.periodStart, end: d.periodEnd });
        } else {
          setPeriod(null);
        }
      })
      .catch((err: Error) => {
        setError(err.message);
        setPayslip(null);
      })
      .finally(() => setLoading(false));
  }, [month]);

  const handlePrintPdf = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const handleDownloadHtml = () => {
    if (!payslip) return;
    const totalDeductions = payslip.eeEpf + payslip.eeEsi + payslip.advanceDeduction;
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Skyline Payslip - ${payslip.empCode} - ${month}</title>
<style>
  body { font-family: Roboto, system-ui, -apple-system, sans-serif; color: #121d33; background: #fff; margin: 0; padding: 28px; }
  .slip { max-width: 720px; margin: 0 auto; border: 1.5px solid #cbd5e1; border-radius: 12px; padding: 28px; }
  .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #2563eb; padding-bottom: 14px; margin-bottom: 18px; }
  .brand { font-size: 20px; font-weight: 900; color: #121d33; }
  .brand span { color: #2563eb; }
  .sub { font-size: 12px; color: #4f6280; margin-top: 2px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 24px; font-size: 13px; margin-bottom: 18px; }
  .row { display: flex; justify-content: space-between; border-bottom: 1px solid #eef2f7; padding: 6px 0; }
  .lbl { color: #4f6280; }
  .val { font-weight: 700; font-variant-numeric: tabular-nums; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 12px; }
  .box { border: 1px solid #dce7fa; border-radius: 8px; padding: 14px; }
  .box h3 { margin: 0 0 10px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; color: #2563eb; }
  .net { margin-top: 20px; background: #eff6ff; border: 1.5px solid #bfdbfe; border-radius: 10px; padding: 16px; display: flex; justify-content: space-between; align-items: center; }
  .net .amt { font-size: 26px; font-weight: 900; color: #1d4ed8; font-variant-numeric: tabular-nums; }
  .ftr { margin-top: 26px; display: flex; justify-content: space-between; font-size: 11px; color: #64748b; }
</style>
</head>
<body>
<div class="slip">
  <div class="hdr">
    <div>
      <div class="brand">Skyline <span>Agency Ops</span></div>
      <div class="sub">Industrial Manpower Operations • Official Salary Slip</div>
    </div>
    <div style="text-align:right">
      <div style="font-size:14px;font-weight:800">${formatMonthLong(month)}</div>
      <div class="sub">${period ? `${period.start} to ${period.end}` : month}</div>
    </div>
  </div>
  <div class="grid">
    <div class="row"><span class="lbl">Employee Name</span><span class="val">${payslip.fullName}</span></div>
    <div class="row"><span class="lbl">Employee Code</span><span class="val">${payslip.empCode}</span></div>
    <div class="row"><span class="lbl">Role</span><span class="val">${roleLabel}</span></div>
    <div class="row"><span class="lbl">Client Site</span><span class="val">${payslip.siteName}</span></div>
    <div class="row"><span class="lbl">UAN (PF)</span><span class="val">${payslip.pfApplicable ? maskTail(payslip.uan, 4) : 'N/A'}</span></div>
    <div class="row"><span class="lbl">ESI Number</span><span class="val">${payslip.esiApplicable ? maskTail(payslip.esiNo, 4) : 'N/A'}</span></div>
    <div class="row"><span class="lbl">Paid Days / Cap</span><span class="val">${payslip.paidDays} / ${payslip.paidDaysCap}</span></div>
    <div class="row"><span class="lbl">Incentive Days / OT</span><span class="val">${payslip.incentiveDays} days / ${payslip.otHours}h</span></div>
  </div>
  <div class="cols">
    <div class="box">
      <h3>Earnings</h3>
      <div class="row"><span class="lbl">Basic + DA Earned</span><span class="val">${formatINR(payslip.basicDaEarned)}</span></div>
      <div class="row"><span class="lbl">HRA / Allowances</span><span class="val">${formatINR(payslip.hraEarned)}</span></div>
      <div class="row"><span class="lbl">OT Earnings</span><span class="val">${formatINR(payslip.otAmount)}</span></div>
      <div class="row"><span class="lbl">Incentive Days</span><span class="val">${formatINR(payslip.incentiveAmount)}</span></div>
      <div class="row" style="border:0;padding-top:10px"><span class="val">Gross Wages</span><span class="val">${formatINR(payslip.grossWages)}</span></div>
    </div>
    <div class="box">
      <h3>Deductions</h3>
      <div class="row"><span class="lbl">Employee PF (12%)</span><span class="val">${formatINR(payslip.eeEpf)}</span></div>
      <div class="row"><span class="lbl">Employee ESI (0.75%)</span><span class="val">${formatINR(payslip.eeEsi)}</span></div>
      <div class="row"><span class="lbl">Advance EMI</span><span class="val">${formatINR(payslip.advanceDeduction)}</span></div>
      <div class="row"><span class="lbl">Pending Adv Balance</span><span class="val">${formatINR(payslip.pendingAdvance)}</span></div>
      <div class="row" style="border:0;padding-top:10px"><span class="val">Total Deductions</span><span class="val">${formatINR(totalDeductions)}</span></div>
    </div>
  </div>
  <div class="net">
    <div>
      <div style="font-size:12px;font-weight:700;color:#1e40af;text-transform:uppercase">Net Payable Salary</div>
      <div class="sub">Bank: ${maskTail(payslip.bankAccountNo, 4)} • IFSC: ${payslip.ifsc}</div>
    </div>
    <div class="amt">${formatINR(payslip.netPayable)}</div>
  </div>
  <div class="ftr">
    <span>Computer-generated salary slip by Skyline Agency Ops</span>
    <span>Chairman: Mansoor Sheik</span>
  </div>
</div>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Skyline-Payslip-${payslip.empCode}-${month}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-4">
      {/* Month Selector (hidden when printing) */}
      <div className="no-print flex items-center justify-between bg-white border border-slate-200 rounded-2xl p-4 shadow-sm gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="h-4 w-4 text-[#2563eb] shrink-0" />
          <span className="text-sm font-bold text-navy-900">Payslip Month</span>
        </div>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="min-h-[44px] rounded-xl border border-[#d6e3f7] bg-white px-3 text-sm font-bold text-navy-900"
        />
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-[#4f6280]">
          Calculating payslip...
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-[#ffe0e3] border border-[#ffc0c8] p-5 text-sm font-bold text-[#b91c3c]">
          {error}
        </div>
      ) : !payslip ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-[#4f6280]">
          No payslip summary available for {month}.
        </div>
      ) : (
        <div className="printable-payslip space-y-4">
          {/* Print Header (only visible in Print/PDF) */}
          <div className="hidden print:block border-b-2 border-blue-600 pb-3 mb-4">
            <div className="flex items-start justify-between">
              <div>
                <h1 className="text-xl font-bold text-navy-900">Skyline Agency Ops</h1>
                <p className="text-xs text-slate-600">Official Salary Slip • {roleLabel}</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold text-navy-900">{formatMonthLong(month)}</p>
                <p className="text-xs text-slate-600">
                  {period ? `${period.start} to ${period.end}` : month}
                </p>
              </div>
            </div>
          </div>

          {/* Net Pay Hero */}
          <div className="rounded-2xl bg-slate-900 text-white p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Net Payable ({period ? `${period.start} to ${period.end}` : month})
            </p>
            <p className="text-3xl font-bold tabular-nums mt-1">{formatINR(payslip.netPayable)}</p>
            <p className="text-xs text-slate-300 mt-1">
              {payslip.fullName} • {payslip.empCode} • {payslip.siteName}
            </p>
          </div>

          {/* Download / Print Action Bar (hidden when printing) */}
          <div className="no-print grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full frost-btn-primary px-4 text-xs sm:text-sm font-bold"
            >
              <Printer className="h-4 w-4 shrink-0" />
              Save PDF / Print
            </button>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full bg-white border border-[#cfe0fa] px-4 text-xs sm:text-sm font-bold text-[#1d4ed8] shadow-frost-sm hover:bg-[#eff5ff] transition"
            >
              <Download className="h-4 w-4 shrink-0" />
              Download Slip
            </button>
          </div>

          {/* Shift Breakdown */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl bg-white border border-slate-200 p-3.5 text-center space-y-1">
              <p className="text-xs font-bold text-[#4f6280] leading-tight">Paid Days</p>
              <p className="text-xl font-bold text-navy-900 tabular-nums">{payslip.paidDays}</p>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-3.5 text-center space-y-1">
              <p className="text-xs font-bold text-[#4f6280] leading-tight">Incentive</p>
              <p className="text-xl font-bold text-[#066d42] tabular-nums">{payslip.incentiveDays}</p>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-3.5 text-center space-y-1">
              <p className="text-xs font-bold text-[#4f6280] leading-tight">OT Hours</p>
              <p className="text-xl font-bold text-[#1d4ed8] tabular-nums">{payslip.otHours}h</p>
            </div>
          </div>

          {/* Earnings */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#066d42]">Earnings</h3>
            <Row label="Basic + DA Earned" val={formatINR(payslip.basicDaEarned)} />
            <Row label="HRA / Allowances" val={formatINR(payslip.hraEarned)} />
            <Row label="OT Earnings" val={formatINR(payslip.otAmount)} />
            <Row label="Incentive Days Payout" val={formatINR(payslip.incentiveAmount)} />
            <div className="border-t border-[#e2ecfc] pt-2.5 flex justify-between text-sm font-bold text-navy-900">
              <span>Gross Wages</span>
              <span className="tabular-nums">{formatINR(payslip.grossWages)}</span>
            </div>
          </div>

          {/* Deductions */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#b91c3c]">Deductions</h3>
            <Row label="Employee PF (12%)" val={`-${formatINR(payslip.eeEpf)}`} />
            <Row label="Employee ESI (0.75%)" val={`-${formatINR(payslip.eeEsi)}`} />
            <Row label="Advance EMI Deduction" val={`-${formatINR(payslip.advanceDeduction)}`} />
            <Row label="Pending Advance Balance" val={formatINR(payslip.pendingAdvance)} />
            <div className="border-t border-[#e2ecfc] pt-2.5 flex justify-between text-sm font-bold text-[#b91c3c]">
              <span>Total Deductions</span>
              <span className="tabular-nums">
                -{formatINR(payslip.eeEpf + payslip.eeEsi + payslip.advanceDeduction)}
              </span>
            </div>
          </div>

          {/* Statutory & Bank Mask Summary */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#066d42]">
              <ShieldCheck className="h-4 w-4" /> Private Payslip Record
            </p>
            <Row label="UAN (PF)" val={payslip.pfApplicable ? maskTail(payslip.uan, 4) : 'Not Applicable'} />
            <Row label="ESI Number" val={payslip.esiApplicable ? maskTail(payslip.esiNo, 4) : 'Not Applicable'} />
            <Row label="Bank Account" val={maskTail(payslip.bankAccountNo, 4)} />
            <Row label="IFSC" val={payslip.ifsc || '—'} />
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, val }: { label: string; val: string }) {
  return (
    <div className="flex justify-between gap-3 text-sm">
      <span className="text-[#4f6280] font-medium">{label}</span>
      <span className="font-bold text-navy-900 tabular-nums">{val}</span>
    </div>
  );
}
