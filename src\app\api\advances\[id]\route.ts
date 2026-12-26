import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getDb, mapAdvance } from '@/lib/db';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const { id } = await context.params;
  const body = await req.json();
  const status = String(body.status ?? '');
  if (!['Pending', 'Approved', 'Rejected'].includes(status)) {
    return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
  }

  const db = getDb();
  const res = db
    .prepare('UPDATE advances SET status = ?, approved_by = ? WHERE id = ?')
    .run(status, auth.session.name, id);
  if (Number(res.changes) === 0) {
    return NextResponse.json({ error: 'Advance record not found' }, { status: 404 });
  }

  const updated = db
    .prepare(`
      SELECT adv.*, e.full_name AS employee_name, e.emp_code, s.name AS site_name
      FROM advances adv
      JOIN employees e ON e.id = adv.employee_id
      JOIN sites s ON s.id = adv.site_id
      WHERE adv.id = ?
    `)
    .get(id) as Record<string, unknown>;

  return NextResponse.json({ advance: mapAdvance(updated) });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const { id } = await context.params;
  const db = getDb();
  const res = db.prepare('DELETE FROM advances WHERE id = ?').run(id);
  if (Number(res.changes) === 0) {
    return NextResponse.json({ error: 'Advance record not found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
