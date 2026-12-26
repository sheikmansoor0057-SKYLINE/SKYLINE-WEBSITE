import crypto from 'node:crypto';
import {
  getDb,
  getSetting as sqliteGetSetting,
  hashPassword,
  mapAdvance,
  mapAttendance,
  mapBilling,
  mapEmployee,
  mapShiftNote,
  mapSite,
} from './db';
import { getSupabaseAdmin, isSupabaseConfigured } from './supabase';
import type {
  AdvanceRecord,
  AttendanceRecord,
  BillingStatusValue,
  CycleType,
  Employee,
  OtWindow,
  Role,
  ShiftCode,
  ShiftNote,
  Site,
  SiteBillingStatus,
  SiteShiftTimings,
} from './types';
import { deleteSelfieObjects } from './selfie-storage';

export interface UserRecord {
  id: string;
  employeeId: string | null;
  empCode?: string | null;
  name: string;
  mobile: string;
  passwordHash?: string;
  role: Role;
  siteIds: string[];
  avatarFilename?: string | null;
  createdAt: string;
}

const SITE_ORDER: Record<string, number> = {
  ksh: 1,
  anatatech: 2,
  'hyundai-mobis': 3,
  jmti: 4,
  sungwoo: 5,
  tafe: 6,
  das: 7,
};

function sortSites(sites: Site[]): Site[] {
  return [...sites].sort((a, b) => (SITE_ORDER[a.id] ?? 99) - (SITE_ORDER[b.id] ?? 99));
}

function parseSiteIds(val: unknown): string[] {
  if (Array.isArray(val)) return val.map((x) => String(x));
  if (typeof val === 'string') {
    try {
      const p = JSON.parse(val);
      return Array.isArray(p) ? p.map((x) => String(x)) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapPgAttendance(row: Record<string, unknown>, empById: Map<string, { fullName: string; empCode: string }>, siteById: Map<string, Site>, userNameById: Map<string, string>): AttendanceRecord {
  const emp = empById.get(String(row.employee_id));
  const site = siteById.get(String(row.site_id));
  const approverId = row.approved_by ? String(row.approved_by) : null;
  return {
    id: String(row.id),
    employeeId: String(row.employee_id),
    employeeName: emp?.fullName,
    empCode: emp?.empCode,
    siteId: String(row.site_id),
    siteName: site?.name,
    shiftDate: String(row.shift_date),
    shiftCode: row.shift_code as ShiftCode,
    otHours: Number(row.ot_hours ?? 0),
    punchedAt: String(row.punched_at),
    latitude: row.latitude != null ? Number(row.latitude) : null,
    longitude: row.longitude != null ? Number(row.longitude) : null,
    distanceMeters: row.distance_meters != null ? Number(row.distance_meters) : null,
    geofenceStatus: row.geofence_status as AttendanceRecord['geofenceStatus'],
    selfieFilename: row.selfie_object_path ? String(row.selfie_object_path) : null,
    punchedOutAt: row.punched_out_at ? String(row.punched_out_at) : null,
    outLatitude: row.out_latitude != null ? Number(row.out_latitude) : null,
    outLongitude: row.out_longitude != null ? Number(row.out_longitude) : null,
    outDistanceMeters: row.out_distance_meters != null ? Number(row.out_distance_meters) : null,
    outGeofenceStatus: row.out_geofence_status ? (row.out_geofence_status as AttendanceRecord['geofenceStatus']) : null,
    outSelfieFilename: row.out_selfie_object_path ? String(row.out_selfie_object_path) : null,
    workedHours: row.worked_hours != null ? Number(row.worked_hours) : null,
    selfieDeletedAt: row.selfie_deleted_at ? String(row.selfie_deleted_at) : null,
    status: row.status as AttendanceRecord['status'],
    approvedBy: approverId,
    approvedByName: approverId ? userNameById.get(approverId) ?? null : null,
    approvedAt: row.approved_at ? String(row.approved_at) : null,
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    isSupervisorOverride: Boolean(row.is_supervisor_override),
    overrideReason: row.override_reason ? String(row.override_reason) : null,
    createdBy: String(row.created_by),
    offlineQueued: Boolean(row.offline_queued),
  };
}

/* ==================== SETTINGS ==================== */

export async function dbGetSetting(key: string, fallback: string): Promise<string> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const { data } = await sb.from('settings').select('value').eq('key', key).maybeSingle();
    return data?.value != null ? String(data.value) : fallback;
  }
  return sqliteGetSetting(getDb(), key, fallback);
}

/* ==================== SITES ==================== */

export async function dbGetSites(withCounts = true): Promise<Site[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const { data: siteRows, error } = await sb.from('sites').select('*');
    if (error) throw new Error(error.message);
    const sites = (siteRows ?? []).map((r) => mapSite(r as Record<string, unknown>));

    if (withCounts) {
      const [{ data: emps }, { data: supUsers }] = await Promise.all([
        sb.from('employees').select('site_id, role, status').eq('status', 'Active'),
        sb.from('users').select('site_ids').eq('role', 'supervisor'),
      ]);
      const opCount = new Map<string, number>();
      for (const e of emps ?? []) {
        if (e.role === 'operator') {
          opCount.set(String(e.site_id), (opCount.get(String(e.site_id)) ?? 0) + 1);
        }
      }
      const supCount = new Map<string, number>();
      for (const u of supUsers ?? []) {
        for (const sid of parseSiteIds(u.site_ids)) {
          supCount.set(sid, (supCount.get(sid) ?? 0) + 1);
        }
      }
      for (const s of sites) {
        s.activeOperatorCount = opCount.get(s.id) ?? 0;
        s.supervisorCount = supCount.get(s.id) ?? 0;
      }
    }
    return sortSites(sites);
  }

  const db = getDb();
  const rows = db
    .prepare(`
      SELECT
        s.*,
        (SELECT COUNT(*) FROM employees e WHERE e.site_id = s.id AND e.role = 'operator' AND e.status = 'Active') AS active_operator_count
      FROM sites s
    `)
    .all() as Array<Record<string, unknown>>;
  const sites = rows.map(mapSite);
  if (withCounts) {
    const supUsers = db
      .prepare("SELECT site_ids_json FROM users WHERE role = 'supervisor'")
      .all() as Array<{ site_ids_json: string }>;
    const supCount = new Map<string, number>();
    for (const su of supUsers) {
      for (const sid of parseSiteIds(su.site_ids_json)) {
        supCount.set(sid, (supCount.get(sid) ?? 0) + 1);
      }
    }
    for (const s of sites) {
      s.supervisorCount = supCount.get(s.id) ?? 0;
    }
  }
  return sortSites(sites);
}

export async function dbGetSiteById(id: string): Promise<Site | null> {
  const sites = await dbGetSites(false);
  return sites.find((s) => s.id === id) ?? null;
}

export async function dbUpdateSite(
  id: string,
  patch: Partial<
    Pick<
      Site,
      'latitude' | 'longitude' | 'radiusMeters' | 'forkliftCount' | 'address' | 'clientContact' | 'shiftTimings'
    >
  >
): Promise<Site | null> {
  const existing = await dbGetSiteById(id);
  if (!existing) return null;

  const base = {
    latitude: patch.latitude != null ? Number(patch.latitude) : existing.latitude,
    longitude: patch.longitude != null ? Number(patch.longitude) : existing.longitude,
    radius_meters:
      patch.radiusMeters != null ? Math.max(50, Math.min(5000, Number(patch.radiusMeters))) : existing.radiusMeters,
    forklift_count: patch.forkliftCount != null ? Math.max(0, Number(patch.forkliftCount)) : existing.forkliftCount,
    address: patch.address != null ? String(patch.address).trim() : existing.address,
    client_contact: patch.clientContact != null ? String(patch.clientContact).trim() : existing.clientContact,
  };
  const nextTimings: SiteShiftTimings | undefined = patch.shiftTimings ?? existing.shiftTimings;

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from('sites')
      .update({ ...base, shift_timings: nextTimings })
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapSite(data as Record<string, unknown>);
  }

  const db = getDb();
  db.prepare(`
    UPDATE sites
    SET latitude = ?, longitude = ?, radius_meters = ?, forklift_count = ?, address = ?, client_contact = ?, shift_timings_json = ?
    WHERE id = ?
  `).run(
    base.latitude,
    base.longitude,
    base.radius_meters,
    base.forklift_count,
    base.address,
    base.client_contact,
    JSON.stringify(nextTimings),
    id
  );
  const updated = db.prepare('SELECT * FROM sites WHERE id = ?').get(id) as Record<string, unknown>;
  return mapSite(updated);
}

