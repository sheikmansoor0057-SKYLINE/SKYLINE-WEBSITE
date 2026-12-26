import { NextRequest, NextResponse } from 'next/server';
import { verifyPassword } from '@/lib/db';
import { dbGetUserByMobile } from '@/lib/store';
import { attachSessionCookie } from '@/lib/auth';
import type { UserSession } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const mobile = String(body?.mobile ?? '').trim();
    const password = String(body?.password ?? '');

    if (!mobile || !password) {
      return NextResponse.json(
        { error: 'Mobile number and password are required' },
        { status: 400 }
      );
    }

    const user = await dbGetUserByMobile(mobile, true);
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json(
        { error: 'Invalid mobile number or password' },
        { status: 401 }
      );
    }

    const session: UserSession = {
      userId: user.id,
      employeeId: user.employeeId,
      name: user.name,
      mobile: user.mobile,
      role: user.role,
      siteIds: user.siteIds,
      avatarFilename: user.avatarFilename ?? null,
    };

    const res = NextResponse.json({ user: session });
    return attachSessionCookie(res, session);
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Unable to sign in' }, { status: 500 });
  }
}
