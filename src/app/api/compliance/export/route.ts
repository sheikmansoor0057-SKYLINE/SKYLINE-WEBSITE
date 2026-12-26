import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { requireRole } from '@/lib/auth';
import { getDb, getSetting, mapAttendance, mapEmployee } from '@/lib/db';
import { computePayrollRun, DEFAULT_EPF_WAGE_CEILING } from '@/lib/payroll';
import {
  buildComplianceAnomalies,
  buildEsicRows,
  buildMasterVerificationRows,
  generateEpfEcrText,
  toCsv,
} from '@/lib/compliance';
import { getCurrentMonth } from '@/lib/cycles';
import type { CycleType } from '@/lib/types';

export async function GET(req: NextRequest) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const db = getDb();
  const month = /^\d{4}-\d{2}$/.test(req.nextUrl.searchParams.get('month') || '')
    ? req.nextUrl.searchParams.get('month')!
    : getCurrentMonth();
  const cycleParam = req.nextUrl.searchParams.get('cycle');
  const scopeCycle: 'all' | CycleType =
    cycleParam === 'standard' || cycleParam === 'anatatech' ? cycleParam : 'all';
  const type = req.nextUrl.searchParams.get('type') || 'ecr';
  const epfWageCeiling = Number(getSetting(db, 'epf_wage_ceiling', String(DEFAULT_EPF_WAGE_CEILING))) || DEFAULT_EPF_WAGE_CEILING;

  const siteRows = db.prepare('SELECT id, name, billing_cycle FROM sites').all() as Array<{
    id: string;
    name: string;
    billing_cycle: CycleType;
  }>;
  const siteMap = new Map(siteRows.map((s) => [s.id, { name: s.name, billingCycle: s.billing_cycle }]));
  const siteNameMap = new Map(siteRows.map((s) => [s.id, s.name]));

  const employees = (
    db.prepare('SELECT e.*, s.name AS site_name, s.billing_cycle FROM employees e JOIN sites s ON s.id = e.site_id').all() as Array<Record<string, unknown>>
  ).map(mapEmployee);
  const allAttendance = (
    db.prepare('SELECT * FROM attendance').all() as Array<Record<string, unknown>>
  ).map(mapAttendance);
  const approvedAttendance = allAttendance.filter((a) => a.status === 'approved');

  const advTotals = db
    .prepare("SELECT employee_id, SUM(amount) AS total FROM advances WHERE status = 'Approved' GROUP BY employee_id")
    .all() as Array<{ employee_id: string; total: number }>;
  const pendingAdvanceMap = new Map(advTotals.map((r) => [r.employee_id, Number(r.total || 0)]));

  const stdRun = computePayrollRun({
    month,
    cycle: 'standard',
    employees,
    siteMap,
    attendance: approvedAttendance,
    pendingAdvanceMap,
    deductionOverrideMap: new Map(),
    epfWageCeiling,
  });
  const anaRun = computePayrollRun({
    month,
    cycle: 'anatatech',
    employees,
    siteMap,
    attendance: approvedAttendance,
    pendingAdvanceMap,
    deductionOverrideMap: new Map(),
    epfWageCeiling,
  });

  const combinedRows =
    scopeCycle === 'standard'
      ? stdRun.rows
      : scopeCycle === 'anatatech'
        ? anaRun.rows
        : [...stdRun.rows, ...anaRun.rows];

  const scopedEmployees =
    scopeCycle === 'all'
      ? employees
      : employees.filter((e) => siteMap.get(e.siteId)?.billingCycle === scopeCycle);

  const suffix = `${scopeCycle}-${month}`;

  if (type === 'ecr') {
    const ecrText = generateEpfEcrText(combinedRows);
    return new NextResponse(ecrText, {
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
        'Content-Disposition': `attachment; filename="EPF-ECR-${suffix}.txt"`,
      },
    });
  }

  if (type === 'master-xlsx') {
    const masterRows = buildMasterVerificationRows(combinedRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(masterRows), 'Master Verification');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="Master-Verification-${suffix}.xlsx"`,
      },
    });
  }

  if (type === 'master-csv') {
    const masterRows = buildMasterVerificationRows(combinedRows);
    return new NextResponse(toCsv(masterRows as unknown as Array<Record<string, unknown>>), {
      headers: {
        'Content-Type': 'text/csv;charset=utf-8',
        'Content-Disposition': `attachment; filename="Master-Verification-${suffix}.csv"`,
      },
    });
  }

  if (type === 'esic-xlsx') {
    const esicRows = buildEsicRows(combinedRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(esicRows), 'ESIC Contribution');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="ESIC-Monthly-${suffix}.xlsx"`,
      },
    });
  }

  if (type === 'esic-csv') {
    const esicRows = buildEsicRows(combinedRows);
    return new NextResponse(toCsv(esicRows as unknown as Array<Record<string, unknown>>), {
      headers: {
        'Content-Type': 'text/csv;charset=utf-8',
        'Content-Disposition': `attachment; filename="ESIC-Monthly-${suffix}.csv"`,
      },
    });
  }

  if (type === 'anomalies-csv') {
    const anomalies = buildComplianceAnomalies(scopedEmployees, siteNameMap, allAttendance, month);
    return new NextResponse(toCsv(anomalies as unknown as Array<Record<string, unknown>>), {
      headers: {
        'Content-Type': 'text/csv;charset=utf-8',
        'Content-Disposition': `attachment; filename="Compliance-Anomalies-${suffix}.csv"`,
      },
    });
  }

  return NextResponse.json({ error: 'Unknown export type' }, { status: 400 });
}