/* ==================== EMPLOYEES ==================== */

export async function dbGetEmployees(): Promise<Employee[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const [{ data: empRows, error }, sites] = await Promise.all([
      sb.from('employees').select('*').order('emp_code'),
      dbGetSites(false),
    ]);
    if (error) throw new Error(error.message);
    const siteMap = new Map(sites.map((s) => [s.id, s]));
    return (empRows ?? [])
      .map((r) => {
        const site = siteMap.get(String(r.site_id));
        return mapEmployee({
          ...(r as Record<string, unknown>),
          site_name: site?.name,
          billing_cycle: site?.billingCycle,
        });
      })
      .sort((a, b) => (a.siteName || '').localeCompare(b.siteName || '') || a.empCode.localeCompare(b.empCode));
  }

  const rows = getDb()
    .prepare(`
      SELECT e.*, s.name AS site_name, s.billing_cycle
      FROM employees e
      JOIN sites s ON s.id = e.site_id
      ORDER BY s.name, e.emp_code
    `)
    .all() as Array<Record<string, unknown>>;
  return rows.map(mapEmployee);
}

export async function dbGetEmployeeById(id: string): Promise<Employee | null> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const { data } = await sb.from('employees').select('*').eq('id', id).maybeSingle();
    if (!data) return null;
    const site = await dbGetSiteById(String(data.site_id));
    return mapEmployee({
      ...(data as Record<string, unknown>),
      site_name: site?.name,
      billing_cycle: site?.billingCycle,
    });
  }

  const row = getDb()
    .prepare('SELECT e.*, s.name AS site_name, s.billing_cycle FROM employees e JOIN sites s ON s.id = e.site_id WHERE e.id = ?')
    .get(id) as Record<string, unknown> | undefined;
  return row ? mapEmployee(row) : null;
}

export interface CreateEmployeeInput {
  empCode: string;
  fullName: string;
  role: 'operator' | 'supervisor';
  siteId: string;
  joiningDate: string;
  status: 'Active' | 'Exited';
  lastWorkingDay: string | null;
  exitReasonCode: string | null;
  uan: string;
  esiNo: string;
  aadhaar: string;
  pan: string;
  mobile: string;
  bankAccountNo: string;
  ifsc: string;
  place: string;
  monthlyBasicDa: number;
  monthlyHra: number;
  dailyRate: number;
  otRate: number;
  paidDaysCap: number;
  pfApplicable: boolean;
  esiApplicable: boolean;
  isAge58Plus: boolean;
}

export async function dbGenerateEmpCode(siteId: string, siteCode: string): Promise<string> {
  const existing = await dbGetEmployees();
  const count = existing.filter((e) => e.siteId === siteId).length;
  const usedCodes = new Set(existing.map((e) => e.empCode));
  let candidate = `${siteCode}-${String(count + 1).padStart(3, '0')}`;
  while (usedCodes.has(candidate)) {
    candidate = `${siteCode}-${crypto.randomInt(200, 999)}`;
  }
  return candidate;
}

