import { NextRequest, NextResponse } from 'next/server';
import { requireRole, canAccessSite } from '@/lib/auth';
import { getDb } from '@/lib/db';

export async function POST(req: NextRequest) {
  const auth = await requireRole(['admin', 'supervisor']);
  if ('error' in auth) return auth.error;
  const { session } = auth;

  const body = await req.json();
  const siteId = body.siteId ? String(body.siteId) : '';
  const shiftCode = body.shiftCode ? String(body.shiftCode).toUpperCase() : '';
  const onlyInsideGeofence = body.onlyInsideGeofence !== false;

  if (siteId && !canAccessSite(session, siteId)) {
    return NextResponse.json({ error: 'Access denied for this site' }, { status: 403 });
  }

  const clauses: string[] = ["status = 'pending'"];
  const params: string[] = [];

  if (siteId) {
    clauses.push('site_id = ?');
    params.push(siteId);
  } else if (session.role === 'supervisor') {
    if (session.siteIds.length === 0) return NextResponse.json({ approvedCount: 0 });
    clauses.push(`site_id IN (${session.siteIds.map(() => '?').join(',')})`);
    params.push(...session.siteIds);
  }

  if (shiftCode && ['A', 'B', 'C', 'OT'].includes(shiftCode)) {
    clauses.push('shift_code = ?');
    params.push(shiftCode);
  }

  if (onlyInsideGeofence) {
    clauses.push("geofence_status = 'inside'");
  }

  const db = getDb();
  const nowIso = new Date().toISOString();
  const result = db
    .prepare(`
      UPDATE attendance
      SET status = 'approved', approved_by = ?, approved_at = ?, rejection_reason = NULL
      WHERE ${clauses.join(' AND ')}
    `)
    .run(session.userId, nowIso, ...params);

  return NextResponse.json({ approvedCount: Number(result.changes) });
}
