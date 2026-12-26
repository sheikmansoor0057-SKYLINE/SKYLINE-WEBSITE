import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Site, Employee, AttendanceRecord, ShiftNote, AdvanceRecord, SiteBillingStatus, SiteShiftTimings } from './types';
import { DEFAULT_SHIFT_TIMINGS } from './types';
import { seedIfNeeded } from './seed';

const DATA_DIR = path.join(process.cwd(), 'data');
export const DB_PATH = path.join(DATA_DIR, 'skyline.db');
export const SELFIE_DIR = path.join(DATA_DIR, 'uploads', 'selfies');

declare global {
  // eslint-disable-next-line no-var
  var __skylineDb: DatabaseSync | undefined;
  // eslint-disable-next-line no-var
  var __skylineSeeded: boolean | undefined;
}

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(plain: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(plain, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function getDb(): DatabaseSync {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(SELFIE_DIR)) {
    fs.mkdirSync(SELFIE_DIR, { recursive: true });
  }

  if (!global.__skylineDb) {
    const db = new DatabaseSync(DB_PATH);
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA foreign_keys = ON;');
    initSchema(db);
    global.__skylineDb = db;
  }

  if (!global.__skylineSeeded) {
    seedIfNeeded(global.__skylineDb);
    global.__skylineSeeded = true;
  }

  return global.__skylineDb;
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sites (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('standard', 'anatatech')),
      forklift_count INTEGER NOT NULL DEFAULT 0,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      radius_meters INTEGER NOT NULL DEFAULT 400,
      address TEXT NOT NULL DEFAULT '',
      client_contact TEXT NOT NULL DEFAULT '',
      shift_timings_json TEXT
    );

    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      emp_code TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('operator', 'supervisor')),
      site_id TEXT NOT NULL REFERENCES sites(id),
      joining_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Exited')),
      last_working_day TEXT,
      exit_reason_code TEXT,
      uan TEXT NOT NULL DEFAULT '',
      esi_no TEXT NOT NULL DEFAULT '',
      aadhaar TEXT NOT NULL DEFAULT '',
      pan TEXT NOT NULL DEFAULT '',
      mobile TEXT NOT NULL DEFAULT '',
      bank_account_no TEXT NOT NULL DEFAULT '',
      ifsc TEXT NOT NULL DEFAULT '',
      place TEXT NOT NULL DEFAULT '',
      monthly_basic_da INTEGER NOT NULL DEFAULT 14000,
      monthly_hra INTEGER NOT NULL DEFAULT 3000,
      daily_rate INTEGER NOT NULL DEFAULT 580,
      ot_rate INTEGER NOT NULL DEFAULT 110,
      paid_days_cap INTEGER NOT NULL DEFAULT 26,
      pf_applicable INTEGER NOT NULL DEFAULT 1,
      esi_applicable INTEGER NOT NULL DEFAULT 1,
      is_age_58_plus INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      employee_id TEXT REFERENCES employees(id),
      name TEXT NOT NULL,
      mobile TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'supervisor', 'operator')),
      site_ids_json TEXT NOT NULL DEFAULT '[]',
      avatar_filename TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id),
      site_id TEXT NOT NULL REFERENCES sites(id),
      shift_date TEXT NOT NULL,
      shift_code TEXT NOT NULL CHECK (shift_code IN ('A', 'B', 'C', 'OT')),
      ot_hours REAL NOT NULL DEFAULT 0,
      punched_at TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      distance_meters INTEGER,
      geofence_status TEXT NOT NULL CHECK (geofence_status IN ('inside', 'outside', 'override')),
      selfie_filename TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      approved_by TEXT,
      approved_at TEXT,
      rejection_reason TEXT,
      is_supervisor_override INTEGER NOT NULL DEFAULT 0,
      override_reason TEXT,
      created_by TEXT NOT NULL,
      offline_queued INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_attendance_site_date ON attendance(site_id, shift_date);
    CREATE INDEX IF NOT EXISTS idx_attendance_emp_date ON attendance(employee_id, shift_date);
    CREATE INDEX IF NOT EXISTS idx_attendance_status ON attendance(status);

    CREATE TABLE IF NOT EXISTS shift_notes (
      id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL REFERENCES sites(id),
      note_date TEXT NOT NULL,
      shift_code TEXT NOT NULL CHECK (shift_code IN ('A', 'B', 'C', 'OT')),
      forklifts_running INTEGER NOT NULL DEFAULT 0,
      forklifts_total INTEGER NOT NULL DEFAULT 0,
      breakdowns TEXT NOT NULL DEFAULT '',
      relievers TEXT NOT NULL DEFAULT '',
      general_notes TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS advances (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id),
      site_id TEXT NOT NULL REFERENCES sites(id),
      advance_date TEXT NOT NULL,
      amount INTEGER NOT NULL,
      reason TEXT NOT NULL,
      mode TEXT NOT NULL CHECK (mode IN ('Cash', 'UPI', 'Bank')),
      approved_by TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Approved' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payroll_deductions (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id),
      month TEXT NOT NULL,
      cycle TEXT NOT NULL CHECK (cycle IN ('standard', 'anatatech')),
      advance_deduction INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE(employee_id, month, cycle)
    );

    CREATE TABLE IF NOT EXISTS billing_status (
      id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL REFERENCES sites(id),
      month TEXT NOT NULL,
      attendance_locked TEXT NOT NULL DEFAULT 'Pending',
      invoice_submitted TEXT NOT NULL DEFAULT 'Pending',
      payment_received TEXT NOT NULL DEFAULT 'Pending',
      payroll_released TEXT NOT NULL DEFAULT 'Pending',
      pf_filed TEXT NOT NULL DEFAULT 'Pending',
      esi_filed TEXT NOT NULL DEFAULT 'Pending',
      invoice_number TEXT NOT NULL DEFAULT '',
      invoice_amount INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      UNIQUE(site_id, month)
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ot_windows (
      id TEXT PRIMARY KEY,
      site_id TEXT REFERENCES sites(id) ON DELETE CASCADE,
      ot_date TEXT NOT NULL,
      max_ot_hours REAL NOT NULL DEFAULT 8,
      notes TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ot_windows_date ON ot_windows(ot_date);
  `);

  // Safe idempotent column additions for existing local SQLite DBs
  const safeAlter = (sql: string) => {
    try {
      db.exec(sql);
    } catch {
      // Column already exists
    }
  };
  safeAlter('ALTER TABLE sites ADD COLUMN shift_timings_json TEXT');
  safeAlter('ALTER TABLE attendance ADD COLUMN punched_out_at TEXT');
  safeAlter('ALTER TABLE attendance ADD COLUMN out_latitude REAL');
  safeAlter('ALTER TABLE attendance ADD COLUMN out_longitude REAL');
  safeAlter('ALTER TABLE attendance ADD COLUMN out_distance_meters INTEGER');
  safeAlter('ALTER TABLE attendance ADD COLUMN out_geofence_status TEXT');
  safeAlter('ALTER TABLE attendance ADD COLUMN out_selfie_filename TEXT');
  safeAlter('ALTER TABLE attendance ADD COLUMN worked_hours REAL');
  safeAlter('ALTER TABLE attendance ADD COLUMN selfie_deleted_at TEXT');
  safeAlter('ALTER TABLE users ADD COLUMN avatar_filename TEXT');
}

export function getSetting(db: DatabaseSync, key: string, fallback: string): string {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : fallback;
}

export function parseShiftTimings(raw: unknown): SiteShiftTimings {
  let obj: unknown = raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      obj = JSON.parse(raw);
    } catch {
      obj = null;
    }
  }
  if (obj && typeof obj === 'object') {
    const r = obj as Record<string, { start?: unknown; end?: unknown } | undefined>;
    const pick = (k: 'A' | 'B' | 'C' | 'OT') => ({
      start: typeof r[k]?.start === 'string' && r[k]!.start ? String(r[k]!.start) : DEFAULT_SHIFT_TIMINGS[k].start,
      end: typeof r[k]?.end === 'string' && r[k]!.end ? String(r[k]!.end) : DEFAULT_SHIFT_TIMINGS[k].end,
    });
    return { A: pick('A'), B: pick('B'), C: pick('C'), OT: pick('OT') };
  }
  return DEFAULT_SHIFT_TIMINGS;
}

export function mapSite(row: Record<string, unknown>): Site {
  return {
    id: String(row.id),
    code: String(row.code),
    name: String(row.name),
    billingCycle: row.billing_cycle as Site['billingCycle'],
    forkliftCount: Number(row.forklift_count),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    radiusMeters: Number(row.radius_meters),
    address: String(row.address ?? ''),
    clientContact: String(row.client_contact ?? ''),
    shiftTimings: parseShiftTimings(row.shift_timings ?? row.shift_timings_json),
    activeOperatorCount: row.active_operator_count != null ? Number(row.active_operator_count) : undefined,
    supervisorCount: row.supervisor_count != null ? Number(row.supervisor_count) : undefined,
  };
}

export function mapEmployee(row: Record<string, unknown>): Employee {
  return {
    id: String(row.id),
    empCode: String(row.emp_code),
    fullName: String(row.full_name),
    role: row.role as Employee['role'],
    siteId: String(row.site_id),
    siteName: row.site_name ? String(row.site_name) : undefined,
    billingCycle: row.billing_cycle ? (row.billing_cycle as Employee['billingCycle']) : undefined,
    joiningDate: String(row.joining_date),
    status: row.status as Employee['status'],
    lastWorkingDay: row.last_working_day ? String(row.last_working_day) : null,
    exitReasonCode: row.exit_reason_code ? String(row.exit_reason_code) : null,
    uan: String(row.uan ?? ''),
    esiNo: String(row.esi_no ?? ''),
    aadhaar: String(row.aadhaar ?? ''),
    pan: String(row.pan ?? ''),
    mobile: String(row.mobile ?? ''),
    bankAccountNo: String(row.bank_account_no ?? ''),
    ifsc: String(row.ifsc ?? ''),
    place: String(row.place ?? ''),
    monthlyBasicDa: Number(row.monthly_basic_da),
    monthlyHra: Number(row.monthly_hra),
    dailyRate: Number(row.daily_rate),
    otRate: Number(row.ot_rate),
    paidDaysCap: Number(row.paid_days_cap),
    pfApplicable: Boolean(row.pf_applicable),
    esiApplicable: Boolean(row.esi_applicable),
    isAge58Plus: Boolean(row.is_age_58_plus),
    createdAt: String(row.created_at),
  };
}

export function mapAttendance(row: Record<string, unknown>): AttendanceRecord {
  return {
    id: String(row.id),
    employeeId: String(row.employee_id),
    employeeName: row.employee_name ? String(row.employee_name) : undefined,
    empCode: row.emp_code ? String(row.emp_code) : undefined,
    siteId: String(row.site_id),
    siteName: row.site_name ? String(row.site_name) : undefined,
    shiftDate: String(row.shift_date),
    shiftCode: row.shift_code as AttendanceRecord['shiftCode'],
    otHours: Number(row.ot_hours),
    punchedAt: String(row.punched_at),
    latitude: row.latitude != null ? Number(row.latitude) : null,
    longitude: row.longitude != null ? Number(row.longitude) : null,
    distanceMeters: row.distance_meters != null ? Number(row.distance_meters) : null,
    geofenceStatus: row.geofence_status as AttendanceRecord['geofenceStatus'],
    selfieFilename: row.selfie_filename ? String(row.selfie_filename) : null,
    punchedOutAt: row.punched_out_at ? String(row.punched_out_at) : null,
    outLatitude: row.out_latitude != null ? Number(row.out_latitude) : null,
    outLongitude: row.out_longitude != null ? Number(row.out_longitude) : null,
    outDistanceMeters: row.out_distance_meters != null ? Number(row.out_distance_meters) : null,
    outGeofenceStatus: row.out_geofence_status ? (row.out_geofence_status as AttendanceRecord['geofenceStatus']) : null,
    outSelfieFilename: row.out_selfie_filename ? String(row.out_selfie_filename) : null,
    workedHours: row.worked_hours != null ? Number(row.worked_hours) : null,
    selfieDeletedAt: row.selfie_deleted_at ? String(row.selfie_deleted_at) : null,
    status: row.status as AttendanceRecord['status'],
    approvedBy: row.approved_by ? String(row.approved_by) : null,
    approvedByName: row.approved_by_name ? String(row.approved_by_name) : null,
    approvedAt: row.approved_at ? String(row.approved_at) : null,
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    isSupervisorOverride: Boolean(row.is_supervisor_override),
    overrideReason: row.override_reason ? String(row.override_reason) : null,
    createdBy: String(row.created_by),
    offlineQueued: Boolean(row.offline_queued),
  };
}

export function mapShiftNote(row: Record<string, unknown>): ShiftNote {
  return {
    id: String(row.id),
    siteId: String(row.site_id),
    siteName: row.site_name ? String(row.site_name) : undefined,
    noteDate: String(row.note_date),
    shiftCode: row.shift_code as ShiftNote['shiftCode'],
    forkliftsRunning: Number(row.forklifts_running),
    forkliftsTotal: Number(row.forklifts_total),
    breakdowns: String(row.breakdowns ?? ''),
    relievers: String(row.relievers ?? ''),
    generalNotes: String(row.general_notes ?? ''),
    createdBy: String(row.created_by),
    createdByName: row.created_by_name ? String(row.created_by_name) : undefined,
    createdAt: String(row.created_at),
  };
}

export function mapAdvance(row: Record<string, unknown>): AdvanceRecord {
  return {
    id: String(row.id),
    employeeId: String(row.employee_id),
    employeeName: row.employee_name ? String(row.employee_name) : undefined,
    empCode: row.emp_code ? String(row.emp_code) : undefined,
    siteId: String(row.site_id),
    siteName: row.site_name ? String(row.site_name) : undefined,
    advanceDate: String(row.advance_date),
    amount: Number(row.amount),
    reason: String(row.reason),
    mode: row.mode as AdvanceRecord['mode'],
    approvedBy: String(row.approved_by),
    status: row.status as AdvanceRecord['status'],
    createdAt: String(row.created_at),
  };
}

export function mapBilling(row: Record<string, unknown>): SiteBillingStatus {
  return {
    id: String(row.id),
    siteId: String(row.site_id),
    siteName: row.site_name ? String(row.site_name) : '',
    billingCycle: (row.billing_cycle ?? 'standard') as SiteBillingStatus['billingCycle'],
    month: String(row.month),
    attendanceLocked: row.attendance_locked as SiteBillingStatus['attendanceLocked'],
    invoiceSubmitted: row.invoice_submitted as SiteBillingStatus['invoiceSubmitted'],
    paymentReceived: row.payment_received as SiteBillingStatus['paymentReceived'],
    payrollReleased: row.payroll_released as SiteBillingStatus['payrollReleased'],
    pfFiled: row.pf_filed as SiteBillingStatus['pfFiled'],
    esiFiled: row.esi_filed as SiteBillingStatus['esiFiled'],
    invoiceNumber: String(row.invoice_number ?? ''),
    invoiceAmount: Number(row.invoice_amount ?? 0),
    notes: String(row.notes ?? ''),
    updatedAt: String(row.updated_at),
  };
}