export async function dbCreateEmployee(input: CreateEmployeeInput): Promise<Employee> {
  const id = `emp-${crypto.randomUUID().slice(0, 8)}`;
  const nowIso = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from('employees')
      .insert({
        id,
        emp_code: input.empCode,
        full_name: input.fullName,
        role: input.role,
        site_id: input.siteId,
        joining_date: input.joiningDate,
        status: input.status,
        last_working_day: input.lastWorkingDay,
        exit_reason_code: input.exitReasonCode,
        uan: input.uan,
        esi_no: input.esiNo,
        aadhaar: input.aadhaar,
        pan: input.pan,
        mobile: input.mobile,
        bank_account_no: input.bankAccountNo,
        ifsc: input.ifsc,
        place: input.place,
        monthly_basic_da: input.monthlyBasicDa,
        monthly_hra: input.monthlyHra,
        daily_rate: input.dailyRate,
        ot_rate: input.otRate,
        paid_days_cap: input.paidDaysCap,
        pf_applicable: input.pfApplicable,
        esi_applicable: input.esiApplicable,
        is_age_58_plus: input.isAge58Plus,
        created_at: nowIso,
      })
      .select('*')
      .single();
    if (error) {
      if (error.code === '23505') throw new Error('UNIQUE_EMP_CODE');
      throw new Error(error.message);
    }
    const site = await dbGetSiteById(input.siteId);
    return mapEmployee({ ...(data as Record<string, unknown>), site_name: site?.name, billing_cycle: site?.billingCycle });
  }

  const db = getDb();
  db.prepare(`
    INSERT INTO employees (
      id, emp_code, full_name, role, site_id, joining_date, status, last_working_day, exit_reason_code,
      uan, esi_no, aadhaar, pan, mobile, bank_account_no, ifsc, place,
      monthly_basic_da, monthly_hra, daily_rate, ot_rate, paid_days_cap,
      pf_applicable, esi_applicable, is_age_58_plus, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, input.empCode, input.fullName, input.role, input.siteId, input.joiningDate,
    input.status, input.lastWorkingDay, input.exitReasonCode,
    input.uan, input.esiNo, input.aadhaar, input.pan, input.mobile,
    input.bankAccountNo, input.ifsc, input.place,
    input.monthlyBasicDa, input.monthlyHra, input.dailyRate, input.otRate, input.paidDaysCap,
    input.pfApplicable ? 1 : 0, input.esiApplicable ? 1 : 0, input.isAge58Plus ? 1 : 0, nowIso
  );
  return (await dbGetEmployeeById(id))!;
}

export async function dbUpdateEmployee(id: string, patch: Partial<CreateEmployeeInput>): Promise<Employee | null> {
  const existing = await dbGetEmployeeById(id);
  if (!existing) return null;

  const status = patch.status === 'Exited' ? 'Exited' : patch.status === 'Active' ? 'Active' : existing.status;
  const lastWorkingDay =
    status === 'Exited' ? (patch.lastWorkingDay ?? existing.lastWorkingDay ?? new Date().toISOString().slice(0, 10)) : null;
  const exitReasonCode =
    status === 'Exited' ? (patch.exitReasonCode ?? existing.exitReasonCode ?? '2') : null;

  const merged = {
    full_name: patch.fullName ?? existing.fullName,
    role: patch.role ?? existing.role,
    site_id: patch.siteId ?? existing.siteId,
    joining_date: patch.joiningDate ?? existing.joiningDate,
    status,
    last_working_day: lastWorkingDay,
    exit_reason_code: exitReasonCode,
    uan: patch.uan ?? existing.uan,
    esi_no: patch.esiNo ?? existing.esiNo,
    aadhaar: patch.aadhaar ?? existing.aadhaar,
    pan: patch.pan ?? existing.pan,
    mobile: patch.mobile ?? existing.mobile,
    bank_account_no: patch.bankAccountNo ?? existing.bankAccountNo,
    ifsc: patch.ifsc ?? existing.ifsc,
    place: patch.place ?? existing.place,
    monthly_basic_da: patch.monthlyBasicDa ?? existing.monthlyBasicDa,
    monthly_hra: patch.monthlyHra ?? existing.monthlyHra,
    daily_rate: patch.dailyRate ?? existing.dailyRate,
    ot_rate: patch.otRate ?? existing.otRate,
    paid_days_cap: patch.paidDaysCap ?? existing.paidDaysCap,
    pf_applicable: patch.pfApplicable ?? existing.pfApplicable,
    esi_applicable: patch.esiApplicable ?? existing.esiApplicable,
    is_age_58_plus: patch.isAge58Plus ?? existing.isAge58Plus,
  };

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb.from('employees').update(merged).eq('id', id).select('*').single();
    if (error) throw new Error(error.message);
    if (merged.role === 'operator' && merged.site_id !== existing.siteId) {
      await sb.from('users').update({ site_ids: [merged.site_id] }).eq('employee_id', id).eq('role', 'operator');
    }
    const site = await dbGetSiteById(merged.site_id);
    return mapEmployee({ ...(data as Record<string, unknown>), site_name: site?.name, billing_cycle: site?.billingCycle });
  }

  getDb()
    .prepare(`
      UPDATE employees SET
        full_name = ?, role = ?, site_id = ?, joining_date = ?, status = ?,
        last_working_day = ?, exit_reason_code = ?,
        uan = ?, esi_no = ?, aadhaar = ?, pan = ?, mobile = ?,
        bank_account_no = ?, ifsc = ?, place = ?,
        monthly_basic_da = ?, monthly_hra = ?, daily_rate = ?, ot_rate = ?, paid_days_cap = ?,
        pf_applicable = ?, esi_applicable = ?, is_age_58_plus = ?
      WHERE id = ?
    `)
    .run(
      merged.full_name, merged.role, merged.site_id, merged.joining_date, merged.status,
      merged.last_working_day, merged.exit_reason_code,
      merged.uan, merged.esi_no, merged.aadhaar, merged.pan, merged.mobile,
      merged.bank_account_no, merged.ifsc, merged.place,
      merged.monthly_basic_da, merged.monthly_hra, merged.daily_rate, merged.ot_rate, merged.paid_days_cap,
      merged.pf_applicable ? 1 : 0, merged.esi_applicable ? 1 : 0, merged.is_age_58_plus ? 1 : 0, id
    );
  if (merged.role === 'operator' && merged.site_id !== existing.siteId) {
    getDb()
      .prepare("UPDATE users SET site_ids_json = ? WHERE employee_id = ? AND role = 'operator'")
      .run(JSON.stringify([merged.site_id]), id);
  }
  return dbGetEmployeeById(id);
}

export async function dbDeleteEmployee(id: string): Promise<{ ok: boolean; error?: string }> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const [{ count: attCnt }, { count: advCnt }] = await Promise.all([
      sb.from('attendance').select('*', { count: 'exact', head: true }).eq('employee_id', id),
      sb.from('advances').select('*', { count: 'exact', head: true }).eq('employee_id', id),
    ]);
    if ((attCnt ?? 0) > 0 || (advCnt ?? 0) > 0) {
      return {
        ok: false,
        error: 'Cannot permanently delete an employee with attendance/advance history. Mark them as Exited instead to preserve PF/ESI compliance records.',
      };
    }
    await sb.from('users').update({ employee_id: null }).eq('employee_id', id);
    const { error } = await sb.from('employees').delete().eq('id', id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }

  const db = getDb();
  const attCnt = (db.prepare('SELECT COUNT(*) AS cnt FROM attendance WHERE employee_id = ?').get(id) as { cnt: number }).cnt;
  const advCnt = (db.prepare('SELECT COUNT(*) AS cnt FROM advances WHERE employee_id = ?').get(id) as { cnt: number }).cnt;
  if (attCnt > 0 || advCnt > 0) {
    return {
      ok: false,
      error: 'Cannot permanently delete an employee with attendance/advance history. Mark them as Exited instead to preserve PF/ESI compliance records.',
    };
  }
  db.prepare('UPDATE users SET employee_id = NULL WHERE employee_id = ?').run(id);
  const res = db.prepare('DELETE FROM employees WHERE id = ?').run(id);
  if (Number(res.changes) === 0) return { ok: false, error: 'Employee not found' };
  return { ok: true };
}

/* ==================== USERS ==================== */

export async function dbGetUsers(): Promise<UserRecord[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const [{ data: uRows, error }, { data: eRows }] = await Promise.all([
      sb.from('users').select('id, employee_id, name, mobile, role, site_ids, avatar_filename, created_at'),
      sb.from('employees').select('id, emp_code'),
    ]);
    if (error) throw new Error(error.message);
    const codeMap = new Map((eRows ?? []).map((e) => [String(e.id), String(e.emp_code)]));
    const order: Record<string, number> = { admin: 1, supervisor: 2, operator: 3 };
    return (uRows ?? [])
      .map((r) => ({
        id: String(r.id),
        employeeId: r.employee_id ? String(r.employee_id) : null,
        empCode: r.employee_id ? codeMap.get(String(r.employee_id)) ?? null : null,
        name: String(r.name),
        mobile: String(r.mobile),
        role: r.role as Role,
        siteIds: parseSiteIds(r.site_ids),
        avatarFilename: r.avatar_filename ? String(r.avatar_filename) : null,
        createdAt: String(r.created_at),
      }))
      .sort((a, b) => (order[a.role] ?? 9) - (order[b.role] ?? 9) || a.name.localeCompare(b.name));
  }

  const rows = getDb()
    .prepare(`
      SELECT u.id, u.employee_id, u.name, u.mobile, u.role, u.site_ids_json, u.avatar_filename, u.created_at, e.emp_code
      FROM users u LEFT JOIN employees e ON e.id = u.employee_id
      ORDER BY CASE u.role WHEN 'admin' THEN 1 WHEN 'supervisor' THEN 2 ELSE 3 END, u.name
    `)
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    employeeId: r.employee_id ? String(r.employee_id) : null,
    empCode: r.emp_code ? String(r.emp_code) : null,
    name: String(r.name),
    mobile: String(r.mobile),
    role: r.role as Role,
    siteIds: parseSiteIds(r.site_ids_json),
    avatarFilename: r.avatar_filename ? String(r.avatar_filename) : null,
    createdAt: String(r.created_at),
  }));
}

export async function dbGetUserByMobile(mobile: string, includeHash = false): Promise<UserRecord | null> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const cols = includeHash
      ? 'id, employee_id, name, mobile, password_hash, role, site_ids, avatar_filename, created_at'
      : 'id, employee_id, name, mobile, role, site_ids, avatar_filename, created_at';
    const { data } = await sb.from('users').select(cols).eq('mobile', mobile).maybeSingle();
    if (!data) return null;
    const d = data as unknown as Record<string, unknown>;
    return {
      id: String(d.id),
      employeeId: d.employee_id ? String(d.employee_id) : null,
      name: String(d.name),
      mobile: String(d.mobile),
      passwordHash: includeHash ? String(d.password_hash) : undefined,
      role: d.role as Role,
      siteIds: parseSiteIds(d.site_ids),
      avatarFilename: d.avatar_filename ? String(d.avatar_filename) : null,
      createdAt: String(d.created_at),
    };
  }

  const row = getDb()
    .prepare('SELECT id, employee_id, name, mobile, password_hash, role, site_ids_json, avatar_filename, created_at FROM users WHERE mobile = ?')
    .get(mobile) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    id: String(row.id),
    employeeId: row.employee_id ? String(row.employee_id) : null,
    name: String(row.name),
    mobile: String(row.mobile),
    passwordHash: includeHash ? String(row.password_hash) : undefined,
    role: row.role as Role,
    siteIds: parseSiteIds(row.site_ids_json),
    avatarFilename: row.avatar_filename ? String(row.avatar_filename) : null,
    createdAt: String(row.created_at),
  };
}

export async function dbGetUserById(id: string): Promise<UserRecord | null> {
  const all = await dbGetUsers();
  return all.find((u) => u.id === id) ?? null;
}

export async function dbCreateUser(input: {
  name: string;
  mobile: string;
  password: string;
  role: Role;
  employeeId: string | null;
  siteIds: string[];
}): Promise<UserRecord> {
  const id = `user-${crypto.randomUUID().slice(0, 8)}`;
  const nowIso = new Date().toISOString();
  const passwordHash = hashPassword(input.password);

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from('users')
      .insert({
        id,
        employee_id: input.employeeId,
        name: input.name,
        mobile: input.mobile,
        password_hash: passwordHash,
        role: input.role,
        site_ids: input.siteIds,
        created_at: nowIso,
      })
      .select('id, employee_id, name, mobile, role, site_ids, created_at')
      .single();
    if (error) {
      if (error.code === '23505') throw new Error('UNIQUE_MOBILE');
      throw new Error(error.message);
    }
    return {
      id: String(data.id),
      employeeId: data.employee_id ? String(data.employee_id) : null,
      name: String(data.name),
      mobile: String(data.mobile),
      role: data.role as Role,
      siteIds: parseSiteIds(data.site_ids),
      createdAt: String(data.created_at),
    };
  }

  getDb()
    .prepare('INSERT INTO users (id, employee_id, name, mobile, password_hash, role, site_ids_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, input.employeeId, input.name, input.mobile, passwordHash, input.role, JSON.stringify(input.siteIds), nowIso);
  return { id, employeeId: input.employeeId, name: input.name, mobile: input.mobile, role: input.role, siteIds: input.siteIds, createdAt: nowIso };
}

export async function dbUpdateUser(
  id: string,
  patch: {
    name?: string;
    mobile?: string;
    role?: Role;
    employeeId?: string | null;
    siteIds?: string[];
    newPassword?: string;
    avatarFilename?: string | null;
  }
): Promise<UserRecord | null> {
  const existing = await dbGetUserById(id);
  if (!existing) return null;

  const nextName = patch.name ?? existing.name;
  const nextMobile = patch.mobile ?? existing.mobile;
  const nextRole = patch.role ?? existing.role;
  const nextEmployeeId = patch.employeeId !== undefined ? patch.employeeId : existing.employeeId;
  const nextSiteIds = patch.siteIds ?? existing.siteIds;
  const nextAvatar = patch.avatarFilename !== undefined ? patch.avatarFilename : (existing.avatarFilename ?? null);
  const nextHash = patch.newPassword ? hashPassword(patch.newPassword) : null;

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const updateObj: Record<string, unknown> = {
      name: nextName,
      mobile: nextMobile,
      role: nextRole,
      employee_id: nextEmployeeId,
      site_ids: nextSiteIds,
      avatar_filename: nextAvatar,
    };
    if (nextHash) updateObj.password_hash = nextHash;
    const { error } = await sb.from('users').update(updateObj).eq('id', id);
    if (error) {
      if (error.code === '23505') throw new Error('UNIQUE_MOBILE');
      throw new Error(error.message);
    }
    if (nextRole === 'supervisor' && nextEmployeeId && nextSiteIds.length > 0) {
      await sb.from('employees').update({ site_id: nextSiteIds[0] }).eq('id', nextEmployeeId);
    }
  } else {
    const db = getDb();
    if (nextHash) {
      db.prepare('UPDATE users SET name = ?, mobile = ?, role = ?, employee_id = ?, site_ids_json = ?, avatar_filename = ?, password_hash = ? WHERE id = ?').run(
        nextName, nextMobile, nextRole, nextEmployeeId, JSON.stringify(nextSiteIds), nextAvatar, nextHash, id
      );
    } else {
      db.prepare('UPDATE users SET name = ?, mobile = ?, role = ?, employee_id = ?, site_ids_json = ?, avatar_filename = ? WHERE id = ?').run(
        nextName, nextMobile, nextRole, nextEmployeeId, JSON.stringify(nextSiteIds), nextAvatar, id
      );
    }
    if (nextRole === 'supervisor' && nextEmployeeId && nextSiteIds.length > 0) {
      db.prepare('UPDATE employees SET site_id = ? WHERE id = ?').run(nextSiteIds[0], nextEmployeeId);
    }
  }

  return {
    id,
    employeeId: nextEmployeeId,
    name: nextName,
    mobile: nextMobile,
    role: nextRole,
    siteIds: nextSiteIds,
    avatarFilename: nextAvatar,
    createdAt: existing.createdAt,
  };
}

export async function dbFindUserByAvatar(filename: string): Promise<UserRecord | null> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const { data } = await sb
      .from('users')
      .select('id, employee_id, name, mobile, role, site_ids, avatar_filename, created_at')
      .eq('avatar_filename', filename)
      .maybeSingle();
    if (!data) return null;
    return {
      id: String(data.id),
      employeeId: data.employee_id ? String(data.employee_id) : null,
      name: String(data.name),
      mobile: String(data.mobile),
      role: data.role as Role,
      siteIds: parseSiteIds(data.site_ids),
      avatarFilename: data.avatar_filename ? String(data.avatar_filename) : null,
      createdAt: String(data.created_at),
    };
  }
  const row = getDb()
    .prepare('SELECT id, employee_id, name, mobile, role, site_ids_json, avatar_filename, created_at FROM users WHERE avatar_filename = ?')
    .get(filename) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    id: String(row.id),
    employeeId: row.employee_id ? String(row.employee_id) : null,
    name: String(row.name),
    mobile: String(row.mobile),
    role: row.role as Role,
    siteIds: parseSiteIds(row.site_ids_json),
    avatarFilename: row.avatar_filename ? String(row.avatar_filename) : null,
    createdAt: String(row.created_at),
  };
}

export async function dbDeleteUser(id: string): Promise<boolean> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const { error } = await sb.from('users').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return true;
  }
  const res = getDb().prepare('DELETE FROM users WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

/* ==================== ATTENDANCE ==================== */

export async function dbGetAttendance(filters: {
  employeeId?: string;
  siteIds?: string[];
  siteId?: string;
  status?: string;
  date?: string;
  shift?: string;
  overrideOnly?: boolean;
  limit?: number;
} = {}): Promise<AttendanceRecord[]> {
  const limit = Math.min(2000, Math.max(1, filters.limit ?? 200));

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    let q = sb.from('attendance').select('*').order('shift_date', { ascending: false }).order('punched_at', { ascending: false }).limit(limit);
    if (filters.employeeId) q = q.eq('employee_id', filters.employeeId);
    if (filters.siteId) q = q.eq('site_id', filters.siteId);
    else if (filters.siteIds) {
      if (filters.siteIds.length === 0) return [];
      q = q.in('site_id', filters.siteIds);
    }
    if (filters.status) q = q.eq('status', filters.status);
    if (filters.date) q = q.eq('shift_date', filters.date);
    if (filters.shift) q = q.eq('shift_code', filters.shift);
    if (filters.overrideOnly) q = q.eq('is_supervisor_override', true);

    const [{ data: rows, error }, emps, sites, users] = await Promise.all([
      q,
      dbGetEmployees(),
      dbGetSites(false),
      dbGetUsers(),
    ]);
    if (error) throw new Error(error.message);
    const empMap = new Map(emps.map((e) => [e.id, { fullName: e.fullName, empCode: e.empCode }]));
    const siteMap = new Map(sites.map((s) => [s.id, s]));
    const userMap = new Map(users.map((u) => [u.id, u.name]));
    return (rows ?? []).map((r) => mapPgAttendance(r as Record<string, unknown>, empMap, siteMap, userMap));
  }

  const clauses: string[] = [];
  const params: Array<string | number> = [];
  if (filters.employeeId) {
    clauses.push('a.employee_id = ?');
    params.push(filters.employeeId);
  }
  if (filters.siteId) {
    clauses.push('a.site_id = ?');
    params.push(filters.siteId);
  } else if (filters.siteIds) {
    if (filters.siteIds.length === 0) return [];
    clauses.push(`a.site_id IN (${filters.siteIds.map(() => '?').join(',')})`);
    params.push(...filters.siteIds);
  }
  if (filters.status) {
    clauses.push('a.status = ?');
    params.push(filters.status);
  }
  if (filters.date) {
    clauses.push('a.shift_date = ?');
    params.push(filters.date);
  }
  if (filters.shift) {
    clauses.push('a.shift_code = ?');
    params.push(filters.shift);
  }
  if (filters.overrideOnly) {
    clauses.push('a.is_supervisor_override = 1');
  }
  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = getDb()
    .prepare(`
      SELECT a.*, e.full_name AS employee_name, e.emp_code, s.name AS site_name, u.name AS approved_by_name
      FROM attendance a
      JOIN employees e ON e.id = a.employee_id
      JOIN sites s ON s.id = a.site_id
      LEFT JOIN users u ON u.id = a.approved_by
      ${whereSql}
      ORDER BY a.shift_date DESC, a.punched_at DESC
      LIMIT ?
    `)
    .all(...params, limit) as Array<Record<string, unknown>>;
  return rows.map(mapAttendance);
}

export async function dbGetAttendanceById(id: string): Promise<AttendanceRecord | null> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const { data } = await sb.from('attendance').select('*').eq('id', id).maybeSingle();
    if (!data) return null;
    const [emps, sites, users] = await Promise.all([dbGetEmployees(), dbGetSites(false), dbGetUsers()]);
    return mapPgAttendance(
      data as Record<string, unknown>,
      new Map(emps.map((e) => [e.id, { fullName: e.fullName, empCode: e.empCode }])),
      new Map(sites.map((s) => [s.id, s])),
      new Map(users.map((u) => [u.id, u.name]))
    );
  }
  const row = getDb()
    .prepare(`
      SELECT a.*, e.full_name AS employee_name, e.emp_code, s.name AS site_name, u.name AS approved_by_name
      FROM attendance a
      JOIN employees e ON e.id = a.employee_id
      JOIN sites s ON s.id = a.site_id
      LEFT JOIN users u ON u.id = a.approved_by
      WHERE a.id = ?
    `)
    .get(id) as Record<string, unknown> | undefined;
  return row ? mapAttendance(row) : null;
}

export async function dbCreateAttendance(rec: {
  employeeId: string;
  siteId: string;
  shiftDate: string;
  shiftCode: ShiftCode;
  otHours: number;
  latitude: number | null;
  longitude: number | null;
  distanceMeters: number | null;
  geofenceStatus: 'inside' | 'outside' | 'override';
  selfieFilename: string | null;
  status: 'pending' | 'approved';
  approvedBy: string | null;
  approvedAt: string | null;
  isSupervisorOverride: boolean;
  overrideReason: string | null;
  createdBy: string;
  offlineQueued: boolean;
}): Promise<AttendanceRecord> {
  const id = `att-${crypto.randomUUID().slice(0, 10)}`;
  const nowIso = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const { error } = await sb.from('attendance').insert({
      id,
      employee_id: rec.employeeId,
      site_id: rec.siteId,
      shift_date: rec.shiftDate,
      shift_code: rec.shiftCode,
      ot_hours: rec.otHours,
      punched_at: nowIso,
      latitude: rec.latitude,
      longitude: rec.longitude,
      distance_meters: rec.distanceMeters,
      geofence_status: rec.geofenceStatus,
      selfie_object_path: rec.selfieFilename,
      status: rec.status,
      approved_by: rec.approvedBy,
      approved_at: rec.approvedAt,
      rejection_reason: null,
      is_supervisor_override: rec.isSupervisorOverride,
      override_reason: rec.overrideReason,
      created_by: rec.createdBy,
      offline_queued: rec.offlineQueued,
    });
    if (error) throw new Error(error.message);
    return (await dbGetAttendanceById(id))!;
  }

  getDb()
    .prepare(`
      INSERT INTO attendance (
        id, employee_id, site_id, shift_date, shift_code, ot_hours, punched_at,
        latitude, longitude, distance_meters, geofence_status, selfie_filename,
        status, approved_by, approved_at, rejection_reason,
        is_supervisor_override, override_reason, created_by, offline_queued
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      id, rec.employeeId, rec.siteId, rec.shiftDate, rec.shiftCode, rec.otHours, nowIso,
      rec.latitude, rec.longitude, rec.distanceMeters, rec.geofenceStatus, rec.selfieFilename,
      rec.status, rec.approvedBy, rec.approvedAt, null,
      rec.isSupervisorOverride ? 1 : 0, rec.overrideReason, rec.createdBy, rec.offlineQueued ? 1 : 0
    );
  return (await dbGetAttendanceById(id))!;
}

