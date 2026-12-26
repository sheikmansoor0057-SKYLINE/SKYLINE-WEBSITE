import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getDb, mapBilling } from '@/lib/db';
import { getCurrentMonth, OPERATING_CALENDAR_PHASES } from '@/lib/cycles';

export async function GET(req: NextRequest) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const db = getDb();
  const month = /^\d{4}-\d{2}$/.test(req.nextUrl.searchParams.get('month') || '')
    ? req.nextUrl.searchParams.get('month')!
    : getCurrentMonth();

  const sites = db.prepare('SELECT id, name, code, billing_cycle FROM sites').all() as Array<{
    id: string;
    name: string;
    code: string;
    billing_cycle: string;
  }>;

  // Ensure a row exists for every site for the requested month
  const nowIso = new Date().toISOString();
  const insertMissing = db.prepare(`
    INSERT OR IGNORE INTO billing_status (
      id, site_id, month, attendance_locked, invoice_submitted, payment_received,
      payroll_released, pf_filed, esi_filed, invoice_number, invoice_amount, notes, updated_at
    ) VALUES (?, ?, ?, 'Pending', 'Pending', 'Pending', 'Pending', 'Pending', 'Pending', '', 0, '', ?)
  `);
  for (const s of sites) {
    insertMissing.run(`bill-${s.id}-${month}`, s.id, month, nowIso);
  }

  const rows = db
    .prepare(`
      SELECT b.*, s.name AS site_name, s.billing_cycle
      FROM billing_status b
      JOIN sites s ON s.id = b.site_id
      WHERE b.month = ?
      ORDER BY
        CASE s.id
          WHEN 'ksh' THEN 1
          WHEN 'anatatech' THEN 2
          WHEN 'hyundai-mobis' THEN 3
          WHEN 'jmti' THEN 4
          WHEN 'sungwoo' THEN 5
          WHEN 'tafe' THEN 6
          WHEN 'das' THEN 7
          ELSE 99
        END
    `)
    .all(month) as Array<Record<string, unknown>>;

  return NextResponse.json({
    month,
    items: rows.map(mapBilling),
    calendarPhases: OPERATING_CALENDAR_PHASES,
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const body = await req.json();
  const siteId = String(body.siteId ?? '').trim();
  const month = String(body.month ?? '').trim();
  if (!siteId || !/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: 'Valid siteId and YYYY-MM month are required' }, { status: 400 });
  }

  const valid = ['Pending', 'In Progress', 'Done'];
  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM billing_status WHERE site_id = ? AND month = ?')
    .get(siteId, month) as Record<string, unknown> | undefined;

  if (!existing) {
    return NextResponse.json({ error: 'Billing row not found' }, { status: 404 });
  }

  const pickStatus = (val: unknown, fallback: unknown) =>
    valid.includes(String(val)) ? String(val) : String(fallback);

  const nowIso = new Date().toISOString();
  db.prepare(`
    UPDATE billing_status SET
      attendance_locked = ?,
      invoice_submitted = ?,
      payment_received = ?,
      payroll_released = ?,
      pf_filed = ?,
      esi_filed = ?,
      invoice_number = ?,
      invoice_amount = ?,
      notes = ?,
      updated_at = ?
    WHERE site_id = ? AND month = ?
  `).run(
    pickStatus(body.attendanceLocked, existing.attendance_locked),
    pickStatus(body.invoiceSubmitted, existing.invoice_submitted),
    pickStatus(body.paymentReceived, existing.payment_received),
    pickStatus(body.payrollReleased, existing.payroll_released),
    pickStatus(body.pfFiled, existing.pf_filed),
    pickStatus(body.esiFiled, existing.esi_filed),
    body.invoiceNumber !== undefined ? String(body.invoiceNumber).trim() : String(existing.invoice_number),
    body.invoiceAmount !== undefined ? Math.max(0, Number(body.invoiceAmount)) : Number(existing.invoice_amount),
    body.notes !== undefined ? String(body.notes).trim() : String(existing.notes),
    nowIso,
    siteId,
    month
  );

  const updated = db
    .prepare(`
      SELECT b.*, s.name AS site_name, s.billing_cycle
      FROM billing_status b
      JOIN sites s ON s.id = b.site_id
      WHERE b.site_id = ? AND b.month = ?
    `)
    .get(siteId, month) as Record<string, unknown>;

  return NextResponse.json({ item: mapBilling(updated) });
}
