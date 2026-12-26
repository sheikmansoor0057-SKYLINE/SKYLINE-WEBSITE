import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { requireRole, canAccessSite } from '@/lib/auth';
import { getDb, mapShiftNote } from '@/lib/db';
import { getTodayDate } from '@/lib/cycles';

export async function GET(req: NextRequest) {
  const auth = await requireRole(['admin', 'supervisor']);
  if ('error' in auth) return auth.error;
  const { session } = auth;
  const db = getDb();

  const siteId = req.nextUrl.searchParams.get('siteId') || '';
  if (siteId && !canAccessSite(session, siteId)) {
    return NextResponse.json({ error: 'Access denied for this site' }, { status: 403 });
  }

  const clauses: string[] = [];
  const params: string[] = [];
  if (siteId) {
    clauses.push('n.site_id = ?');
    params.push(siteId);
  } else if (session.role === 'supervisor') {
    if (session.siteIds.length === 0) return NextResponse.json({ notes: [] });
    clauses.push(`n.site_id IN (${session.siteIds.map(() => '?').join(',')})`);
    params.push(...session.siteIds);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`
      SELECT n.*, s.name AS site_name, u.name AS created_by_name
      FROM shift_notes n
      JOIN sites s ON s.id = n.site_id
      LEFT JOIN users u ON u.id = n.created_by
      ${whereSql}
      ORDER BY n.note_date DESC, n.created_at DESC
      LIMIT 100
    `)
    .all(...params) as Array<Record<string, unknown>>;

  return NextResponse.json({ notes: rows.map(mapShiftNote) });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(['admin', 'supervisor']);
  if ('error' in auth) return auth.error;
  const { session } = auth;

  const body = await req.json();
  const siteId = String(body.siteId ?? '').trim();
  const shiftCode = String(body.shiftCode ?? 'A').toUpperCase();

  if (!siteId || !canAccessSite(session, siteId)) {
    return NextResponse.json({ error: 'Valid assigned site is required' }, { status: 403 });
  }

  const db = getDb();
  const site = db.prepare('SELECT forklift_count FROM sites WHERE id = ?').get(siteId) as
    | { forklift_count: number }
    | undefined;
  if (!site) return NextResponse.json({ error: 'Site not found' }, { status: 404 });

  const id = `note-${crypto.randomUUID().slice(0, 8)}`;
  const nowIso = new Date().toISOString();
  const noteDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.noteDate ?? ''))
    ? String(body.noteDate)
    : getTodayDate();

  db.prepare(`
    INSERT INTO shift_notes (
      id, site_id, note_date, shift_code, forklifts_running, forklifts_total,
      breakdowns, relievers, general_notes, created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    siteId,
    noteDate,
    ['A', 'B', 'C', 'OT'].includes(shiftCode) ? shiftCode : 'A',
    Math.max(0, Number(body.forkliftsRunning ?? 0)),
    Math.max(0, Number(body.forkliftsTotal ?? site.forklift_count)),
    String(body.breakdowns ?? '').trim(),
    String(body.relievers ?? '').trim(),
    String(body.generalNotes ?? '').trim(),
    session.userId,
    nowIso
  );

  const created = db
    .prepare(`
      SELECT n.*, s.name AS site_name, u.name AS created_by_name
      FROM shift_notes n
      JOIN sites s ON s.id = n.site_id
      LEFT JOIN users u ON u.id = n.created_by
      WHERE n.id = ?
    `)
    .get(id) as Record<string, unknown>;

  return NextResponse.json({ note: mapShiftNote(created) }, { status: 201 });
}