export async function dbUpdateAttendanceStatus(
  id: string,
  action: 'approve' | 'reject',
  actorUserId: string,
  reason?: string
): Promise<AttendanceRecord | null> {
  const nowIso = new Date().toISOString();
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const updateObj =
      action === 'approve'
        ? { status: 'approved', approved_by: actorUserId, approved_at: nowIso, rejection_reason: null }
        : { status: 'rejected', approved_by: actorUserId, approved_at: nowIso, rejection_reason: reason ?? '' };
    const { error } = await sb.from('attendance').update(updateObj).eq('id', id);
    if (error) throw new Error(error.message);
    return dbGetAttendanceById(id);
  }

  if (action === 'approve') {
    getDb().prepare("UPDATE attendance SET status = 'approved', approved_by = ?, approved_at = ?, rejection_reason = NULL WHERE id = ?").run(actorUserId, nowIso, id);
  } else {
    getDb().prepare("UPDATE attendance SET status = 'rejected', approved_by = ?, approved_at = ?, rejection_reason = ? WHERE id = ?").run(actorUserId, nowIso, reason ?? '', id);
  }
  return dbGetAttendanceById(id);
}

export async function dbBulkApproveAttendance(opts: {
  actorUserId: string;
  siteId?: string;
  siteIds?: string[];
  shiftCode?: string;
  onlyInsideGeofence: boolean;
}): Promise<number> {
  const nowIso = new Date().toISOString();
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    let q = sb
      .from('attendance')
      .update({ status: 'approved', approved_by: opts.actorUserId, approved_at: nowIso, rejection_reason: null }, { count: 'exact' })
      .eq('status', 'pending');
    if (opts.siteId) q = q.eq('site_id', opts.siteId);
    else if (opts.siteIds) {
      if (opts.siteIds.length === 0) return 0;
      q = q.in('site_id', opts.siteIds);
    }
    if (opts.shiftCode) q = q.eq('shift_code', opts.shiftCode);
    if (opts.onlyInsideGeofence) q = q.eq('geofence_status', 'inside');
    const { count, error } = await q;
    if (error) throw new Error(error.message);
    return Number(count ?? 0);
  }

  const clauses = ["status = 'pending'"];
  const params: string[] = [];
  if (opts.siteId) {
    clauses.push('site_id = ?');
    params.push(opts.siteId);
  } else if (opts.siteIds) {
    if (opts.siteIds.length === 0) return 0;
    clauses.push(`site_id IN (${opts.siteIds.map(() => '?').join(',')})`);
    params.push(...opts.siteIds);
  }
  if (opts.shiftCode) {
    clauses.push('shift_code = ?');
    params.push(opts.shiftCode);
  }
  if (opts.onlyInsideGeofence) clauses.push("geofence_status = 'inside'");
  const res = getDb()
    .prepare(`UPDATE attendance SET status = 'approved', approved_by = ?, approved_at = ?, rejection_reason = NULL WHERE ${clauses.join(' AND ')}`)
    .run(opts.actorUserId, nowIso, ...params);
  return Number(res.changes);
}

