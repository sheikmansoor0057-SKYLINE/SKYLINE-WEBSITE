import type { CycleType, OperatingCalendarPhase } from './types';

export function getCurrentMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTodayDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns the exact start and end dates (YYYY-MM-DD) for a given payroll cycle and month (YYYY-MM).
 * - Standard Cycle (6 sites): 1st to last day of `month`
 * - Anatatech Cycle (1 site): 16th of previous month to 15th of `month`
 */
export function getCycleDateRange(
  month: string,
  cycle: CycleType
): { periodStart: string; periodEnd: string; calendarDays: number; label: string } {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  const year = match ? Number(match[1]) : new Date().getFullYear();
  const mon = match ? Number(match[2]) : new Date().getMonth() + 1;

  if (cycle === 'standard') {
    const lastDay = new Date(year, mon, 0).getDate();
    const mm = String(mon).padStart(2, '0');
    return {
      periodStart: `${year}-${mm}-01`,
      periodEnd: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
      calendarDays: lastDay,
      label: `1st – ${lastDay}${ordinal(lastDay)} (${formatMonthShort(year, mon)})`,
    };
  }

  // Anatatech: 16th of previous month to 15th of selected month
  const prevYear = mon === 1 ? year - 1 : year;
  const prevMon = mon === 1 ? 12 : mon - 1;
  const prevLastDay = new Date(prevYear, prevMon, 0).getDate();
  const prevMm = String(prevMon).padStart(2, '0');
  const curMm = String(mon).padStart(2, '0');
  const calendarDays = prevLastDay - 15 + 15; // inclusive count from 16th to 15th

  return {
    periodStart: `${prevYear}-${prevMm}-16`,
    periodEnd: `${year}-${curMm}-15`,
    calendarDays,
    label: `16th ${formatMonthShort(prevYear, prevMon)} – 15th ${formatMonthShort(year, mon)}`,
  };
}

export function isDateInCycle(dateStr: string, month: string, cycle: CycleType): boolean {
  const { periodStart, periodEnd } = getCycleDateRange(month, cycle);
  return dateStr >= periodStart && dateStr <= periodEnd;
}

function ordinal(n: number): string {
  if (n >= 11 && n <= 13) return 'th';
  switch (n % 10) {
    case 1:
      return 'st';
    case 2:
      return 'nd';
    case 3:
      return 'rd';
    default:
      return 'th';
  }
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatMonthShort(year: number, mon: number): string {
  return `${MONTH_NAMES[(mon - 1 + 12) % 12]} ${year}`;
}

export function formatMonthLong(month: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return month;
  const year = Number(match[1]);
  const mon = Number(match[2]);
  const full = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  return `${full[(mon - 1 + 12) % 12]} ${year}`;
}

export const OPERATING_CALENDAR_PHASES: OperatingCalendarPhase[] = [
  {
    dayRange: '1st – 3rd',
    startDay: 1,
    endDay: 3,
    title: 'Standard Cycle Close (6 sites)',
    scope: 'KSH, Hyundai Mobis, JMTI, Sungwoo, Tafe, DAS',
    accent: 'skyline',
    tasks: [
      'Approve all pending supervisor attendance punches',
      'Audit Supervisor Overrides & missing selfie logs',
      'Lock monthly attendance for Standard Cycle',
    ],
  },
  {
    dayRange: '4th – 6th',
    startDay: 4,
    endDay: 6,
    title: 'Standard Billing & Invoices',
    scope: '6 Standard Cycle Client Sites',
    accent: 'amber',
    tasks: [
      'Verify forklift deployment & reliever shift notes',
      'Generate & submit client monthly invoices',
      'Confirm PO / GRN tracking numbers',
    ],
  },
  {
    dayRange: '7th – 10th',
    startDay: 7,
    endDay: 10,
    title: 'Payroll Disbursement & PF/ESI Prep',
    scope: 'Standard Cycle Payroll & Advances',
    accent: 'emerald',
    tasks: [
      'Apply advance EMI deductions & verify incentive days',
      'Export Bank Bulk Payout CSV/XLSX & release salaries',
      'Generate Master Verification Sheet & check anomalies',
    ],
  },
  {
    dayRange: '11th – 15th',
    startDay: 11,
    endDay: 15,
    title: 'PF/ESI Statutory Deadline (Due 15th)',
    scope: 'All Applicable Sites',
    accent: 'rose',
    tasks: [
      'Upload EPF ECR (.txt, #~# format) on EPFO Unified Portal',
      'Upload ESIC Monthly Contribution Sheet & mark zero-day reason codes',
      'Pay PF/ESI challans on or before 15th',
    ],
  },
  {
    dayRange: '16th – 17th',
    startDay: 16,
    endDay: 17,
    title: 'Anatatech Cycle Close (16th–15th)',
    scope: 'Anatatech Site Only',
    accent: 'violet',
    tasks: [
      'Close 16th prev-month to 15th current-month punches',
      'Audit Anatatech OT & reliever shifts',
      'Lock Anatatech attendance cycle',
    ],
  },
  {
    dayRange: '18th – 20th',
    startDay: 18,
    endDay: 20,
    title: 'Anatatech Billing & Payroll',
    scope: 'Anatatech Client & Operators',
    accent: 'amber',
    tasks: [
      'Submit Anatatech client invoice',
      'Finalize Anatatech advance EMI deductions',
      'Release Anatatech salary payout file',
    ],
  },
  {
    dayRange: '21st – 28th',
    startDay: 21,
    endDay: 28,
    title: 'Site Visits, Meetings & Hiring',
    scope: 'All 7 Industrial Client Sites',
    accent: 'skyline',
    tasks: [
      'Physical site audits & client SLA reviews',
      'Forklift operator hiring, KYC & UAN/ESI onboarding',
      'Verify geofence accuracy & backup supervisors',
    ],
  },
];
