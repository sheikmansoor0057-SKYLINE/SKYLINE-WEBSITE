import type { AttendanceRecord, ComplianceAnomaly, Employee, PayrollEmployeeRow } from './types';
import { isDateInCycle } from './cycles';

/**
 * Generates exact 11-field #~# delimited EPF ECR upload text file content:
 * UAN#~#Member Name#~#Gross Wages#~#EPF Wages#~#EPS Wages#~#EDLI Wages#~#EE Share#~#EPS Share#~#ER Share#~#NCP Days#~#Refund
 */
export function generateEpfEcrText(rows: PayrollEmployeeRow[]): string {
  const pfRows = rows.filter((r) => r.pfApplicable);
  const lines = pfRows.map((r) => {
    const cleanUan = (r.uan || '').trim();
    const cleanName = r.fullName.toUpperCase().replace(/#~#/g, ' ').replace(/\s+/g, ' ').trim();
    return [
      cleanUan,
      cleanName,
      Math.round(r.grossWages),
      Math.round(r.epfWages),
      Math.round(r.epsWages),
      Math.round(r.edliWages),
      Math.round(r.eeEpf),
      Math.round(r.epsShare),
      Math.round(r.erEpfDiff),
      Math.round(r.ncpDays),
      0, // Refund of Advances
    ].join('#~#');
  });
  return lines.join('\r\n');
}

export interface MasterVerificationRow {
  Site: string;
  Cycle: string;
  'Emp Code': string;
  'Member Name': string;
  Role: string;
  UAN: string;
  'ESI Number': string;
  'Age 58+': string;
  'Approved Shifts': number;
  'Paid Days': number;
  'Incentive Days': number;
  'OT Hours': number;
  'NCP Days': number;
  'Gross Wages': number;
  'EPF Wages': number;
  'EPS Wages': number;
  'EDLI Wages': number;
  'EE EPF (12%)': number;
  'EPS (8.33%)': number;
  'ER EPF Diff': number;
  'EE ESI (0.75%)': number;
  'ER ESI (3.25%)': number;
  'Advance Deducted': number;
  'Net Payable': number;
}

export function buildMasterVerificationRows(rows: PayrollEmployeeRow[]): MasterVerificationRow[] {
  return rows.map((r) => ({
    Site: r.siteName,
    Cycle: r.billingCycle === 'anatatech' ? '16th-15th' : '1st-End',
    'Emp Code': r.empCode,
    'Member Name': r.fullName,
    Role: r.role,
    UAN: r.uan,
    'ESI Number': r.esiNo,
    'Age 58+': r.isAge58Plus ? 'Yes (EPS=0)' : 'No',
    'Approved Shifts': r.approvedRegularShifts,
    'Paid Days': r.paidDays,
    'Incentive Days': r.incentiveDays,
    'OT Hours': r.otHours,
    'NCP Days': r.ncpDays,
    'Gross Wages': r.grossWages,
    'EPF Wages': r.epfWages,
    'EPS Wages': r.epsWages,
    'EDLI Wages': r.edliWages,
    'EE EPF (12%)': r.eeEpf,
    'EPS (8.33%)': r.epsShare,
    'ER EPF Diff': r.erEpfDiff,
    'EE ESI (0.75%)': r.eeEsi,
    'ER ESI (3.25%)': r.erEsi,
    'Advance Deducted': r.advanceDeduction,
    'Net Payable': r.netPayable,
  }));
}

export interface EsicContributionRow {
  'IP Number': string;
  'IP Name': string;
  'Site': string;
  'No of Days Worked': number;
  'Total Monthly Wages': number;
  'Reason Code': string;
  'Last Working Day': string;
}

export function buildEsicRows(rows: PayrollEmployeeRow[]): EsicContributionRow[] {
  return rows
    .filter((r) => r.esiApplicable)
    .map((r) => {
      let reasonCode = '';
      if (r.paidDays === 0) {
        if (r.status === 'Exited') {
          reasonCode = r.exitReasonCode || '2'; // Left Service
        } else {
          reasonCode = '1'; // On Leave / Zero Work Days
        }
      }
      return {
        'IP Number': r.esiNo,
        'IP Name': r.fullName,
        Site: r.siteName,
        'No of Days Worked': r.paidDays,
        'Total Monthly Wages': r.grossWages,
        'Reason Code': reasonCode,
        'Last Working Day': r.status === 'Exited' && r.lastWorkingDay ? r.lastWorkingDay : '',
      };
    });
}

export interface BankPayoutRow {
  Name: string;
  'Account No': string;
  IFSC: string;
  Amount: number;
  Site: string;
  Remarks: string;
}

export function buildBankPayoutRows(
  rows: PayrollEmployeeRow[],
  month: string
): BankPayoutRow[] {
  return rows
    .filter((r) => r.netPayable > 0)
    .map((r) => ({
      Name: r.fullName,
      'Account No': r.bankAccountNo,
      IFSC: r.ifsc,
      Amount: r.netPayable,
      Site: r.siteName,
      Remarks: `Skyline Salary ${month} ${r.empCode}`,
    }));
}

export function buildComplianceAnomalies(
  employees: Employee[],
  siteNameMap: Map<string, string>,
  attendance: AttendanceRecord[],
  month: string
): ComplianceAnomaly[] {
  const anomalies: ComplianceAnomaly[] = [];

  const uanMap = new Map<string, Employee[]>();
  const esiMap = new Map<string, Employee[]>();
  const aadhaarMap = new Map<string, Employee[]>();

  for (const emp of employees) {
    const siteName = siteNameMap.get(emp.siteId) ?? emp.siteId;

    if (emp.pfApplicable) {
      const uan = (emp.uan || '').trim();
      if (!uan) {
        anomalies.push({
          severity: 'error',
          category: 'Missing UAN',
          employeeId: emp.id,
          employeeName: emp.fullName,
          empCode: emp.empCode,
          siteName,
          message: 'PF is applicable but UAN is empty.',
        });
      } else if (!/^\d{12}$/.test(uan)) {
        anomalies.push({
          severity: 'warning',
          category: 'Invalid UAN Format',
          employeeId: emp.id,
          employeeName: emp.fullName,
          empCode: emp.empCode,
          siteName,
          message: `UAN "${uan}" is not 12 numeric digits.`,
        });
      } else {
        const list = uanMap.get(uan) ?? [];
        list.push(emp);
        uanMap.set(uan, list);
      }
    }

    if (emp.esiApplicable) {
      const esi = (emp.esiNo || '').trim();
      if (!esi) {
        anomalies.push({
          severity: 'error',
          category: 'Missing ESI Number',
          employeeId: emp.id,
          employeeName: emp.fullName,
          empCode: emp.empCode,
          siteName,
          message: 'ESI is applicable but IP/ESI number is empty.',
        });
      } else if (!/^\d{10,17}$/.test(esi)) {
        anomalies.push({
          severity: 'warning',
          category: 'Invalid ESI Format',
          employeeId: emp.id,
          employeeName: emp.fullName,
          empCode: emp.empCode,
          siteName,
          message: `ESI number "${esi}" should be 10–17 digits.`,
        });
      } else {
        const list = esiMap.get(esi) ?? [];
        list.push(emp);
        esiMap.set(esi, list);
      }
    }

    const aadhaar = (emp.aadhaar || '').trim();
    if (aadhaar) {
      const list = aadhaarMap.get(aadhaar) ?? [];
      list.push(emp);
      aadhaarMap.set(aadhaar, list);
    }

    if (!emp.bankAccountNo || !emp.ifsc) {
      anomalies.push({
        severity: 'warning',
        category: 'Missing Bank Details',
        employeeId: emp.id,
        employeeName: emp.fullName,
        empCode: emp.empCode,
        siteName,
        message: 'Bank account number or IFSC missing for payout export.',
      });
    }
  }

  for (const [uan, list] of uanMap) {
    if (list.length > 1) {
      for (const emp of list) {
        anomalies.push({
          severity: 'error',
          category: 'Duplicate UAN',
          employeeId: emp.id,
          employeeName: emp.fullName,
          empCode: emp.empCode,
          siteName: siteNameMap.get(emp.siteId) ?? emp.siteId,
          message: `UAN ${uan} is shared by ${list.map((e) => e.empCode).join(', ')}.`,
        });
      }
    }
  }

  for (const [esi, list] of esiMap) {
    if (list.length > 1) {
      for (const emp of list) {
        anomalies.push({
          severity: 'error',
          category: 'Duplicate ESI',
          employeeId: emp.id,
          employeeName: emp.fullName,
          empCode: emp.empCode,
          siteName: siteNameMap.get(emp.siteId) ?? emp.siteId,
          message: `ESI ${esi} is shared by ${list.map((e) => e.empCode).join(', ')}.`,
        });
      }
    }
  }

  for (const [aadhaar, list] of aadhaarMap) {
    if (list.length > 1) {
      for (const emp of list) {
        anomalies.push({
          severity: 'warning',
          category: 'Duplicate Aadhaar',
          employeeId: emp.id,
          employeeName: emp.fullName,
          empCode: emp.empCode,
          siteName: siteNameMap.get(emp.siteId) ?? emp.siteId,
          message: `Aadhaar ending ${aadhaar.slice(-4)} appears on ${list.map((e) => e.empCode).join(', ')}.`,
        });
      }
    }
  }

  // Operators appearing across multiple sites in the same month
  const sitesByEmp = new Map<string, Set<string>>();
  for (const att of attendance) {
    if (att.status === 'rejected') continue;
    const inStd = isDateInCycle(att.shiftDate, month, 'standard');
    const inAna = isDateInCycle(att.shiftDate, month, 'anatatech');
    if (!inStd && !inAna) continue;
    const s = sitesByEmp.get(att.employeeId) ?? new Set<string>();
    s.add(att.siteId);
    sitesByEmp.set(att.employeeId, s);
  }

  const empById = new Map(employees.map((e) => [e.id, e]));
  for (const [empId, siteSet] of sitesByEmp) {
    if (siteSet.size > 1) {
      const emp = empById.get(empId);
      if (!emp) continue;
      const names = Array.from(siteSet).map((id) => siteNameMap.get(id) ?? id);
      anomalies.push({
        severity: 'error',
        category: 'Multi-Site Attendance',
        employeeId: emp.id,
        employeeName: emp.fullName,
        empCode: emp.empCode,
        siteName: names.join(' / '),
        message: `Recorded attendance at ${siteSet.size} sites in ${month}: ${names.join(', ')}.`,
      });
    }
  }

  return anomalies;
}

export function toCsv(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const escape = (val: unknown) => {
    const s = String(val ?? '');
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [
    headers.map(escape).join(','),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(',')),
  ];
  return lines.join('\r\n');
}