export async function dbFindAttendanceBySelfie(filename: string): Promise<{ employeeId: string; siteId: string } | null> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const { data: inRow } = await sb
      .from('attendance')
      .select('employee_id, site_id')
      .eq('selfie_object_path', filename)
      .limit(1)
      .maybeSingle();
    if (inRow) return { employeeId: String(inRow.employee_id), siteId: String(inRow.site_id) };
    const { data: outRow } = await sb
      .from('attendance')
      .select('employee_id, site_id')
      .eq('out_selfie_object_path', filename)
      .limit(1)
      .maybeSingle();
    if (outRow) return { employeeId: String(outRow.employee_id), siteId: String(outRow.site_id) };
    return null;
  }
  const row = getDb()
    .prepare('SELECT employee_id, site_id FROM attendance WHERE selfie_filename = ? OR out_selfie_filename = ? LIMIT 1')
    .get(filename, filename) as { employee_id: string; site_id: string } | undefined;
  return row ? { employeeId: row.employee_id, siteId: row.site_id } : null;
}

export async function dbPunchOutAttendance(
  id: string,
  payload: {
    latitude: number | null;
    longitude: number | null;
    distanceMeters: number | null;
    geofenceStatus: 'inside' | 'outside' | 'override';
    outSelfieFilename: string | null;
  }
): Promise<AttendanceRecord | null> {
  const existing = await dbGetAttendanceById(id);
  if (!existing) return null;

  const punchedOutAt = new Date().toISOString();
  const inMs = new Date(existing.punchedAt).getTime();
  const outMs = new Date(punchedOutAt).getTime();
  const workedHours = Number.isFinite(inMs) && outMs > inMs
    ? Math.round(((outMs - inMs) / 3600000) * 100) / 100
    : 0;

  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseAdmin()
      .from('attendance')
      .update({
        punched_out_at: punchedOutAt,
        out_latitude: payload.latitude,
        out_longitude: payload.longitude,
        out_distance_meters: payload.distanceMeters,
        out_geofence_status: payload.geofenceStatus,
        out_selfie_object_path: payload.outSelfieFilename,
        worked_hours: workedHours,
      })
      .eq('id', id);
    if (error) throw new Error(error.message);
    return dbGetAttendanceById(id);
  }

  getDb()
    .prepare(`
      UPDATE attendance
      SET punched_out_at = ?, out_latitude = ?, out_longitude = ?, out_distance_meters = ?,
          out_geofence_status = ?, out_selfie_filename = ?, worked_hours = ?
      WHERE id = ?
    `)
    .run(
      punchedOutAt,
      payload.latitude,
      payload.longitude,
      payload.distanceMeters,
      payload.geofenceStatus,
      payload.outSelfieFilename,
      workedHours,
      id
    );
  return dbGetAttendanceById(id);
}

