import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { requireAuth, requireRole, canAccessSite } from '@/lib/auth';
import { getDb, mapEmployee } from '@/lib/db';
import { maskTail } from '@/lib/client-utils';
import type { OperatorProfileDTO } from '@/lib/types';

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if ('error' in auth) return auth.error;
  const { session } = auth;
  const db = getDb();

  // Operators can ONLY read their own masked profile
  if (session.role === 'operator') {
    if (!session.employeeId) {
      return NextResponse.json({ employees: [], profile: null });
    }
    const row = db
      .prepare(`
        SELECT e.*, s.name AS site_name, s.billing_cycle
        FROM employees e JOIN sites s ON s.id = e.site_id
        WHERE e.id = ?
      `)
      .get(session.employeeId) as Record<string, unknown> | undefined;

    if (!row) return NextResponse.json({ employees: [], profile: null });
    const emp = mapEmployee(row);
    const profile: OperatorProfileDTO = {
      id: emp.id,
      empCode: emp.empCode,
      fullName: emp.fullName,
      siteId: emp.siteId,
      siteName: emp.siteName || emp.siteId,
      billingCycle: emp.billingCycle || 'standard',
      joiningDate: emp.joiningDate,
      status: emp.status,
      mobile: emp.mobile,
      place: emp.place,
      uanMasked: maskTail(emp.uan, 4),
      esiMasked: maskTail(emp.esiNo, 4),
      bankMasked: maskTail(emp.bankAccountNo, 4),
      ifsc: emp.ifsc,
      pfApplicable: emp.pfApplicable,
      esiApplicable: emp.esiApplicable,
      dailyRate: emp.dailyRate,
      otRate: emp.otRate,
    };
    return NextResponse.json({ profile });
  }

  const url = req.nextUrl;
  const siteIdFilter = url.searchParams.get('siteId') || '';
  const statusFilter = url.searchParams.get('status') || '';
  const roleFilter = url.searchParams.get('role') || '';
  const cycleFilter = url.searchParams.get('cycle') || '';
  const search = (url.searchParams.get('search') || '').trim().toLowerCase();

  if (siteIdFilter && !canAccessSite(session, siteIdFilter)) {
    return NextResponse.json({ error: 'Access denied for this site' }, { status: 403 });
  }

  const rows = db
    .prepare(`
      SELECT e.*, s.name AS site_name, s.billing_cycle
      FROM employees e
      JOIN sites s ON s.id = e.site_id
      ORDER BY s.name, e.emp_code
    `)
    .all() as Array<Record<string, unknown>>;

  let employees = rows.map(mapEmployee);

  // Scope strictly for supervisors
  if (session.role === 'supervisor') {
    employees = employees.filter((e) => session.siteIds.includes(e.siteId));
  }
  if (siteIdFilter) employees = employees.filter((e) => e.siteId === siteIdFilter);
  if (statusFilter) employees = employees.filter((e) => e.status === statusFilter);
  if (roleFilter) employees = employees.filter((e) => e.role === roleFilter);
  if (cycleFilter) employees = employees.filter((e) => e.billingCycle === cycleFilter);
  if (search) {
    employees = employees.filter(
      (e) =>
        e.fullName.toLowerCase().includes(search) ||
        e.empCode.toLowerCase().includes(search) ||
        e.mobile.includes(search) ||
        e.uan.includes(search) ||
        e.esiNo.includes(search)
    );
  }

  // Supervisors receive roster info WITHOUT sensitive KYC/bank/salary data
  if (session.role === 'supervisor') {
    const safeRoster = employees.map((e) => ({
      id: e.id,
      empCode: e.empCode,
      fullName: e.fullName,
      role: e.role,
      siteId: e.siteId,
      siteName: e.siteName,
      status: e.status,
      mobile: e.mobile,
      place: e.place,
      joiningDate: e.joiningDate,
    }));
    return NextResponse.json({ employees: safeRoster });
  }

  return NextResponse.json({ employees });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(['admin', 'supervisor']);
  if ('error' in auth) return auth.error;
  const { session } = auth;

  try {
    const body = await req.json();
    const fullName = String(body.fullName ?? '').trim();
    const siteId = String(body.siteId ?? '').trim();
    // Supervisors can ONLY add operators inside their assigned sites
    const role = session.role === 'supervisor' ? 'operator' : body.role === 'supervisor' ? 'supervisor' : 'operator';

    if (session.role === 'supervisor' && !canAccessSite(session, siteId)) {
      return NextResponse.json(
        { error: 'You can only add operators to your assigned client site(s)' },
        { status: 403 }
      );
    }

    if (!fullName || !siteId) {
      return NextResponse.json(
        { error: 'Full Name and Assigned Site are required' },
        { status: 400 }
      );
    }

    const db = getDb();
    const site = db.prepare('SELECT id, code, name FROM sites WHERE id = ?').get(siteId) as
      | { id: string; code: string; name: string }
      | undefined;
    if (!site) {
      return NextResponse.json({ error: 'Selected site does not exist' }, { status: 400 });
    }

    // Auto-generate employee code if omitted (handy for quick supervisor onboarding)
    let empCode = String(body.empCode ?? '').trim().toUpperCase();
    if (!empCode) {
      const cntRow = db.prepare('SELECT COUNT(*) AS cnt FROM employees WHERE site_id = ?').get(siteId) as { cnt: number };
      empCode = `${site.code}-${String(Number(cntRow.cnt) + 1).padStart(3, '0')}`;
      // Guarantee uniqueness
      while (db.prepare('SELECT id FROM employees WHERE emp_code = ?').get(empCode)) {
        empCode = `${site.code}-${crypto.randomInt(200, 999)}`;
      }
    }

    const id = `emp-${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = new Date().toISOString();

    // All KYC IDs preserved strictly as plain text (leading zeros intact!)
    db.prepare(`
      INSERT INTO employees (
        id, emp_code, full_name, role, site_id, joining_date, status, last_working_day, exit_reason_code,
        uan, esi_no, aadhaar, pan, mobile, bank_account_no, ifsc, place,
        monthly_basic_da, monthly_hra, daily_rate, ot_rate, paid_days_cap,
        pf_applicable, esi_applicable, is_age_58_plus, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      empCode,
      fullName,
      role,
      siteId,
      String(body.joiningDate || nowIso.slice(0, 10)),
      body.status === 'Exited' ? 'Exited' : 'Active',
      body.lastWorkingDay ? String(body.lastWorkingDay) : null,
      body.exitReasonCode ? String(body.exitReasonCode) : null,
      String(body.uan ?? '').trim(),
      String(body.esiNo ?? '').trim(),
      String(body.aadhaar ?? '').trim(),
      String(body.pan ?? '').trim().toUpperCase(),
      String(body.mobile ?? '').trim(),
      String(body.bankAccountNo ?? '').trim(),
      String(body.ifsc ?? '').trim().toUpperCase(),
      String(body.place ?? '').trim(),
      Math.max(0, Number(body.monthlyBasicDa ?? 14500)),
      Math.max(0, Number(body.monthlyHra ?? 3000)),
      Math.max(0, Number(body.dailyRate ?? 673)),
      Math.max(0, Number(body.otRate ?? 112)),
      Math.max(1, Math.min(31, Number(body.paidDaysCap ?? 26))),
      body.pfApplicable === false ? 0 : 1,
      body.esiApplicable === false ? 0 : 1,
      body.isAge58Plus ? 1 : 0,
      nowIso
    );

    const created = db
      .prepare('SELECT e.*, s.name AS site_name, s.billing_cycle FROM employees e JOIN sites s ON s.id = e.site_id WHERE e.id = ?')
      .get(id) as Record<string, unknown>;

    const emp = mapEmployee(created);
    if (session.role === 'supervisor') {
      return NextResponse.json(
        {
          employee: {
            id: emp.id,
            empCode: emp.empCode,
            fullName: emp.fullName,
            role: emp.role,
            siteId: emp.siteId,
            siteName: emp.siteName,
            status: emp.status,
            mobile: emp.mobile,
            place: emp.place,
            joiningDate: emp.joiningDate,
          },
        },
        { status: 201 }
      );
    }

    return NextResponse.json({ employee: emp }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unable to create employee';
    if (msg.includes('UNIQUE')) {
      return NextResponse.json({ error: 'Employee Code already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
