import type {
  AttendanceRecord,
  CycleType,
  Employee,
  PayrollEmployeeRow,
  PayrollRunSummary,
} from './types';
import { getCycleDateRange, isDateInCycle } from './cycles';

export const DEFAULT_EPF_WAGE_CEILING = 25000;
export const ESI_EE_RATE = 0.0075;
export const ESI_ER_RATE = 0.0325;
export const EPF_EE_RATE = 0.12;
export const EPS_RATE = 0.0833;

export interface PayrollCalcInput {
  month: string; // YYYY-MM
  cycle: CycleType;
  employees: Employee[];
  siteMap: Map<string, { name: string; billingCycle: CycleType }>;
  attendance: AttendanceRecord[];
  pendingAdvanceMap: Map<string, number>; // employeeId -> pending balance
  deductionOverrideMap: Map<string, number>; // employeeId -> chosen EMI deduction
  epfWageCeiling?: number;
}

export function computePayrollRun(input: PayrollCalcInput): PayrollRunSummary {
  const {
    month,
    cycle,
    employees,
    siteMap,
    attendance,
    pendingAdvanceMap,
    deductionOverrideMap,
    epfWageCeiling = DEFAULT_EPF_WAGE_CEILING,
  } = input;

  const { periodStart, periodEnd } = getCycleDateRange(month, cycle);

  // Filter strictly to employees belonging to this billing cycle
  const cycleEmployees = employees.filter((emp) => {
    const site = siteMap.get(emp.siteId);
    return site && site.billingCycle === cycle;
  });

  // Group approved attendance strictly within the cycle's date range
  const approvedByEmp = new Map<string, AttendanceRecord[]>();
  for (const att of attendance) {
    if (att.status !== 'approved') continue;
    if (!isDateInCycle(att.shiftDate, month, cycle)) continue;
    const list = approvedByEmp.get(att.employeeId) ?? [];
    list.push(att);
    approvedByEmp.set(att.employeeId, list);
  }

  const rows: PayrollEmployeeRow[] = cycleEmployees.map((emp) => {
    const site = siteMap.get(emp.siteId)!;
    const empAtt = approvedByEmp.get(emp.id) ?? [];

    let approvedRegularShifts = 0;
    let otShifts = 0;
    let otHours = 0;

    for (const a of empAtt) {
      if (a.shiftCode === 'OT') {
        otShifts += 1;
        otHours += a.otHours > 0 ? a.otHours : 8;
      } else {
        approvedRegularShifts += 1;
        if (a.otHours > 0) {
          otHours += a.otHours;
        }
      }
    }

    const cap = emp.paidDaysCap > 0 ? emp.paidDaysCap : 26;
    const paidDays = Math.min(approvedRegularShifts, cap);
    const incentiveDays = Math.max(0, approvedRegularShifts - cap);
    const ncpDays = Math.max(0, cap - paidDays);

    // Proportional wage calculation against Paid Days Cap (26 default)
    const basicDaEarned = Math.round((emp.monthlyBasicDa / cap) * paidDays);
    const hraEarned = Math.round((emp.monthlyHra / cap) * paidDays);
    const otAmount = Math.round(otHours * emp.otRate);
    const incentiveAmount = Math.round(incentiveDays * emp.dailyRate);
    const grossWages = basicDaEarned + hraEarned + otAmount + incentiveAmount;

    // EPF / EPS / EDLI calculation applying ₹25,000 wage ceiling (configurable)
    let epfWages = 0;
    let epsWages = 0;
    let edliWages = 0;
    let eeEpf = 0;
    let epsShare = 0;
    let erEpfDiff = 0;

    if (emp.pfApplicable && basicDaEarned > 0) {
      epfWages = Math.min(basicDaEarned, epfWageCeiling);
      edliWages = Math.min(basicDaEarned, epfWageCeiling);
      eeEpf = Math.round(epfWages * EPF_EE_RATE);

      if (emp.isAge58Plus) {
        epsWages = 0;
        epsShare = 0;
        erEpfDiff = eeEpf; // Full 12% goes to EPF ER share for members aged 58+
      } else {
        epsWages = Math.min(basicDaEarned, epfWageCeiling);
        epsShare = Math.round(epsWages * EPS_RATE);
        erEpfDiff = Math.max(0, eeEpf - epsShare);
      }
    }

    // ESI calculation (0.75% employee, 3.25% employer)
    let eeEsi = 0;
    let erEsi = 0;
    if (emp.esiApplicable && grossWages > 0) {
      eeEsi = Math.ceil(grossWages * ESI_EE_RATE);
      erEsi = Math.ceil(grossWages * ESI_ER_RATE);
    }

    const pendingAdvance = pendingAdvanceMap.get(emp.id) ?? 0;
    const requestedDeduction = deductionOverrideMap.get(emp.id) ?? 0;
    const maxDeductible = Math.max(0, grossWages - eeEpf - eeEsi);
    const advanceDeduction = Math.max(
      0,
      Math.min(requestedDeduction, pendingAdvance, maxDeductible)
    );

    const netPayable = Math.max(0, grossWages - eeEpf - eeEsi - advanceDeduction);

    return {
      employeeId: emp.id,
      empCode: emp.empCode,
      fullName: emp.fullName,
      role: emp.role,
      siteId: emp.siteId,
      siteName: site.name,
      billingCycle: cycle,
      status: emp.status,
      lastWorkingDay: emp.lastWorkingDay,
      exitReasonCode: emp.exitReasonCode,
      uan: emp.uan,
      esiNo: emp.esiNo,
      bankAccountNo: emp.bankAccountNo,
      ifsc: emp.ifsc,
      pfApplicable: emp.pfApplicable,
      esiApplicable: emp.esiApplicable,
      isAge58Plus: emp.isAge58Plus,
      paidDaysCap: cap,
      approvedRegularShifts,
      paidDays,
      incentiveDays,
      otShifts,
      otHours,
      ncpDays,
      basicDaEarned,
      hraEarned,
      otAmount,
      incentiveAmount,
      grossWages,
      epfWages,
      epsWages,
      edliWages,
      eeEpf,
      epsShare,
      erEpfDiff,
      eeEsi,
      erEsi,
      pendingAdvance,
      advanceDeduction,
      netPayable,
    };
  });

  // Sort by site name, then employee code
  rows.sort((a, b) => a.siteName.localeCompare(b.siteName) || a.empCode.localeCompare(b.empCode));

  return {
    month,
    cycle,
    periodStart,
    periodEnd,
    epfWageCeiling,
    employeeCount: rows.length,
    totalGrossWages: rows.reduce((s, r) => s + r.grossWages, 0),
    totalEeEpf: rows.reduce((s, r) => s + r.eeEpf, 0),
    totalErEpf: rows.reduce((s, r) => s + r.erEpfDiff + r.epsShare, 0),
    totalEps: rows.reduce((s, r) => s + r.epsShare, 0),
    totalEeEsi: rows.reduce((s, r) => s + r.eeEsi, 0),
    totalErEsi: rows.reduce((s, r) => s + r.erEsi, 0),
    totalAdvanceDeduction: rows.reduce((s, r) => s + r.advanceDeduction, 0),
    totalNetPayable: rows.reduce((s, r) => s + r.netPayable, 0),
    rows,
  };
}