/**
 * Deletes selfie images older than `retentionDays` (default 7 days) from Storage/disk,
 * while strictly keeping attendance timestamps, GPS, geofence badge, worked hours & approvals forever.
 */
export async function dbCleanupOldSelfies(retentionDays = 7): Promise<{ recordsCleaned: number; filesDeleted: number }> {
  const cutoffIso = new Date(Date.now() - retentionDays * 86400000).toISOString();
  const nowIso = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const { data: rows, error } = await sb
      .from('attendance')
      .select('id, selfie_object_path, out_selfie_object_path')
      .lt('punched_at', cutoffIso)
      .is('selfie_deleted_at', null);
    if (error) throw new Error(error.message);

    const targets = (rows ?? []).filter((r) => r.selfie_object_path || r.out_selfie_object_path);
    if (targets.length === 0) return { recordsCleaned: 0, filesDeleted: 0 };

    const files: string[] = [];
    for (const r of targets) {
      if (r.selfie_object_path) files.push(String(r.selfie_object_path));
      if (r.out_selfie_object_path) files.push(String(r.out_selfie_object_path));
    }
    const filesDeleted = await deleteSelfieObjects(files);
    const ids = targets.map((r) => String(r.id));
    await sb
      .from('attendance')
      .update({
        selfie_object_path: null,
        out_selfie_object_path: null,
        selfie_deleted_at: nowIso,
      })
      .in('id', ids);

    return { recordsCleaned: ids.length, filesDeleted };
  }

  const db = getDb();
  const rows = db
    .prepare(`
      SELECT id, selfie_filename, out_selfie_filename
      FROM attendance
      WHERE punched_at < ? AND selfie_deleted_at IS NULL
        AND (selfie_filename IS NOT NULL OR out_selfie_filename IS NOT NULL)
    `)
    .all(cutoffIso) as Array<{ id: string; selfie_filename: string | null; out_selfie_filename: string | null }>;

  if (rows.length === 0) return { recordsCleaned: 0, filesDeleted: 0 };
  const files: string[] = [];
  for (const r of rows) {
    if (r.selfie_filename) files.push(r.selfie_filename);
    if (r.out_selfie_filename) files.push(r.out_selfie_filename);
  }
  const filesDeleted = await deleteSelfieObjects(files);
  const stmt = db.prepare('UPDATE attendance SET selfie_filename = NULL, out_selfie_filename = NULL, selfie_deleted_at = ? WHERE id = ?');
  for (const r of rows) stmt.run(nowIso, r.id);
  return { recordsCleaned: rows.length, filesDeleted };
}

/* ==================== OT WINDOWS (Admin-Controlled OT Days) ==================== */

export async function dbGetOtWindows(opts: { siteId?: string; date?: string } = {}): Promise<OtWindow[]> {
  const sites = await dbGetSites(false);
  const siteMap = new Map(sites.map((s) => [s.id, s.name]));

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    let q = sb.from('ot_windows').select('*').order('ot_date', { ascending: false });
    if (opts.date) q = q.eq('ot_date', opts.date);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    let list = (data ?? []).map((r) => ({
      id: String(r.id),
      siteId: r.site_id ? String(r.site_id) : null,
      siteName: r.site_id ? siteMap.get(String(r.site_id)) ?? String(r.site_id) : 'All Sites',
      otDate: String(r.ot_date),
      maxOtHours: Number(r.max_ot_hours ?? 8),
      notes: String(r.notes ?? ''),
      createdBy: String(r.created_by),
      createdAt: String(r.created_at),
    }));
    if (opts.siteId) {
      list = list.filter((w) => w.siteId === null || w.siteId === opts.siteId);
    }
    return list;
  }

  const rows = getDb()
    .prepare('SELECT * FROM ot_windows ORDER BY ot_date DESC')
    .all() as Array<Record<string, unknown>>;
  let list = rows.map((r) => ({
    id: String(r.id),
    siteId: r.site_id ? String(r.site_id) : null,
    siteName: r.site_id ? siteMap.get(String(r.site_id)) ?? String(r.site_id) : 'All Sites',
    otDate: String(r.ot_date),
    maxOtHours: Number(r.max_ot_hours ?? 8),
    notes: String(r.notes ?? ''),
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
  }));
  if (opts.date) list = list.filter((w) => w.otDate === opts.date);
  if (opts.siteId) list = list.filter((w) => w.siteId === null || w.siteId === opts.siteId);
  return list;
}

export async function dbIsOtAllowedForSiteDate(siteId: string, date: string): Promise<OtWindow | null> {
  const list = await dbGetOtWindows({ siteId, date });
  // Prefer site-specific rule over all-sites rule
  return list.find((w) => w.siteId === siteId) ?? list.find((w) => w.siteId === null) ?? null;
}

export async function dbCreateOtWindow(input: {
  siteId: string | null;
  otDate: string;
  maxOtHours: number;
  notes: string;
  createdBy: string;
}): Promise<OtWindow> {
  const id = `ot-${crypto.randomUUID().slice(0, 8)}`;
  const nowIso = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseAdmin()
      .from('ot_windows')
      .insert({
        id,
        site_id: input.siteId,
        ot_date: input.otDate,
        max_ot_hours: input.maxOtHours,
        notes: input.notes,
        created_by: input.createdBy,
        created_at: nowIso,
      })
      .select('*')
      .single();
    if (error) {
      if (error.code === '23505') throw new Error('OT window already exists for this site and date');
      throw new Error(error.message);
    }
    const siteName = data.site_id ? (await dbGetSiteById(String(data.site_id)))?.name ?? String(data.site_id) : 'All Sites';
    return {
      id: String(data.id),
      siteId: data.site_id ? String(data.site_id) : null,
      siteName,
      otDate: String(data.ot_date),
      maxOtHours: Number(data.max_ot_hours),
      notes: String(data.notes ?? ''),
      createdBy: String(data.created_by),
      createdAt: String(data.created_at),
    };
  }

  const db = getDb();
  const dup = db
    .prepare('SELECT id FROM ot_windows WHERE COALESCE(site_id, ?) = COALESCE(?, ?) AND ot_date = ?')
    .get('__ALL__', input.siteId, '__ALL__', input.otDate);
  if (dup) throw new Error('OT window already exists for this site and date');

  db.prepare(
    'INSERT INTO ot_windows (id, site_id, ot_date, max_ot_hours, notes, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, input.siteId, input.otDate, input.maxOtHours, input.notes, input.createdBy, nowIso);
  const list = await dbGetOtWindows({ date: input.otDate });
  return list.find((w) => w.id === id)!;
}

