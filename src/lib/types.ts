export type Role = 'admin' | 'supervisor' | 'operator';

export type CycleType = 'standard' | 'anatatech';

export type ShiftCode = 'A' | 'B' | 'C' | 'OT';

export type AttendanceStatus = 'pending' | 'approved' | 'rejected';

export type GeofenceStatus = 'inside' | 'outside' | 'override';

export type BillingStatusValue = 'Pending' | 'In Progress' | 'Done';

export interface ShiftWindow {
  start: string; // HH:MM
  end: string;   // HH:MM
}

export type SiteShiftTimings = Record<ShiftCode, ShiftWindow>;

export const DEFAULT_SHIFT_TIMINGS: SiteShiftTimings = {
  A: { start: '06:00', end: '14:00' },
  B: { start: '14:00', end: '22:00' },
  C: { start: '22:00', end: '06:00' },
  OT: { start: '18:00', end: '22:00' },
};

export interface OtWindow {
  id: string;
  siteId: string | null; // null = All Sites
  siteName?: string;
  otDate: string; // YYYY-MM-DD
  maxOtHours: number;
  notes: string;
  createdBy: string;
  createdAt: string;
}

export interface Site {
  id: string;
  code: string;
  name: string;
  billingCycle: CycleType;
  forkliftCount: number;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  address: string;
  clientContact: string;
  shiftTimings?: SiteShiftTimings;
  activeOperatorCount?: number;
  supervisorCount?: number;
}

export interface UserSession {
  userId: string;
  employeeId: string | null;
  name: string;
  mobile: string;
  role: Role;
  siteIds: string[]; // For supervisor: assigned sites; for operator: [assignedSite]; for admin: all sites
  avatarFilename?: string | null;
}

export interface Employee {
  id: string;
  empCode: string;
  fullName: string;
  role: 'operator' | 'supervisor';
  siteId: string;
  siteName?: string;
  billingCycle?: CycleType;
  joiningDate: string;
  status: 'Active' | 'Exited';
  lastWorkingDay: string | null;
  exitReasonCode: string | null;
  // KYC & Payroll IDs stored strictly as plain text to preserve leading zeros
  uan: string;
  esiNo: string;
  aadhaar: string;
  pan: string;
  mobile: string;
  bankAccountNo: string;
  ifsc: string;
  place: string;
  // Salary structure
  monthlyBasicDa: number;
  monthlyHra: number;
  dailyRate: number;
  otRate: number;
  paidDaysCap: number;
  // Statutory flags
  pfApplicable: boolean;
  esiApplicable: boolean;
  isAge58Plus: boolean;
  createdAt: string;
}

// Restricted DTO returned to operators for their own profile (masks sensitive account digits if needed or shows own masked)
export interface OperatorProfileDTO {
  id: string;
  empCode: string;
  fullName: string;
  siteId: string;
  siteName: string;
  billingCycle: CycleType;
  joiningDate: string;
  status: 'Active' | 'Exited';
  mobile: string;
  place: string;
  uanMasked: string;
  esiMasked: string;
  bankMasked: string;
  ifsc: string;
  pfApplicable: boolean;
  esiApplicable: boolean;
  dailyRate: number;
  otRate: number;
  avatarFilename?: string | null;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName?: string;
  empCode?: string;
  siteId: string;
  siteName?: string;
  shiftDate: string; // YYYY-MM-DD
  shiftCode: ShiftCode;
  otHours: number;
  punchedAt: string;
  latitude: number | null;
  longitude: number | null;
  distanceMeters: number | null;
  geofenceStatus: GeofenceStatus;
  selfieFilename: string | null;
  punchedOutAt?: string | null;
  outLatitude?: number | null;
  outLongitude?: number | null;
  outDistanceMeters?: number | null;
  outGeofenceStatus?: GeofenceStatus | null;
  outSelfieFilename?: string | null;
  workedHours?: number | null;
  selfieDeletedAt?: string | null;
  status: AttendanceStatus;
  approvedBy: string | null;
  approvedByName?: string | null;
  approvedAt: string | null;
  rejectionReason: string | null;
  isSupervisorOverride: boolean;
  overrideReason: string | null;
  createdBy: string;
  offlineQueued: boolean;
}

