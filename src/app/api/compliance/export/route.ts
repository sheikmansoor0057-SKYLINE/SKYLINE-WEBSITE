import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { requireRole } from '@/lib/auth';
import {
  dbGetAdvances,
  dbGetAttendance,
  dbGetEmployees,
  dbGetSetting,
  dbGetSites,
} from '@/lib/store';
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

  const month = /^\d{4}-\d{2}$/.test(req.nextUrl.searchParams.get('month') || '')
    ? req.nextUrl.searchParams.get('month')!
    : getCurrentMonth();
  const cycleParam = req.nextUrl.searchParams.get('cycle');
  const scopeCycle: 'all' | CycleType =
    cycleParam === 'standard' || cycleParam === 'anatatech' ? cycleParam : 'all';
  const type = req.nextUrl.searchParams.get('type') || 'ecr';

  const [ceilingStr, sites, employees, allAttendance, advances] = await Promise.all([
    dbGetSetting('epf_wage_ceiling', String(DEFAULT_EPF_WAGE_CEILING)),
    dbGetSites(false),
    dbGetEmployees(),
    dbGetAttendance({ limit: 2000 }),
    dbGetAdvances(),
  ]);

  const epfWageCeiling = Number(ceilingStr) || DEFAULT_EPF_WAGE_CEILING;
  const siteMap = new Map(sites.map((s) => [s.id, { name: s.name, billingCycle: s.billingCycle }]));
  const siteNameMap = new Map(sites.map((s) => [s.id, s.name]));
  const approvedAttendance = allAttendance.filter((a) => a.status === 'approved');

  const pendingAdvanceMap = new Map<string, number>();
  for (const a of advances) {
    if (a.status !== 'Approved') continue;
    pendingAdvanceMap.set(a.employeeId, (pendingAdvanceMap.get(a.employeeId) ?? 0) + a.amount);
  }

  const stdRun = computePayrollRun({
    month, cycle: 'standard', employees, siteMap, attendance: approvedAttendance,
    pendingAdvanceMap, deductionOverrideMap: new Map(), epfWageCeiling,
  });
  const anaRun = computePayrollRun({
    month, cycle: 'anatatech', employees, siteMap, attendance: approvedAttendance,
    pendingAdvanceMap, deductionOverrideMap: new Map(), epfWageCeiling,
  });

  const combinedRows =
    scopeCycle === 'standard' ? stdRun.rows : scopeCycle === 'anatatech' ? anaRun.rows : [...stdRun.rows, ...anaRun.rows];
  const scopedEmployees =
    scopeCycle === 'all' ? employees : employees.filter((e) => siteMap.get(e.siteId)?.billingCycle === scopeCycle);

  const suffix = `${scopeCycle}-${month}`;

  if (type === 'ecr') {
    return new NextResponse(generateEpfEcrText(combinedRows), {
      headers: { 'Content-Type': 'text/plain;charset=utf-8', 'Content-Disposition': `attachment; filename="EPF-ECR-${suffix}.txt"` },
    });
  }
  if (type === 'master-xlsx') {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(buildMasterVerificationRows(combinedRows)), 'Master Verification');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    return new NextResponse(new Uint8Array(buf), {
      headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="Master-Verification-${suffix}.xlsx"` },
    });
  }
  if (type === 'master-csv') {
    return new NextResponse(toCsv(buildMasterVerificationRows(combinedRows) as unknown as Array<Record<string, unknown>>), {
      headers: { 'Content-Type': 'text/csv;charset=utf-8', 'Content-Disposition': `attachment; filename="Master-Verification-${suffix}.csv"` },
    });
  }
  if (type === 'esic-xlsx') {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(buildEsicRows(combinedRows)), 'ESIC Contribution');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    return new NextResponse(new Uint8Array(buf), {
      headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="ESIC-Monthly-${suffix}.xlsx"` },
    });
  }
  if (type === 'esic-csv') {
    return new NextResponse(toCsv(buildEsicRows(combinedRows) as unknown as Array<Record<string, unknown>>), {
      headers: { 'Content-Type': 'text/csv;charset=utf-8', 'Content-Disposition': `attachment; filename="ESIC-Monthly-${suffix}.csv"` },
    });
  }
  if (type === 'anomalies-csv') {
    const anomalies = buildComplianceAnomalies(scopedEmployees, siteNameMap, allAttendance, month);
    return new NextResponse(toCsv(anomalies as unknown as Array<Record<string, unknown>>), {
      headers: { 'Content-Type': 'text/csv;charset=utf-8', 'Content-Disposition': `attachment; filename="Compliance-Anomalies-${suffix}.csv"` },
    });
  }

  return NextResponse.json({ error: 'Unknown export type' }, { status: 400 });
}
