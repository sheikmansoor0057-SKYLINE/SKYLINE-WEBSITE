import { NextRequest, NextResponse } from 'next/server';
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
import {
  buildComplianceAnomalies,
  buildEsicRows,
  buildMasterVerificationRows,
  generateEpfEcrText,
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

  const [ceilingStr, sites, employees, allAttendance, advances, deductions] = await Promise.all([
    dbGetSetting('epf_wage_ceiling', String(DEFAULT_EPF_WAGE_CEILING)),
    dbGetSites(false),
    dbGetEmployees(),
    dbGetAttendance({ limit: 2000 }),
    dbGetAdvances(),
    dbGetAllDeductions(),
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
  const dedStd = new Map<string, number>();
  const dedAna = new Map<string, number>();
  for (const d of deductions) {
    if (d.month !== month) continue;
    if (d.cycle === 'standard') dedStd.set(d.employeeId, d.advanceDeduction);
    else dedAna.set(d.employeeId, d.advanceDeduction);
  }

  const stdRun = computePayrollRun({
    month, cycle: 'standard', employees, siteMap, attendance: approvedAttendance,
    pendingAdvanceMap, deductionOverrideMap: dedStd, epfWageCeiling,
  });
  const anaRun = computePayrollRun({
    month, cycle: 'anatatech', employees, siteMap, attendance: approvedAttendance,
    pendingAdvanceMap, deductionOverrideMap: dedAna, epfWageCeiling,
  });

  const combinedRows =
    scopeCycle === 'standard' ? stdRun.rows : scopeCycle === 'anatatech' ? anaRun.rows : [...stdRun.rows, ...anaRun.rows];
  const scopedEmployees =
    scopeCycle === 'all' ? employees : employees.filter((e) => siteMap.get(e.siteId)?.billingCycle === scopeCycle);

  const anomalies = buildComplianceAnomalies(scopedEmployees, siteNameMap, allAttendance, month);
  const masterRows = buildMasterVerificationRows(combinedRows);
  const esicRows = buildEsicRows(combinedRows);
  const ecrText = generateEpfEcrText(combinedRows);

  return NextResponse.json({
    month,
    cycle: scopeCycle,
    epfWageCeiling,
    stats: {
      totalEmployees: combinedRows.length,
      pfMembers: combinedRows.filter((r) => r.pfApplicable).length,
      age58PlusCount: combinedRows.filter((r) => r.isAge58Plus).length,
      esiMembers: esicRows.length,
      zeroDayEsicCount: esicRows.filter((r) => r['No of Days Worked'] === 0).length,
      errorCount: anomalies.filter((a) => a.severity === 'error').length,
      warningCount: anomalies.filter((a) => a.severity === 'warning').length,
      totalEeEpf: combinedRows.reduce((s, r) => s + r.eeEpf, 0),
      totalEps: combinedRows.reduce((s, r) => s + r.epsShare, 0),
      totalErDiff: combinedRows.reduce((s, r) => s + r.erEpfDiff, 0),
      totalEeEsi: combinedRows.reduce((s, r) => s + r.eeEsi, 0),
      totalErEsi: combinedRows.reduce((s, r) => s + r.erEsi, 0),
    },
    ecrPreviewLines: ecrText ? ecrText.split('\r\n').slice(0, 20) : [],
    masterRows,
    esicRows,
    anomalies,
  });
}