export interface ShiftNote {
  id: string;
  siteId: string;
  siteName?: string;
  noteDate: string;
  shiftCode: ShiftCode;
  forkliftsRunning: number;
  forkliftsTotal: number;
  breakdowns: string;
  relievers: string;
  generalNotes: string;
  createdBy: string;
  createdByName?: string;
  createdAt: string;
}

export interface AdvanceRecord {
  id: string;
  employeeId: string;
  employeeName?: string;
  empCode?: string;
  siteId: string;
  siteName?: string;
  advanceDate: string;
  amount: number;
  reason: string;
  mode: 'Cash' | 'UPI' | 'Bank';
  approvedBy: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  recoveredAmount?: number;
  createdAt: string;
}

export interface EmployeeAdvanceSummary {
  employeeId: string;
  employeeName: string;
  empCode: string;
  siteId: string;
  siteName: string;
  totalApprovedAdvances: number;
  totalRecovered: number;
  pendingBalance: number;
}

export interface PayrollEmployeeRow {
  employeeId: string;
  empCode: string;
  fullName: string;
  role: 'operator' | 'supervisor';
  siteId: string;
  siteName: string;
  billingCycle: CycleType;
  status: 'Active' | 'Exited';
  lastWorkingDay: string | null;
  exitReasonCode: string | null;
  uan: string;
  esiNo: string;
  bankAccountNo: string;
  ifsc: string;
  pfApplicable: boolean;
  esiApplicable: boolean;
  isAge58Plus: boolean;
  paidDaysCap: number;
  approvedRegularShifts: number;
  paidDays: number;
  incentiveDays: number;
  otShifts: number;
  otHours: number;
  ncpDays: number;
  basicDaEarned: number;
  hraEarned: number;
  otAmount: number;
  incentiveAmount: number;
  grossWages: number;
  epfWages: number;
  epsWages: number;
  edliWages: number;
  eeEpf: number;
  epsShare: number;
  erEpfDiff: number;
  eeEsi: number;
  erEsi: number;
  pendingAdvance: number;
  advanceDeduction: number;
  netPayable: number;
}

export interface PayrollRunSummary {
  month: string; // YYYY-MM
  cycle: CycleType;
  periodStart: string;
  periodEnd: string;
  epfWageCeiling: number;
  employeeCount: number;
  totalGrossWages: number;
  totalEeEpf: number;
  totalErEpf: number;
  totalEps: number;
  totalEeEsi: number;
  totalErEsi: number;
  totalAdvanceDeduction: number;
  totalNetPayable: number;
  rows: PayrollEmployeeRow[];
}

export interface ComplianceAnomaly {
  severity: 'error' | 'warning';
  category: string;
  employeeId: string;
  employeeName: string;
  empCode: string;
  siteName: string;
  message: string;
}

export interface SiteBillingStatus {
  id: string;
  siteId: string;
  siteName: string;
  billingCycle: CycleType;
  month: string;
  attendanceLocked: BillingStatusValue;
  invoiceSubmitted: BillingStatusValue;
  paymentReceived: BillingStatusValue;
  payrollReleased: BillingStatusValue;
  pfFiled: BillingStatusValue;
  esiFiled: BillingStatusValue;
  invoiceNumber: string;
  invoiceAmount: number;
  notes: string;
  updatedAt: string;
}

export interface OperatingCalendarPhase {
  dayRange: string;
  startDay: number;
  endDay: number;
  title: string;
  scope: string;
  accent: 'skyline' | 'amber' | 'emerald' | 'rose' | 'violet';
  tasks: string[];
}
