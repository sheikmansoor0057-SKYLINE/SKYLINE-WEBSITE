import { NextRequest, NextResponse } from 'next/server';
import { requireRole, canAccessSite } from '@/lib/auth';
import { getDb, mapEmployee } from '@/lib/db';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const { id } = await context.params;
  const db = getDb();
  const row = db
    .prepare('SELECT e.*, s.name AS site_name, s.billing_cycle FROM employees e JOIN sites s ON s.id = e.site_id WHERE e.id = ?')
    .get(id) as Record<string, unknown> | undefined;

  if (!row) return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
  return NextResponse.json({ employee: mapEmployee(row) });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['admin', 'supervisor']);
  if ('error' in auth) return auth.error;
  const { session } = auth;

  const { id } = await context.params;
  const body = await req.json();
  const db = getDb();

  const existing = db.prepare('SELECT * FROM employees WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
  }

  // Supervisors can ONLY remove/restore or update basic contact info for operators in their assigned site(s)
  if (session.role === 'supervisor') {
    if (existing.role !== 'operator') {
      return NextResponse.json({ error: 'Supervisors can only manage operators' }, { status: 403 });
    }
    if (!canAccessSite(session, String(existing.site_id))) {
      return NextResponse.json({ error: 'Access denied for this site' }, { status: 403 });
    }
    const status = body.status === 'Exited' ? 'Exited' : body.status === 'Active' ? 'Active' : String(existing.status);
    const today = new Date().toISOString().slice(0, 10);
    const lastWorkingDay =
      status === 'Exited'
        ? String(body.lastWorkingDay || existing.last_working_day || today)
        : null;
    const exitReasonCode =
      status === 'Exited'
        ? String(body.exitReasonCode || existing.exit_reason_code || '2')
        : null;

    db.prepare(`
      UPDATE employees SET status = ?, last_working_day = ?, exit_reason_code = ?
      WHERE id = ?
    `).run(status, lastWorkingDay, exitReasonCode, id);

    const updated = db
      .prepare('SELECT e.*, s.name AS site_name, s.billing_cycle FROM employees e JOIN sites s ON s.id = e.site_id WHERE e.id = ?')
      .get(id) as Record<string, unknown>;
    const emp = mapEmployee(updated);
    return NextResponse.json({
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
    });
  }

  const pickStr = (val: unknown, fallback: unknown) =>
    val !== undefined ? String(val ?? '').trim() : String(fallback ?? '');

  const status = body.status === 'Exited' ? 'Exited' : body.status === 'Active' ? 'Active' : String(existing.status);
  const lastWorkingDay =
    status === 'Exited'
      ? pickStr(body.lastWorkingDay, existing.last_working_day) || null
      : null;
  const exitReasonCode =
    status === 'Exited'
      ? pickStr(body.exitReasonCode, existing.exit_reason_code) || null
      : null;

  db.prepare(`
    UPDATE employees SET
      full_name = ?, role = ?, site_id = ?, joining_date = ?, status = ?,
      last_working_day = ?, exit_reason_code = ?,
      uan = ?, esi_no = ?, aadhaar = ?, pan = ?, mobile = ?,
      bank_account_no = ?, ifsc = ?, place = ?,
      monthly_basic_da = ?, monthly_hra = ?, daily_rate = ?, ot_rate = ?, paid_days_cap = ?,
      pf_applicable = ?, esi_applicable = ?, is_age_58_plus = ?
    WHERE id = ?
  `).run(
    pickStr(body.fullName, existing.full_name),
    body.role === 'supervisor' || body.role === 'operator' ? body.role : String(existing.role),
    pickStr(body.siteId, existing.site_id),
    pickStr(body.joiningDate, existing.joining_date),
    status,
    lastWorkingDay,
    exitReasonCode,
    pickStr(body.uan, existing.uan),
    pickStr(body.esiNo, existing.esi_no),
    pickStr(body.aadhaar, existing.aadhaar),
    pickStr(body.pan, existing.pan).toUpperCase(),
    pickStr(body.mobile, existing.mobile),
    pickStr(body.bankAccountNo, existing.bank_account_no),
    pickStr(body.ifsc, existing.ifsc).toUpperCase(),
    pickStr(body.place, existing.place),
    body.monthlyBasicDa != null ? Number(body.monthlyBasicDa) : Number(existing.monthly_basic_da),
    body.monthlyHra != null ? Number(body.monthlyHra) : Number(existing.monthly_hra),
    body.dailyRate != null ? Number(body.dailyRate) : Number(existing.daily_rate),
    body.otRate != null ? Number(body.otRate) : Number(existing.ot_rate),
    body.paidDaysCap != null ? Number(body.paidDaysCap) : Number(existing.paid_days_cap),
    body.pfApplicable !== undefined ? (body.pfApplicable ? 1 : 0) : Number(existing.pf_applicable),
    body.esiApplicable !== undefined ? (body.esiApplicable ? 1 : 0) : Number(existing.esi_applicable),
    body.isAge58Plus !== undefined ? (body.isAge58Plus ? 1 : 0) : Number(existing.is_age_58_plus),
    id
  );

  const updated = db
    .prepare('SELECT e.*, s.name AS site_name, s.billing_cycle FROM employees e JOIN sites s ON s.id = e.site_id WHERE e.id = ?')
    .get(id) as Record<string, unknown>;

  return NextResponse.json({ employee: mapEmployee(updated) });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const { id } = await context.params;
  const db = getDb();
  const attCnt = (db.prepare('SELECT COUNT(*) AS cnt FROM attendance WHERE employee_id = ?').get(id) as { cnt: number }).cnt;
  const advCnt = (db.prepare('SELECT COUNT(*) AS cnt FROM advances WHERE employee_id = ?').get(id) as { cnt: number }).cnt;

  if (attCnt > 0 || advCnt > 0) {
    return NextResponse.json(
      { error: 'Cannot permanently delete an employee with attendance/advance history. Mark them as Exited instead to preserve PF/ESI compliance records.' },
      { status: 400 }
    );
  }

  db.prepare('UPDATE users SET employee_id = NULL WHERE employee_id = ?').run(id);
  const res = db.prepare('DELETE FROM employees WHERE id = ?').run(id);
  if (Number(res.changes) === 0) {
    return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
