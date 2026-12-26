import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import { requireAuth, canAccessSite } from '@/lib/auth';
import { getDb, SELFIE_DIR } from '@/lib/db';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const auth = await requireAuth();
  if ('error' in auth) return auth.error;
  const { session } = auth;

  const { filename } = await context.params;
  const safeName = path.basename(filename);
  if (!safeName || safeName !== filename || !/^[a-zA-Z0-9._-]+$/.test(safeName)) {
    return NextResponse.json({ error: 'Invalid filename' }, { status: 400 });
  }

  const db = getDb();
  const rec = db
    .prepare('SELECT employee_id, site_id FROM attendance WHERE selfie_filename = ? LIMIT 1')
    .get(safeName) as { employee_id: string; site_id: string } | undefined;

  if (!rec) {
    return NextResponse.json({ error: 'Selfie not found' }, { status: 404 });
  }

  if (session.role === 'operator' && rec.employee_id !== session.employeeId) {
    return NextResponse.json({ error: 'Access denied' }, { status: 403 });
  }
  if (session.role === 'supervisor' && !canAccessSite(session, rec.site_id)) {
    return NextResponse.json({ error: 'Access denied' }, { status: 403 });
  }

  const filePath = path.join(SELFIE_DIR, safeName);
  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: 'File missing' }, { status: 404 });
  }

  const ext = path.extname(safeName).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const buf = fs.readFileSync(filePath);
  return new NextResponse(buf, {
    headers: {
      'Content-Type': mime,
      'Cache-Control': 'private, max-age=3600',
    },
  });
}
