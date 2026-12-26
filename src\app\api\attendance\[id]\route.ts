import { NextRequest, NextResponse } from 'next/server';
import { requireRole, canAccessSite } from '@/lib/auth';
import { getDb, mapAttendance } from '@/lib/db';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['admin', 'supervisor']);
  if ('error' in auth) return auth.error;
  const { session } = auth;

  const { id } = await context.params;
  const body = await req.json();
  const action = String(body.action ?? '').toLowerCase();

  if (action !== 'approve' && action !== 'reject') {
    return NextResponse.json({ error: 'Invalid action (use approve or reject)' }, { status: 400 });
  }

  const db = getDb();
  const existing = db.prepare('SELECT id, site_id FROM attendance WHERE id = ?').get(id) as
    | { id: string; site_id: string }
    | undefined;

  if (!existing) {
    return NextResponse.json({ error: 'Attendance record not found' }, { status: 404 });
  }
  if (!canAccessSite(session, existing.site_id)) {
    return NextResponse.json({ error: 'Access denied for this site' }, { status: 403 });
  }

  const nowIso = new Date().toISOString();
  if (action === 'approve') {
    db.prepare(`
      UPDATE attendance
      SET status = 'approved', approved_by = ?, approved_at = ?, rejection_reason = NULL
      WHERE id = ?
    `).run(session.userId, nowIso, id);
  } else {
    const reason = String(body.reason ?? '').trim();
    if (!reason) {
      return NextResponse.json({ error: 'Rejection reason is required' }, { status: 400 });
    }
    db.prepare(`
      UPDATE attendance
      SET status = 'rejected', approved_by = ?, approved_at = ?, rejection_reason = ?
      WHERE id = ?
    `).run(session.userId, nowIso, reason, id);
  }

  const updated = db
    .prepare(`
      SELECT a.*, e.full_name AS employee_name, e.emp_code, s.name AS site_name, u.name AS approved_by_name
      FROM attendance a
      JOIN employees e ON e.id = a.employee_id
      JOIN sites s ON s.id = a.site_id
      LEFT JOIN users u ON u.id = a.approved_by
      WHERE a.id = ?
    `)
    .get(id) as Record<string, unknown>;

  return NextResponse.json({ record: mapAttendance(updated) });
}
