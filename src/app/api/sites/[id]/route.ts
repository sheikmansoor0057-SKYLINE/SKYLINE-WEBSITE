import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { dbUpdateSite } from '@/lib/store';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const { id } = await context.params;
  const body = await req.json();

  const updated = await dbUpdateSite(id, {
    latitude: body.latitude,
    longitude: body.longitude,
    radiusMeters: body.radiusMeters,
    forkliftCount: body.forkliftCount,
    address: body.address,
    clientContact: body.clientContact,
    shiftTimings: body.shiftTimings,
  });

  if (!updated) {
    return NextResponse.json({ error: 'Site not found' }, { status: 404 });
  }
  return NextResponse.json({ site: updated });
}
