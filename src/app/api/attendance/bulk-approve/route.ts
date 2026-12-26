import { NextRequest, NextResponse } from 'next/server';
import { requireRole, canAccessSite } from '@/lib/auth';
import { dbBulkApproveAttendance } from '@/lib/store';

export async function POST(req: NextRequest) {
  const auth = await requireRole(['admin', 'supervisor']);
  if ('error' in auth) return auth.error;
  const { session } = auth;

  const body = await req.json();
  const siteId = body.siteId ? String(body.siteId) : undefined;
  const shiftCode = body.shiftCode ? String(body.shiftCode).toUpperCase() : undefined;
  const onlyInsideGeofence = body.onlyInsideGeofence !== false;

  if (siteId && !canAccessSite(session, siteId)) {
    return NextResponse.json({ error: 'Access denied for this site' }, { status: 403 });
  }

  const approvedCount = await dbBulkApproveAttendance({
    actorUserId: session.userId,
    siteId,
    siteIds: session.role === 'supervisor' && !siteId ? session.siteIds : undefined,
    shiftCode: shiftCode && ['A', 'B', 'C', 'OT'].includes(shiftCode) ? shiftCode : undefined,
    onlyInsideGeofence,
  });

  return NextResponse.json({ approvedCount });
}
