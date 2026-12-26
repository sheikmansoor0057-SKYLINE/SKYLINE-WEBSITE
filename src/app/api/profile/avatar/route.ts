import { NextRequest, NextResponse } from 'next/server';
import { attachSessionCookie, requireAuth } from '@/lib/auth';
import { dbGetUserById, dbUpdateUser } from '@/lib/store';
import { deleteSelfieObjects, saveSelfieDataUrl } from '@/lib/selfie-storage';
import type { UserSession } from '@/lib/types';

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if ('error' in auth) return auth.error;
  const { session } = auth;

  try {
    const body = await req.json();
    const imageDataUrl = String(body?.imageDataUrl ?? '');
    if (!imageDataUrl.startsWith('data:image/')) {
      return NextResponse.json({ error: 'Please select a valid image file' }, { status: 400 });
    }
    if (imageDataUrl.length > 3 * 1024 * 1024) {
      return NextResponse.json({ error: 'Image is too large. Please choose a smaller photo.' }, { status: 400 });
    }

    const existing = await dbGetUserById(session.userId);
    if (!existing) {
      return NextResponse.json({ error: 'User account not found' }, { status: 404 });
    }

    const savedFilename = await saveSelfieDataUrl(imageDataUrl, `avatar-${session.userId}`);
    if (!savedFilename) {
      return NextResponse.json({ error: 'Unable to save profile photo' }, { status: 400 });
    }

    await dbUpdateUser(session.userId, { avatarFilename: savedFilename });

    if (existing.avatarFilename && existing.avatarFilename !== savedFilename) {
      try {
        await deleteSelfieObjects([existing.avatarFilename]);
      } catch {
        // Non-fatal cleanup of previous avatar
      }
    }

    const updatedSession: UserSession = {
      ...session,
      avatarFilename: savedFilename,
    };
    const res = NextResponse.json({
      ok: true,
      avatarFilename: savedFilename,
      url: `/api/profile/avatar/${encodeURIComponent(savedFilename)}`,
    });
    return attachSessionCookie(res, updatedSession);
  } catch (err) {
    console.error('Avatar upload error:', err);
    return NextResponse.json({ error: 'Failed to update profile photo' }, { status: 500 });
  }
}

export async function DELETE() {
  const auth = await requireAuth();
  if ('error' in auth) return auth.error;
  const { session } = auth;

  try {
    const existing = await dbGetUserById(session.userId);
    if (!existing) {
      return NextResponse.json({ error: 'User account not found' }, { status: 404 });
    }

    if (existing.avatarFilename) {
      try {
        await deleteSelfieObjects([existing.avatarFilename]);
      } catch {
        // Non-fatal
      }
    }

    await dbUpdateUser(session.userId, { avatarFilename: null });

    const updatedSession: UserSession = {
      ...session,
      avatarFilename: null,
    };
    const res = NextResponse.json({ ok: true, avatarFilename: null });
    return attachSessionCookie(res, updatedSession);
  } catch (err) {
    console.error('Avatar delete error:', err);
    return NextResponse.json({ error: 'Failed to remove profile photo' }, { status: 500 });
  }
}
