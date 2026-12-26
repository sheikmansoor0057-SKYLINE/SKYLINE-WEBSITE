import { NextRequest, NextResponse } from 'next/server';
import path from 'node:path';
import { requireAuth } from '@/lib/auth';
import { dbFindUserByAvatar } from '@/lib/store';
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
  if (
    !safeName ||
    safeName !== filename ||
    !/^avatar-[a-zA-Z0-9._-]+\.(jpeg|jpg|png|webp)$/.test(safeName)
  ) {
    return NextResponse.json({ error: 'Invalid filename' }, { status: 400 });
  }

  const owner = await dbFindUserByAvatar(safeName);
  if (!owner) {
    return NextResponse.json({ error: 'Profile photo not found' }, { status: 404 });
  }

  if (session.role === 'operator' && owner.id !== session.userId) {
    return NextResponse.json({ error: 'Access denied' }, { status: 403 });
  }
  if (
    session.role === 'supervisor' &&
    owner.id !== session.userId &&
    !owner.siteIds.some((sid) => session.siteIds.includes(sid))
  ) {
    return NextResponse.json({ error: 'Access denied' }, { status: 403 });
  }

  const file = await readSelfieBuffer(safeName);
  if (!file) {
    return NextResponse.json({ error: 'File missing' }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(file.buffer), {
    headers: {
      'Content-Type': file.mime,
      'Cache-Control': 'private, max-age=86400',
    },
  });
}
