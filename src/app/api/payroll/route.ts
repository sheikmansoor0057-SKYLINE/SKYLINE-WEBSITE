import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import {
  dbGetAdvances,
  dbGetAllDeductions,
  dbGetAttendance,
  dbGetEmployees,
  dbGetSetting,
  dbGetSites,
} from '@/lib/store';
import { computePayrollRun, DEFAULT_EPF_WAGE_CEILING } from '@/lib/payroll';
import { getCurrentMonth } from '@/lib/cycles';
import type { CycleType } from '@/lib/types';

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if ('error' in auth) return auth.error;
  const { session } = auth;

  const month = /^\d{4}-\d{2}$/.test(req.nextUrl.searchParams.get('month') || '')
    ? req.nextUrl.searchParams.get('month')!
    : getCurrentMonth();
  const requestedCycle = req.nextUrl.searchParams.get('cycle');

  const isSelfOnly = session.role === 'operator' || session.role === 'supervisor';
  if (isSelfOnly && !session.employeeId) {
    return NextResponse.json({ month, cycle: 'standard', periodStart: '', periodEnd: '', payslip: null });
  }

  const [ceilingStr, sites, allEmployees, attendance, advances, deductions] = await Promise.all([
    dbGetSetting('epf_wage_ceiling', String(DEFAULT_EPF_WAGE_CEILING)),
    dbGetSites(false),
    dbGetEmployees(),
    dbGetAttendance({ status: 'approved', limit: 2000 }),
    dbGetAdvances(),
    dbGetAllDeductions(),
  ]);

  const epfWageCeiling = Number(ceilingStr) || DEFAULT_EPF_WAGE_CEILING;
  const siteMap = new Map(sites.map((s) => [s.id, { name: s.name, billingCycle: s.billingCycle }]));

  const scopedEmployees = isSelfOnly
    ? allEmployees.filter((e) => e.id === session.employeeId)
    : allEmployees;

  const cycle: CycleType =
    isSelfOnly && scopedEmployees[0]?.billingCycle
      ? scopedEmployees[0].billingCycle
      : requestedCycle === 'anatatech'
        ? 'anatatech'
        : 'standard';

  const advTotals = new Map<string, number>();
  for (const a of advances) {
    if (a.status !== 'Approved') continue;
    advTotals.set(a.employeeId, (advTotals.get(a.employeeId) ?? 0) + a.amount);
  }
  const priorDedMap = new Map<string, number>();
  const deductionOverrideMap = new Map<string, number>();
  for (const d of deductions) {
    if (d.month === month && d.cycle === cycle) {
      deductionOverrideMap.set(d.employeeId, d.advanceDeduction);
    } else {
      priorDedMap.set(d.employeeId, (priorDedMap.get(d.employeeId) ?? 0) + d.advanceDeduction);
    }
  }
  const pendingAdvanceMap = new Map<string, number>();
  for (const [empId, total] of advTotals) {
    pendingAdvanceMap.set(empId, Math.max(0, total - (priorDedMap.get(empId) ?? 0)));
  }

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
