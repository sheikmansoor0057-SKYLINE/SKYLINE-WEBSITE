import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { requireRole } from '@/lib/auth';
import { getDb, getSetting, mapAttendance, mapEmployee } from '@/lib/db';
import { computePayrollRun, DEFAULT_EPF_WAGE_CEILING } from '@/lib/payroll';
import { buildBankPayoutRows, toCsv } from '@/lib/compliance';
import { getCurrentMonth } from '@/lib/cycles';
import type { CycleType } from '@/lib/types';

export async function GET(req: NextRequest) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const db = getDb();
  const month = /^\d{4}-\d{2}$/.test(req.nextUrl.searchParams.get('month') || '')
    ? req.nextUrl.searchParams.get('month')!
    : getCurrentMonth();
  const cycle: CycleType = req.nextUrl.searchParams.get('cycle') === 'anatatech' ? 'anatatech' : 'standard';
  const format = req.nextUrl.searchParams.get('format') === 'xlsx' ? 'xlsx' : 'csv';
  const epfWageCeiling = Number(getSetting(db, 'epf_wage_ceiling', String(DEFAULT_EPF_WAGE_CEILING))) || DEFAULT_EPF_WAGE_CEILING;

  const siteRows = db.prepare('SELECT id, name, billing_cycle FROM sites').all() as Array<{
    id: string;
    name: string;
    billing_cycle: CycleType;
  }>;
  const siteMap = new Map(siteRows.map((s) => [s.id, { name: s.name, billingCycle: s.billing_cycle }]));
  const employees = (
    db.prepare('SELECT e.*, s.name AS site_name, s.billing_cycle FROM employees e JOIN sites s ON s.id = e.site_id').all() as Array<Record<string, unknown>>
  ).map(mapEmployee);
  const attendance = (
    db.prepare("SELECT * FROM attendance WHERE status = 'approved'").all() as Array<Record<string, unknown>>
  ).map(mapAttendance);

  const advTotals = db
    .prepare("SELECT employee_id, SUM(amount) AS total FROM advances WHERE status = 'Approved' GROUP BY employee_id")
    .all() as Array<{ employee_id: string; total: number }>;
  const priorDedTotals = db
    .prepare('SELECT employee_id, SUM(advance_deduction) AS total FROM payroll_deductions WHERE NOT (month = ? AND cycle = ?) GROUP BY employee_id')
    .all(month, cycle) as Array<{ employee_id: string; total: number }>;
  const priorDedMap = new Map(priorDedTotals.map((r) => [r.employee_id, Number(r.total || 0)]));
  const pendingAdvanceMap = new Map<string, number>();
  for (const r of advTotals) {
    pendingAdvanceMap.set(r.employee_id, Math.max(0, Number(r.total || 0) - (priorDedMap.get(r.employee_id) ?? 0)));
  }

  const dedOverrides = db
    .prepare('SELECT employee_id, advance_deduction FROM payroll_deductions WHERE month = ? AND cycle = ?')
    .all(month, cycle) as Array<{ employee_id: string; advance_deduction: number }>;
  const deductionOverrideMap = new Map(dedOverrides.map((d) => [d.employee_id, Number(d.advance_deduction || 0)]));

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
    const ws = XLSX.utils.json_to_sheet(payoutRows);
    XLSX.utils.book_append_sheet(wb, ws, 'Bank Payout');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${baseName}.xlsx"`,
      },
    });
  }

  const csv = toCsv(payoutRows as unknown as Array<Record<string, unknown>>);
  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv;charset=utf-8',
      'Content-Disposition': `attachment; filename="${baseName}.csv"`,
    },
  });
}
