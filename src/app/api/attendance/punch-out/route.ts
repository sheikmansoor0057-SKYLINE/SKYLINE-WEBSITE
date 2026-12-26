import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { dbGetAttendanceById, dbGetSiteById, dbPunchOutAttendance } from '@/lib/store';
import { saveSelfieDataUrl } from '@/lib/selfie-storage';
import { evaluateGeofence } from '@/lib/geofence';

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if ('error' in auth) return auth.error;
  const { session } = auth;

  try {
    const body = await req.json();
    const attendanceId = String(body.attendanceId ?? '').trim();
    if (!attendanceId) {
      return NextResponse.json({ error: 'Attendance record ID is required' }, { status: 400 });
    }

    const existing = await dbGetAttendanceById(attendanceId);
    if (!existing) {
      return NextResponse.json({ error: 'Active punch-in record not found' }, { status: 404 });
    }

    if (session.role === 'operator' && existing.employeeId !== session.employeeId) {
      return NextResponse.json({ error: 'You can only punch out your own shift' }, { status: 403 });
    }
    if (existing.punchedOutAt) {
      return NextResponse.json({ error: 'This shift is already punched out' }, { status: 409 });
    }

    const outSelfieFilename = await saveSelfieDataUrl(body.selfieDataUrl, `${existing.employeeId}-out`);
    if (!outSelfieFilename) {
      return NextResponse.json(
        { error: 'Live camera selfie is required to punch out' },
        { status: 400 }
      );
    }

    const site = await dbGetSiteById(existing.siteId);
    let latitude: number | null = null;
    let longitude: number | null = null;
    let distanceMeters: number | null = null;
    let geofenceStatus: 'inside' | 'outside' | 'override' = 'outside';

    if (body.latitude != null && body.longitude != null && site) {
      latitude = Number(body.latitude);
      longitude = Number(body.longitude);
      const res = evaluateGeofence(latitude, longitude, site.latitude, site.longitude, site.radiusMeters);
      distanceMeters = res.distanceMeters;
      geofenceStatus = res.status === 'inside' ? 'inside' : 'outside';
    }

    const updated = await dbPunchOutAttendance(attendanceId, {
      latitude,
      longitude,
      distanceMeters,
      geofenceStatus,
      outSelfieFilename,
    });

    return NextResponse.json({ record: updated });
  } catch (err) {
    console.error('Punch-out error:', err);
    return NextResponse.json({ error: 'Unable to complete punch out' }, { status: 500 });
  }
}
