import { NextRequest, NextResponse } from 'next/server';
import { requireRole, canAccessSite } from '@/lib/auth';
import { dbGetAttendanceById, dbUpdateAttendanceStatus } from '@/lib/store';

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

  const existing = await dbGetAttendanceById(id);
  if (!existing) return NextResponse.json({ error: 'Attendance record not found' }, { status: 404 });
  if (!canAccessSite(session, existing.siteId)) {
    return NextResponse.json({ error: 'Access denied for this site' }, { status: 403 });
  }

  let reason: string | undefined;
  if (action === 'reject') {
    reason = String(body.reason ?? '').trim();
    if (!reason) {
      return NextResponse.json({ error: 'Rejection reason is required' }, { status: 400 });
    }
  }

  const updated = await dbUpdateAttendanceStatus(id, action, session.userId, reason);
  return NextResponse.json({ record: updated });
}
