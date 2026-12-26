import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getDb, getSetting, mapAttendance, mapEmployee } from '@/lib/db';
import { computePayrollRun, DEFAULT_EPF_WAGE_CEILING } from '@/lib/payroll';
import { getCurrentMonth } from '@/lib/cycles';
import type { CycleType } from '@/lib/types';

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if ('error' in auth) return auth.error;
  const { session } = auth;

  const db = getDb();
  const month = /^\d{4}-\d{2}$/.test(req.nextUrl.searchParams.get('month') || '')
    ? req.nextUrl.searchParams.get('month')!
    : getCurrentMonth();
  const requestedCycle = req.nextUrl.searchParams.get('cycle');
  const epfWageCeiling = Number(getSetting(db, 'epf_wage_ceiling', String(DEFAULT_EPF_WAGE_CEILING))) || DEFAULT_EPF_WAGE_CEILING;

  const siteRows = db.prepare('SELECT id, name, billing_cycle FROM sites').all() as Array<{
    id: string;
    name: string;
    billing_cycle: CycleType;
  }>;
  const siteMap = new Map(siteRows.map((s) => [s.id, { name: s.name, billingCycle: s.billing_cycle }]));

  const empRows = db
    .prepare('SELECT e.*, s.name AS site_name, s.billing_cycle FROM employees e JOIN sites s ON s.id = e.site_id')
    .all() as Array<Record<string, unknown>>;
  const allEmployees = empRows.map(mapEmployee);

  // Strict RBAC: Operators AND Supervisors can ONLY fetch their OWN personal payslip!
  // Only Admin can view multi-employee payroll runs.
  const isSelfOnly = session.role === 'operator' || session.role === 'supervisor';
  if (isSelfOnly && !session.employeeId) {
    return NextResponse.json({
      month,
      cycle: 'standard',
      periodStart: '',
      periodEnd: '',
      payslip: null,
    });
  }

  const scopedEmployees = isSelfOnly
    ? allEmployees.filter((e) => e.id === session.employeeId)
    : allEmployees;

  const cycle: CycleType =
    isSelfOnly && scopedEmployees[0]?.billingCycle
      ? scopedEmployees[0].billingCycle
      : requestedCycle === 'anatatech'
        ? 'anatatech'
        : 'standard';

  const attRows = db
    .prepare("SELECT * FROM attendance WHERE status = 'approved'")
    .all() as Array<Record<string, unknown>>;
  const attendance = attRows.map(mapAttendance);

  // Pending advance balance per employee (all approved advances minus prior-month deductions)
  const advTotals = db
    .prepare("SELECT employee_id, SUM(amount) AS total FROM advances WHERE status = 'Approved' GROUP BY employee_id")
    .all() as Array<{ employee_id: string; total: number }>;
  const priorDedTotals = db
    .prepare('SELECT employee_id, SUM(advance_deduction) AS total FROM payroll_deductions WHERE NOT (month = ? AND cycle = ?) GROUP BY employee_id')
    .all(month, cycle) as Array<{ employee_id: string; total: number }>;
  const priorDedMap = new Map(priorDedTotals.map((r) => [r.employee_id, Number(r.total || 0)]));
  const pendingAdvanceMap = new Map<string, number>();
  for (const r of advTotals) {
    const pending = Math.max(0, Number(r.total || 0) - (priorDedMap.get(r.employee_id) ?? 0));
    pendingAdvanceMap.set(r.employee_id, pending);
  }

  const dedOverrides = db
    .prepare('SELECT employee_id, advance_deduction FROM payroll_deductions WHERE month = ? AND cycle = ?')
    .all(month, cycle) as Array<{ employee_id: string; advance_deduction: number }>;
  const deductionOverrideMap = new Map(
    dedOverrides.map((d) => [d.employee_id, Number(d.advance_deduction || 0)])
  );

  const summary = computePayrollRun({
    month,
    cycle,
    employees: scopedEmployees,
    siteMap,
    attendance,
    pendingAdvanceMap,
    deductionOverrideMap,
    epfWageCeiling,
  });

  if (isSelfOnly) {
    return NextResponse.json({
      month,
      cycle,
      periodStart: summary.periodStart,
      periodEnd: summary.periodEnd,
      payslip: summary.rows[0] ?? null,
    });
  }

  return NextResponse.json({ summary });
}
