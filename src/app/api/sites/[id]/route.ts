import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getDb, mapSite } from '@/lib/db';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const { id } = await context.params;
  const body = await req.json();
  const db = getDb();

  const existing = db.prepare('SELECT * FROM sites WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    return NextResponse.json({ error: 'Site not found' }, { status: 404 });
  }

  const latitude = body.latitude != null ? Number(body.latitude) : Number(existing.latitude);
  const longitude = body.longitude != null ? Number(body.longitude) : Number(existing.longitude);
  const radiusMeters = body.radiusMeters != null ? Math.max(50, Math.min(5000, Number(body.radiusMeters))) : Number(existing.radius_meters);
  const forkliftCount = body.forkliftCount != null ? Math.max(0, Number(body.forkliftCount)) : Number(existing.forklift_count);
  const address = body.address != null ? String(body.address).trim() : String(existing.address);
  const clientContact = body.clientContact != null ? String(body.clientContact).trim() : String(existing.client_contact);

  db.prepare(`
    UPDATE sites
    SET latitude = ?, longitude = ?, radius_meters = ?, forklift_count = ?, address = ?, client_contact = ?
    WHERE id = ?
  `).run(latitude, longitude, radiusMeters, forkliftCount, address, clientContact, id);

  const updated = db.prepare('SELECT * FROM sites WHERE id = ?').get(id) as Record<string, unknown>;
  return NextResponse.json({ site: mapSite(updated) });
}
