import { NextRequest, NextResponse } from 'next/server';
import { requireRole, canAccessSite } from '@/lib/auth';
import { dbCreateShiftNote, dbGetShiftNotes, dbGetSiteById } from '@/lib/store';
import { getTodayDate } from '@/lib/cycles';
import type { ShiftCode } from '@/lib/types';

export async function GET(req: NextRequest) {
  const auth = await requireRole(['admin', 'supervisor']);
  if ('error' in auth) return auth.error;
  const { session } = auth;

  const siteId = req.nextUrl.searchParams.get('siteId') || undefined;
  if (siteId && !canAccessSite(session, siteId)) {
    return NextResponse.json({ error: 'Access denied for this site' }, { status: 403 });
  }

  const notes = await dbGetShiftNotes({
    siteId,
    siteIds: session.role === 'supervisor' && !siteId ? session.siteIds : undefined,
  });
  return NextResponse.json({ notes });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(['admin', 'supervisor']);
  if ('error' in auth) return auth.error;
  const { session } = auth;

  const body = await req.json();
  const siteId = String(body.siteId ?? '').trim();
  const shiftCodeRaw = String(body.shiftCode ?? 'A').toUpperCase();
  const shiftCode: ShiftCode = ['A', 'B', 'C', 'OT'].includes(shiftCodeRaw)
    ? (shiftCodeRaw as ShiftCode)
    : 'A';

  if (!siteId || !canAccessSite(session, siteId)) {
    return NextResponse.json({ error: 'Valid assigned site is required' }, { status: 403 });
  }

  const site = await dbGetSiteById(siteId);
  if (!site) return NextResponse.json({ error: 'Site not found' }, { status: 404 });

  const noteDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.noteDate ?? ''))
    ? String(body.noteDate)
    : getTodayDate();

  const note = await dbCreateShiftNote({
    siteId,
    noteDate,
    shiftCode,
    forkliftsRunning: Math.max(0, Number(body.forkliftsRunning ?? 0)),
    forkliftsTotal: Math.max(0, Number(body.forkliftsTotal ?? site.forkliftCount)),
    breakdowns: String(body.breakdowns ?? '').trim(),
    relievers: String(body.relievers ?? '').trim(),
    generalNotes: String(body.generalNotes ?? '').trim(),
    createdBy: session.userId,
  });

  return NextResponse.json({ note }, { status: 201 });
}
