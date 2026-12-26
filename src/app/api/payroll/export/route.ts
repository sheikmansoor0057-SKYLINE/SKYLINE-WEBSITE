import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { requireRole } from '@/lib/auth';
import {
  dbGetAdvances,
  dbGetAllDeductions,
  dbGetAttendance,
  dbGetEmployees,
  dbGetSetting,
  dbGetSites,
} from '@/lib/store';
import { computePayrollRun, DEFAULT_EPF_WAGE_CEILING } from '@/lib/payroll';
import { buildBankPayoutRows, toCsv } from '@/lib/compliance';
import { getCurrentMonth } from '@/lib/cycles';
import type { CycleType } from '@/lib/types';

export async function GET(req: NextRequest) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const month = /^\d{4}-\d{2}$/.test(req.nextUrl.searchParams.get('month') || '')
    ? req.nextUrl.searchParams.get('month')!
    : getCurrentMonth();
  const cycle: CycleType = req.nextUrl.searchParams.get('cycle') === 'anatatech' ? 'anatatech' : 'standard';
  const format = req.nextUrl.searchParams.get('format') === 'xlsx' ? 'xlsx' : 'csv';

  const [ceilingStr, sites, employees, attendance, advances, deductions] = await Promise.all([
    dbGetSetting('epf_wage_ceiling', String(DEFAULT_EPF_WAGE_CEILING)),
    dbGetSites(false),
    dbGetEmployees(),
    dbGetAttendance({ status: 'approved', limit: 2000 }),
    dbGetAdvances(),
    dbGetAllDeductions(),
  ]);

  const epfWageCeiling = Number(ceilingStr) || DEFAULT_EPF_WAGE_CEILING;
  const siteMap = new Map(sites.map((s) => [s.id, { name: s.name, billingCycle: s.billingCycle }]));

  const advTotals = new Map<string, number>();
  for (const a of advances) {
    if (a.status !== 'Approved') continue;
    advTotals.set(a.employeeId, (advTotals.get(a.employeeId) ?? 0) + a.amount);
  }
  const priorDedMap = new Map<string, number>();
  const deductionOverrideMap = new Map<string, number>();
  for (const d of deductions) {
    if (d.month === month && d.cycle === cycle) deductionOverrideMap.set(d.employeeId, d.advanceDeduction);
    else priorDedMap.set(d.employeeId, (priorDedMap.get(d.employeeId) ?? 0) + d.advanceDeduction);
  }
  const pendingAdvanceMap = new Map<string, number>();
  for (const [empId, total] of advTotals) {
    pendingAdvanceMap.set(empId, Math.max(0, total - (priorDedMap.get(empId) ?? 0)));
  }

  const summary = computePayrollRun({
    month,
    cycle,
    employees,
    siteMap,
    attendance,
    pendingAdvanceMap,
    deductionOverrideMap,
    epfWageCeiling,
  });

  const payoutRows = buildBankPayoutRows(summary.rows, month);
  const baseName = `Skyline-Bank-Payout-${cycle}-${month}`;

  if (format === 'xlsx') {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(payoutRows), 'Bank Payout');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${baseName}.xlsx"`,
      },
    });
  }

  return new NextResponse(toCsv(payoutRows as unknown as Array<Record<string, unknown>>), {
    headers: {
      'Content-Type': 'text/csv;charset=utf-8',
      'Content-Disposition': `attachment; filename="${baseName}.csv"`,
    },
  });
}
