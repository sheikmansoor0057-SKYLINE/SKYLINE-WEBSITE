import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, canAccessSite } from '@/lib/auth';
import { dbCreateAttendance, dbGetAttendance, dbGetEmployeeById, dbGetSiteById, dbIsOtAllowedForSiteDate } from '@/lib/store';
import { saveSelfieDataUrl } from '@/lib/selfie-storage';
import { evaluateGeofence } from '@/lib/geofence';
import { getTodayDate } from '@/lib/cycles';
import type { ShiftCode } from '@/lib/types';

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if ('error' in auth) return auth.error;
  const { session } = auth;

  const url = req.nextUrl;
  const statusFilter = url.searchParams.get('status') || undefined;
  const siteIdFilter = url.searchParams.get('siteId') || undefined;
  const dateFilter = url.searchParams.get('date') || undefined;
  const shiftFilter = url.searchParams.get('shift') || undefined;
  const overrideOnly = url.searchParams.get('overrideOnly') === 'true';
  const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit') || 200)));

  if (session.role === 'operator') {
    if (!session.employeeId) return NextResponse.json({ records: [] });
    const records = await dbGetAttendance({
      employeeId: session.employeeId,
      status: statusFilter,
      date: dateFilter,
      shift: shiftFilter,
      overrideOnly,
      limit,
    });
    return NextResponse.json({ records });
  }

  if (session.role === 'supervisor' && siteIdFilter && !canAccessSite(session, siteIdFilter)) {
    return NextResponse.json({ error: 'Access denied for this site' }, { status: 403 });
  }

  const records = await dbGetAttendance({
    siteId: siteIdFilter,
    siteIds: session.role === 'supervisor' ? session.siteIds : undefined,
    status: statusFilter,
    date: dateFilter,
    shift: shiftFilter,
    overrideOnly,
    limit,
  });

  return NextResponse.json({ records });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if ('error' in auth) return auth.error;
  const { session } = auth;

  try {
    const body = await req.json();
    const shiftCode = String(body.shiftCode ?? '').toUpperCase() as ShiftCode;
    if (!['A', 'B', 'C', 'OT'].includes(shiftCode)) {
      return NextResponse.json({ error: 'Invalid shift selected (use A, B, C, or OT)' }, { status: 400 });
    }

    const shiftDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.shiftDate ?? ''))
      ? String(body.shiftDate)
      : getTodayDate();
    let otHours = shiftCode === 'OT' ? Math.max(1, Math.min(16, Number(body.otHours ?? 8))) : 0;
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
        return NextResponse.json({ error: 'Operators cannot create Supervisor Override entries' }, { status: 403 });
      }
      employeeId = String(body.employeeId ?? '').trim();
      overrideReason = String(body.overrideReason ?? '').trim();
      if (!employeeId || !overrideReason) {
        return NextResponse.json({ error: 'Employee and override reason tag are required' }, { status: 400 });
      }
      const emp = await dbGetEmployeeById(employeeId);
      if (!emp) return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
      siteId = body.siteId ? String(body.siteId) : emp.siteId;
      if (!canAccessSite(session, siteId)) {
        return NextResponse.json({ error: 'Access denied for this site' }, { status: 403 });
      }
      geofenceStatus = 'override';
      if (body.autoApprove !== false) {
        initialStatus = 'approved';
        approvedBy = session.userId;
        approvedAt = new Date().toISOString();
      }
    } else {
      if (!session.employeeId) {
        return NextResponse.json({ error: 'No operator profile linked to this login' }, { status: 400 });
      }
      employeeId = session.employeeId;
      const emp = await dbGetEmployeeById(employeeId);
      if (!emp) return NextResponse.json({ error: 'Employee record not found' }, { status: 404 });
      siteId = emp.siteId;

      const site = await dbGetSiteById(siteId);

      // Gate OT punches strictly to dates enabled by Admin
      if (shiftCode === 'OT') {
        const otWindow = await dbIsOtAllowedForSiteDate(siteId, shiftDate);
        if (!otWindow) {
          return NextResponse.json(
            { error: 'OT is not enabled by Admin for your site on this date' },
            { status: 403 }
          );
        }
        otHours = Math.min(otHours, otWindow.maxOtHours);
      }
      if (body.latitude != null && body.longitude != null && site) {
        latitude = Number(body.latitude);
        longitude = Number(body.longitude);
        const evalResult = evaluateGeofence(latitude, longitude, site.latitude, site.longitude, site.radiusMeters);
        distanceMeters = evalResult.distanceMeters;
        geofenceStatus = evalResult.status === 'inside' ? 'inside' : 'outside';
      } else {
        geofenceStatus = 'outside';
      }

      selfieFilename = await saveSelfieDataUrl(body.selfieDataUrl, employeeId);
      if (!selfieFilename && !body.offlineQueued) {
        return NextResponse.json({ error: 'Live camera selfie is required to submit attendance' }, { status: 400 });
      }
      initialStatus = 'pending';
    }

    const record = await dbCreateAttendance({
      employeeId,
      siteId,
      shiftDate,
      shiftCode,
      otHours,
      latitude,
      longitude,
      distanceMeters,
      geofenceStatus,
      selfieFilename,
      status: initialStatus,
      approvedBy,
      approvedAt,
      isSupervisorOverride: isOverride,
      overrideReason,
      createdBy: session.userId,
      offlineQueued: Boolean(body.offlineQueued),
    });

    return NextResponse.json({ record }, { status: 201 });
  } catch (err) {
    console.error('Attendance POST error:', err);
    return NextResponse.json({ error: 'Unable to record attendance' }, { status: 500 });
  }
}