export async function dbDeleteOtWindow(id: string): Promise<boolean> {
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseAdmin().from('ot_windows').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return true;
  }
  const res = getDb().prepare('DELETE FROM ot_windows WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

/* ==================== SHIFT NOTES ==================== */

export async function dbGetShiftNotes(opts: { siteId?: string; siteIds?: string[] } = {}): Promise<ShiftNote[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    let q = sb.from('shift_notes').select('*').order('note_date', { ascending: false }).order('created_at', { ascending: false }).limit(100);
    if (opts.siteId) q = q.eq('site_id', opts.siteId);
    else if (opts.siteIds) {
      if (opts.siteIds.length === 0) return [];
      q = q.in('site_id', opts.siteIds);
    }
    const [{ data: rows, error }, sites, users] = await Promise.all([q, dbGetSites(false), dbGetUsers()]);
    if (error) throw new Error(error.message);
    const siteMap = new Map(sites.map((s) => [s.id, s.name]));
    const userMap = new Map(users.map((u) => [u.id, u.name]));
    return (rows ?? []).map((r) =>
      mapShiftNote({
        ...(r as Record<string, unknown>),
        site_name: siteMap.get(String(r.site_id)),
        created_by_name: userMap.get(String(r.created_by)),
      })
    );
  }

  const clauses: string[] = [];
  const params: string[] = [];
  if (opts.siteId) {
    clauses.push('n.site_id = ?');
    params.push(opts.siteId);
  } else if (opts.siteIds) {
    if (opts.siteIds.length === 0) return [];
    clauses.push(`n.site_id IN (${opts.siteIds.map(() => '?').join(',')})`);
    params.push(...opts.siteIds);
  }
  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = getDb()
    .prepare(`
      SELECT n.*, s.name AS site_name, u.name AS created_by_name
      FROM shift_notes n JOIN sites s ON s.id = n.site_id LEFT JOIN users u ON u.id = n.created_by
      ${whereSql}
      ORDER BY n.note_date DESC, n.created_at DESC LIMIT 100
    `)
    .all(...params) as Array<Record<string, unknown>>;
  return rows.map(mapShiftNote);
}

