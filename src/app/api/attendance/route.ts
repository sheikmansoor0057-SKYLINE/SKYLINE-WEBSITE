import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { requireAuth, canAccessSite } from '@/lib/auth';
import { getDb, mapAttendance, SELFIE_DIR } from '@/lib/db';
import { evaluateGeofence } from '@/lib/geofence';
import { getTodayDate } from '@/lib/cycles';
import type { ShiftCode } from '@/lib/types';

function saveSelfieDataUrl(dataUrl: string | null | undefined, empId: string): string | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  const ext = match[1] === 'jpg' ? 'jpeg' : match[1];
  const buf = Buffer.from(match[2], 'base64');
  // Limit selfie size to 4MB
  if (buf.length > 4 * 1024 * 1024) return null;
  if (!fs.existsSync(SELFIE_DIR)) fs.mkdirSync(SELFIE_DIR, { recursive: true });
  const filename = `${empId}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(SELFIE_DIR, filename), buf);
  return filename;
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if ('error' in auth) return auth.error;
  const { session } = auth;
  const db = getDb();

  const url = req.nextUrl;
  const statusFilter = url.searchParams.get('status') || '';
  const siteIdFilter = url.searchParams.get('siteId') || '';
  const dateFilter = url.searchParams.get('date') || '';
  const shiftFilter = url.searchParams.get('shift') || '';
  const overrideOnly = url.searchParams.get('overrideOnly') === 'true';
  const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit') || 200)));

  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (session.role === 'operator') {
    if (!session.employeeId) return NextResponse.json({ records: [] });
    clauses.push('a.employee_id = ?');
    params.push(session.employeeId);
  } else if (session.role === 'supervisor') {
    if (session.siteIds.length === 0) return NextResponse.json({ records: [] });
    if (siteIdFilter && !canAccessSite(session, siteIdFilter)) {
      return NextResponse.json({ error: 'Access denied for this site' }, { status: 403 });
    }
    const placeholders = session.siteIds.map(() => '?').join(',');
    clauses.push(`a.site_id IN (${placeholders})`);
    params.push(...session.siteIds);
  }

  if (siteIdFilter) {
    clauses.push('a.site_id = ?');
    params.push(siteIdFilter);
  }
  if (statusFilter) {
    clauses.push('a.status = ?');
    params.push(statusFilter);
  }
  if (dateFilter) {
    clauses.push('a.shift_date = ?');
    params.push(dateFilter);
  }
  if (shiftFilter) {
    clauses.push('a.shift_code = ?');
    params.push(shiftFilter);
  }
  if (overrideOnly) {
    clauses.push('a.is_supervisor_override = 1');
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`
      SELECT
        a.*,
        e.full_name AS employee_name,
        e.emp_code,
        s.name AS site_name,
        u.name AS approved_by_name
      FROM attendance a
      JOIN employees e ON e.id = a.employee_id
      JOIN sites s ON s.id = a.site_id
      LEFT JOIN users u ON u.id = a.approved_by
      ${whereSql}
      ORDER BY a.shift_date DESC, a.punched_at DESC
      LIMIT ?
    `)
    .all(...params, limit) as Array<Record<string, unknown>>;

  return NextResponse.json({ records: rows.map(mapAttendance) });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if ('error' in auth) return auth.error;
  const { session } = auth;
  const db = getDb();

  try {
    const body = await req.json();
    const shiftCode = String(body.shiftCode ?? '').toUpperCase() as ShiftCode;
    if (!['A', 'B', 'C', 'OT'].includes(shiftCode)) {
      return NextResponse.json({ error: 'Invalid shift selected (use A, B, C, or OT)' }, { status: 400 });
    }

    const shiftDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.shiftDate ?? ''))
      ? String(body.shiftDate)
      : getTodayDate();
    const otHours = shiftCode === 'OT' ? Math.max(1, Math.min(12, Number(body.otHours ?? 8))) : 0;
    const isOverride = Boolean(body.isSupervisorOverride);

    let employeeId: string;
    let siteId: string;
    let geofenceStatus: 'inside' | 'outside' | 'override' = 'inside';
    let distanceMeters: number | null = null;
    let latitude: number | null = null;
    let longitude: number | null = null;
    let selfieFilename: string | null = null;
    let overrideReason: string | null = null;
    let initialStatus: 'pending' | 'approved' = 'pending';
    let approvedBy: string | null = null;
    let approvedAt: string | null = null;

    if (isOverride) {
      if (session.role === 'operator') {
        return NextResponse.json(
          { error: 'Operators cannot create Supervisor Override entries' },
          { status: 403 }
        );
      }
      employeeId = String(body.employeeId ?? '').trim();
      overrideReason = String(body.overrideReason ?? '').trim();
      if (!employeeId || !overrideReason) {
        return NextResponse.json(
          { error: 'Employee and override reason tag are required' },
          { status: 400 }
        );
      }
      const emp = db.prepare('SELECT id, site_id FROM employees WHERE id = ?').get(employeeId) as
        | { id: string; site_id: string }
        | undefined;
      if (!emp) {
        return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
      }
      siteId = body.siteId ? String(body.siteId) : emp.site_id;
      if (!canAccessSite(session, siteId)) {
        return NextResponse.json({ error: 'Access denied for this site' }, { status: 403 });
      }
      geofenceStatus = 'override';
      // Overrides by supervisor still go to approved/payable (flagged for Admin audit!) or pending per caller
      if (body.autoApprove !== false) {
        initialStatus = 'approved';
        approvedBy = session.userId;
        approvedAt = new Date().toISOString();
      }
    } else {
      // Operator live geofenced selfie punch
      if (!session.employeeId) {
        return NextResponse.json({ error: 'No operator profile linked to this login' }, { status: 400 });
      }
      employeeId = session.employeeId;
      const emp = db.prepare('SELECT id, site_id FROM employees WHERE id = ?').get(employeeId) as
        | { id: string; site_id: string }
        | undefined;
      if (!emp) return NextResponse.json({ error: 'Employee record not found' }, { status: 404 });
      siteId = emp.site_id;

      const site = db
        .prepare('SELECT latitude, longitude, radius_meters FROM sites WHERE id = ?')
        .get(siteId) as { latitude: number; longitude: number; radius_meters: number } | undefined;

      if (body.latitude != null && body.longitude != null && site) {
        latitude = Number(body.latitude);
        longitude = Number(body.longitude);
        const evalResult = evaluateGeofence(
          latitude,
          longitude,
          site.latitude,
          site.longitude,
          site.radius_meters
        );
        distanceMeters = evalResult.distanceMeters;
        geofenceStatus = evalResult.status === 'inside' ? 'inside' : 'outside';
      } else {
        geofenceStatus = 'outside';
      }

      selfieFilename = saveSelfieDataUrl(body.selfieDataUrl, employeeId);
      if (!selfieFilename && !body.offlineQueued) {
        return NextResponse.json(
          { error: 'Live camera selfie is required to submit attendance' },
          { status: 400 }
        );
      }
      initialStatus = 'pending';
    }

    const id = `att-${crypto.randomUUID().slice(0, 10)}`;
    const nowIso = new Date().toISOString();

    db.prepare(`
      INSERT INTO attendance (
        id, employee_id, site_id, shift_date, shift_code, ot_hours, punched_at,
        latitude, longitude, distance_meters, geofence_status, selfie_filename,
        status, approved_by, approved_at, rejection_reason,
        is_supervisor_override, override_reason, created_by, offline_queued
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      employeeId,
      siteId,
      shiftDate,
      shiftCode,
      otHours,
      nowIso,
      latitude,
      longitude,
      distanceMeters,
      geofenceStatus,
      selfieFilename,
      initialStatus,
      approvedBy,
      approvedAt,
      null,
      isOverride ? 1 : 0,
      overrideReason,
      session.userId,
      body.offlineQueued ? 1 : 0
    );

    const created = db
      .prepare(`
        SELECT a.*, e.full_name AS employee_name, e.emp_code, s.name AS site_name
        FROM attendance a
        JOIN employees e ON e.id = a.employee_id
        JOIN sites s ON s.id = a.site_id
        WHERE a.id = ?
      `)
      .get(id) as Record<string, unknown>;

    return NextResponse.json({ record: mapAttendance(created) }, { status: 201 });
  } catch (err) {
    console.error('Attendance POST error:', err);
    return NextResponse.json({ error: 'Unable to record attendance' }, { status: 500 });
  }
}
