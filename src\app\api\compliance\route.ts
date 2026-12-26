import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getDb, getSetting, mapAttendance, mapEmployee } from '@/lib/db';
import { computePayrollRun, DEFAULT_EPF_WAGE_CEILING } from '@/lib/payroll';
import {
  buildComplianceAnomalies,
  buildEsicRows,
  buildMasterVerificationRows,
  generateEpfEcrText,
} from '@/lib/compliance';
import { getCurrentMonth } from '@/lib/cycles';
import type { CycleType } from '@/lib/types';

function loadComplianceContext(month: string, scopeCycle: 'all' | CycleType) {
  const db = getDb();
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

  const dedStd = db
    .prepare("SELECT employee_id, advance_deduction FROM payroll_deductions WHERE month = ? AND cycle = 'standard'")
    .all(month) as Array<{ employee_id: string; advance_deduction: number }>;
  const dedAna = db
    .prepare("SELECT employee_id, advance_deduction FROM payroll_deductions WHERE month = ? AND cycle = 'anatatech'")
    .all(month) as Array<{ employee_id: string; advance_deduction: number }>;

  const stdRun = computePayrollRun({
    month,
    cycle: 'standard',
    employees,
    siteMap,
    attendance: approvedAttendance,
    pendingAdvanceMap,
    deductionOverrideMap: new Map(dedStd.map((d) => [d.employee_id, Number(d.advance_deduction)])),
    epfWageCeiling,
  });

  const anaRun = computePayrollRun({
    month,
    cycle: 'anatatech',
    employees,
    siteMap,
    attendance: approvedAttendance,
    pendingAdvanceMap,
    deductionOverrideMap: new Map(dedAna.map((d) => [d.employee_id, Number(d.advance_deduction)])),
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

  const anomalies = buildComplianceAnomalies(scopedEmployees, siteNameMap, allAttendance, month);
  const masterRows = buildMasterVerificationRows(combinedRows);
  const esicRows = buildEsicRows(combinedRows);
  const ecrText = generateEpfEcrText(combinedRows);

  return {
    month,
    scopeCycle,
    epfWageCeiling,
    combinedRows,
    masterRows,
    esicRows,
    ecrText,
    anomalies,
  };
}

export async function GET(req: NextRequest) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const month = /^\d{4}-\d{2}$/.test(req.nextUrl.searchParams.get('month') || '')
    ? req.nextUrl.searchParams.get('month')!
    : getCurrentMonth();
  const cycleParam = req.nextUrl.searchParams.get('cycle');
  const scopeCycle: 'all' | CycleType =
    cycleParam === 'standard' || cycleParam === 'anatatech' ? cycleParam : 'all';

  const ctx = loadComplianceContext(month, scopeCycle);

  return NextResponse.json({
    month: ctx.month,
    cycle: ctx.scopeCycle,
    epfWageCeiling: ctx.epfWageCeiling,
    stats: {
      totalEmployees: ctx.combinedRows.length,
      pfMembers: ctx.combinedRows.filter((r) => r.pfApplicable).length,
      age58PlusCount: ctx.combinedRows.filter((r) => r.isAge58Plus).length,
      esiMembers: ctx.esicRows.length,
      zeroDayEsicCount: ctx.esicRows.filter((r) => r['No of Days Worked'] === 0).length,
      errorCount: ctx.anomalies.filter((a) => a.severity === 'error').length,
      warningCount: ctx.anomalies.filter((a) => a.severity === 'warning').length,
      totalEeEpf: ctx.combinedRows.reduce((s, r) => s + r.eeEpf, 0),
      totalEps: ctx.combinedRows.reduce((s, r) => s + r.epsShare, 0),
      totalErDiff: ctx.combinedRows.reduce((s, r) => s + r.erEpfDiff, 0),
      totalEeEsi: ctx.combinedRows.reduce((s, r) => s + r.eeEsi, 0),
      totalErEsi: ctx.combinedRows.reduce((s, r) => s + r.erEsi, 0),
    },
    ecrPreviewLines: ctx.ecrText.split('\r\n').slice(0, 20),
    masterRows: ctx.masterRows,
    esicRows: ctx.esicRows,
    anomalies: ctx.anomalies,
  });
}