export async function dbCreateShiftNote(input: {
  siteId: string;
  noteDate: string;
  shiftCode: ShiftCode;
  forkliftsRunning: number;
  forkliftsTotal: number;
  breakdowns: string;
  relievers: string;
  generalNotes: string;
  createdBy: string;
}): Promise<ShiftNote> {
  const id = `note-${crypto.randomUUID().slice(0, 8)}`;
  const nowIso = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const { error } = await sb.from('shift_notes').insert({
      id,
      site_id: input.siteId,
      note_date: input.noteDate,
      shift_code: input.shiftCode,
      forklifts_running: input.forkliftsRunning,
      forklifts_total: input.forkliftsTotal,
      breakdowns: input.breakdowns,
      relievers: input.relievers,
      general_notes: input.generalNotes,
      created_by: input.createdBy,
      created_at: nowIso,
    });
    if (error) throw new Error(error.message);
    const notes = await dbGetShiftNotes({ siteId: input.siteId });
    return notes.find((n) => n.id === id) ?? notes[0];
  }

  getDb()
    .prepare(`
      INSERT INTO shift_notes (id, site_id, note_date, shift_code, forklifts_running, forklifts_total, breakdowns, relievers, general_notes, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(id, input.siteId, input.noteDate, input.shiftCode, input.forkliftsRunning, input.forkliftsTotal, input.breakdowns, input.relievers, input.generalNotes, input.createdBy, nowIso);
  const row = getDb()
    .prepare('SELECT n.*, s.name AS site_name, u.name AS created_by_name FROM shift_notes n JOIN sites s ON s.id = n.site_id LEFT JOIN users u ON u.id = n.created_by WHERE n.id = ?')
    .get(id) as Record<string, unknown>;
  return mapShiftNote(row);
}

/* ==================== ADVANCES ==================== */

export async function dbGetAdvances(opts: { employeeId?: string; siteId?: string } = {}): Promise<AdvanceRecord[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    let q = sb.from('advances').select('*').order('advance_date', { ascending: false }).order('created_at', { ascending: false });
    if (opts.employeeId) q = q.eq('employee_id', opts.employeeId);
    if (opts.siteId) q = q.eq('site_id', opts.siteId);
    const [{ data: rows, error }, emps, sites] = await Promise.all([q, dbGetEmployees(), dbGetSites(false)]);
    if (error) throw new Error(error.message);
    const empMap = new Map(emps.map((e) => [e.id, e]));
    const siteMap = new Map(sites.map((s) => [s.id, s.name]));
    return (rows ?? []).map((r) => {
      const emp = empMap.get(String(r.employee_id));
      return mapAdvance({
        ...(r as Record<string, unknown>),
        employee_name: emp?.fullName,
        emp_code: emp?.empCode,
        site_name: siteMap.get(String(r.site_id)),
      });
    });
  }

  const clauses: string[] = [];
  const params: string[] = [];
  if (opts.employeeId) {
    clauses.push('adv.employee_id = ?');
    params.push(opts.employeeId);
  }
  if (opts.siteId) {
    clauses.push('adv.site_id = ?');
    params.push(opts.siteId);
  }
  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = getDb()
    .prepare(`
      SELECT adv.*, e.full_name AS employee_name, e.emp_code, s.name AS site_name
      FROM advances adv JOIN employees e ON e.id = adv.employee_id JOIN sites s ON s.id = adv.site_id
      ${whereSql}
      ORDER BY adv.advance_date DESC, adv.created_at DESC
    `)
    .all(...params) as Array<Record<string, unknown>>;
  return rows.map(mapAdvance);
}

export async function dbCreateAdvance(input: {
  employeeId: string;
  siteId: string;
  advanceDate: string;
  amount: number;
  reason: string;
  mode: 'Cash' | 'UPI' | 'Bank';
  approvedBy: string;
  status: 'Pending' | 'Approved' | 'Rejected';
}): Promise<AdvanceRecord> {
  const id = `adv-${crypto.randomUUID().slice(0, 8)}`;
  const nowIso = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseAdmin().from('advances').insert({
      id,
      employee_id: input.employeeId,
      site_id: input.siteId,
      advance_date: input.advanceDate,
      amount: input.amount,
      reason: input.reason,
      mode: input.mode,
      approved_by: input.approvedBy,
      status: input.status,
      created_at: nowIso,
    });
    if (error) throw new Error(error.message);
    const list = await dbGetAdvances({ employeeId: input.employeeId });
    return list.find((a) => a.id === id) ?? list[0];
  }

  getDb()
    .prepare('INSERT INTO advances (id, employee_id, site_id, advance_date, amount, reason, mode, approved_by, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, input.employeeId, input.siteId, input.advanceDate, input.amount, input.reason, input.mode, input.approvedBy, input.status, nowIso);
  const row = getDb()
    .prepare('SELECT adv.*, e.full_name AS employee_name, e.emp_code, s.name AS site_name FROM advances adv JOIN employees e ON e.id = adv.employee_id JOIN sites s ON s.id = adv.site_id WHERE adv.id = ?')
    .get(id) as Record<string, unknown>;
  return mapAdvance(row);
}

export async function dbUpdateAdvanceStatus(
  id: string,
  status: 'Pending' | 'Approved' | 'Rejected',
  approvedBy: string
): Promise<AdvanceRecord | null> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb.from('advances').update({ status, approved_by: approvedBy }).eq('id', id).select('employee_id').maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const list = await dbGetAdvances({ employeeId: String(data.employee_id) });
    return list.find((a) => a.id === id) ?? null;
  }
  const res = getDb().prepare('UPDATE advances SET status = ?, approved_by = ? WHERE id = ?').run(status, approvedBy, id);
  if (Number(res.changes) === 0) return null;
  const row = getDb()
    .prepare('SELECT adv.*, e.full_name AS employee_name, e.emp_code, s.name AS site_name FROM advances adv JOIN employees e ON e.id = adv.employee_id JOIN sites s ON s.id = adv.site_id WHERE adv.id = ?')
    .get(id) as Record<string, unknown>;
  return mapAdvance(row);
}

export async function dbDeleteAdvance(id: string): Promise<boolean> {
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseAdmin().from('advances').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return true;
  }
  const res = getDb().prepare('DELETE FROM advances WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

/* ==================== PAYROLL DEDUCTIONS ==================== */

export async function dbGetAllDeductions(): Promise<Array<{ employeeId: string; month: string; cycle: CycleType; advanceDeduction: number }>> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseAdmin().from('payroll_deductions').select('employee_id, month, cycle, advance_deduction');
    if (error) throw new Error(error.message);
    return (data ?? []).map((d) => ({
      employeeId: String(d.employee_id),
      month: String(d.month),
      cycle: d.cycle as CycleType,
      advanceDeduction: Number(d.advance_deduction ?? 0),
    }));
  }
  const rows = getDb()
    .prepare('SELECT employee_id, month, cycle, advance_deduction FROM payroll_deductions')
    .all() as Array<{ employee_id: string; month: string; cycle: CycleType; advance_deduction: number }>;
  return rows.map((r) => ({
    employeeId: r.employee_id,
    month: r.month,
    cycle: r.cycle,
    advanceDeduction: Number(r.advance_deduction ?? 0),
  }));
}

export async function dbUpsertDeduction(
  employeeId: string,
  month: string,
  cycle: CycleType,
  advanceDeduction: number
): Promise<void> {
  const nowIso = new Date().toISOString();
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseAdmin()
      .from('payroll_deductions')
      .upsert(
        {
          id: `ded-${employeeId}-${month}-${cycle}`,
          employee_id: employeeId,
          month,
          cycle,
          advance_deduction: advanceDeduction,
          updated_at: nowIso,
        },
        { onConflict: 'employee_id,month,cycle' }
      );
    if (error) throw new Error(error.message);
    return;
  }

  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM payroll_deductions WHERE employee_id = ? AND month = ? AND cycle = ?')
    .get(employeeId, month, cycle) as { id: string } | undefined;
  if (existing) {
    db.prepare('UPDATE payroll_deductions SET advance_deduction = ?, updated_at = ? WHERE id = ?').run(advanceDeduction, nowIso, existing.id);
  } else {
    db.prepare('INSERT INTO payroll_deductions (id, employee_id, month, cycle, advance_deduction, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      `ded-${crypto.randomUUID().slice(0, 8)}`, employeeId, month, cycle, advanceDeduction, nowIso
    );
  }
}

/* ==================== BILLING STATUS ==================== */

export async function dbGetBillingStatuses(month: string): Promise<SiteBillingStatus[]> {
  const sites = await dbGetSites(false);
  const nowIso = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    const missing = sites.map((s) => ({
      id: `bill-${s.id}-${month}`,
      site_id: s.id,
      month,
      attendance_locked: 'Pending',
      invoice_submitted: 'Pending',
      payment_received: 'Pending',
      payroll_released: 'Pending',
      pf_filed: 'Pending',
      esi_filed: 'Pending',
      invoice_number: '',
      invoice_amount: 0,
      notes: '',
      updated_at: nowIso,
    }));
    await sb.from('billing_status').upsert(missing, { onConflict: 'site_id,month', ignoreDuplicates: true });
    const { data, error } = await sb.from('billing_status').select('*').eq('month', month);
    if (error) throw new Error(error.message);
    const siteMap = new Map(sites.map((s) => [s.id, s]));
    return (data ?? [])
      .map((r) => {
        const s = siteMap.get(String(r.site_id));
        return mapBilling({ ...(r as Record<string, unknown>), site_name: s?.name ?? '', billing_cycle: s?.billingCycle ?? 'standard' });
      })
      .sort((a, b) => (SITE_ORDER[a.siteId] ?? 99) - (SITE_ORDER[b.siteId] ?? 99));
  }

  const db = getDb();
  const ins = db.prepare(`
    INSERT OR IGNORE INTO billing_status (
      id, site_id, month, attendance_locked, invoice_submitted, payment_received,
      payroll_released, pf_filed, esi_filed, invoice_number, invoice_amount, notes, updated_at
    ) VALUES (?, ?, ?, 'Pending', 'Pending', 'Pending', 'Pending', 'Pending', 'Pending', '', 0, '', ?)
  `);
  for (const s of sites) ins.run(`bill-${s.id}-${month}`, s.id, month, nowIso);
  const rows = db
    .prepare('SELECT b.*, s.name AS site_name, s.billing_cycle FROM billing_status b JOIN sites s ON s.id = b.site_id WHERE b.month = ?')
    .all(month) as Array<Record<string, unknown>>;
  return rows.map(mapBilling).sort((a, b) => (SITE_ORDER[a.siteId] ?? 99) - (SITE_ORDER[b.siteId] ?? 99));
}

export async function dbUpdateBillingStatus(
  siteId: string,
  month: string,
  patch: Partial<{
    attendanceLocked: BillingStatusValue;
    invoiceSubmitted: BillingStatusValue;
    paymentReceived: BillingStatusValue;
    payrollReleased: BillingStatusValue;
    pfFiled: BillingStatusValue;
    esiFiled: BillingStatusValue;
    invoiceNumber: string;
    invoiceAmount: number;
    notes: string;
  }>
): Promise<SiteBillingStatus | null> {
  const all = await dbGetBillingStatuses(month);
  const existing = all.find((x) => x.siteId === siteId);
  if (!existing) return null;

  const valid: BillingStatusValue[] = ['Pending', 'In Progress', 'Done'];
  const pick = (val: BillingStatusValue | undefined, fb: BillingStatusValue) =>
    val && valid.includes(val) ? val : fb;

  const next = {
    attendance_locked: pick(patch.attendanceLocked, existing.attendanceLocked),
    invoice_submitted: pick(patch.invoiceSubmitted, existing.invoiceSubmitted),
    payment_received: pick(patch.paymentReceived, existing.paymentReceived),
    payroll_released: pick(patch.payrollReleased, existing.payrollReleased),
    pf_filed: pick(patch.pfFiled, existing.pfFiled),
    esi_filed: pick(patch.esiFiled, existing.esiFiled),
    invoice_number: patch.invoiceNumber !== undefined ? String(patch.invoiceNumber).trim() : existing.invoiceNumber,
    invoice_amount: patch.invoiceAmount !== undefined ? Math.max(0, Number(patch.invoiceAmount)) : existing.invoiceAmount,
    notes: patch.notes !== undefined ? String(patch.notes).trim() : existing.notes,
    updated_at: new Date().toISOString(),
  };

  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseAdmin().from('billing_status').update(next).eq('site_id', siteId).eq('month', month);
    if (error) throw new Error(error.message);
  } else {
    getDb()
      .prepare(`
        UPDATE billing_status SET
          attendance_locked = ?, invoice_submitted = ?, payment_received = ?,
          payroll_released = ?, pf_filed = ?, esi_filed = ?,
          invoice_number = ?, invoice_amount = ?, notes = ?, updated_at = ?
        WHERE site_id = ? AND month = ?
      `)
      .run(
        next.attendance_locked, next.invoice_submitted, next.payment_received,
        next.payroll_released, next.pf_filed, next.esi_filed,
        next.invoice_number, next.invoice_amount, next.notes, next.updated_at,
        siteId, month
      );
  }

  return (await dbGetBillingStatuses(month)).find((x) => x.siteId === siteId) ?? null;
}
