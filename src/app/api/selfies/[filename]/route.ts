import { NextRequest, NextResponse } from 'next/server';
import path from 'node:path';
import { requireAuth, canAccessSite } from '@/lib/auth';
import { dbFindAttendanceBySelfie } from '@/lib/store';
import { readSelfieBuffer } from '@/lib/selfie-storage';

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

  const rec = await dbFindAttendanceBySelfie(safeName);
  if (!rec) return NextResponse.json({ error: 'Selfie not found' }, { status: 404 });

  if (session.role === 'operator' && rec.employeeId !== session.employeeId) {
    return NextResponse.json({ error: 'Access denied' }, { status: 403 });
  }
  if (session.role === 'supervisor' && !canAccessSite(session, rec.siteId)) {
    return NextResponse.json({ error: 'Access denied' }, { status: 403 });
  }

  const file = await readSelfieBuffer(safeName);
  if (!file) return NextResponse.json({ error: 'File missing' }, { status: 404 });

  return new NextResponse(new Uint8Array(file.buffer), {
    headers: {
      'Content-Type': file.mime,
      'Cache-Control': 'private, max-age=3600',
    },
  });
}
