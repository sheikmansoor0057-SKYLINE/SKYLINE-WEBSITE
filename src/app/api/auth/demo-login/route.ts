import { NextRequest, NextResponse } from 'next/server';
import { dbGetUserById } from '@/lib/store';
import { attachSessionCookie } from '@/lib/auth';
import type { UserSession } from '@/lib/types';

const DEMO_PROFILE_MAP: Record<string, string> = {
  admin: 'user-admin',
  supervisor_imran: 'user-emp-sup-1',
  supervisor_abdul: 'user-emp-sup-2',
  supervisor_murali: 'user-emp-sup-3',
  supervisor_pavan: 'user-emp-sup-4',
  supervisor_ashok: 'user-emp-sup-7',
  operator_ksh: 'user-op-1',
};

export async function POST(req: NextRequest) {
  if (process.env.ALLOW_DEMO_LOGIN === 'false') {
    return NextResponse.json(
      { error: 'Demo quick login is disabled in this environment' },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const profileKey = String(body?.profile ?? '').trim();
    const userId = DEMO_PROFILE_MAP[profileKey];
    if (!userId) {
      return NextResponse.json({ error: 'Invalid demo profile selected' }, { status: 400 });
    }

    const user = await dbGetUserById(userId);
    if (!user) {
      return NextResponse.json({ error: 'Demo account not found' }, { status: 404 });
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
    console.error('Demo login error:', err);
    return NextResponse.json({ error: 'Unable to start demo session' }, { status: 500 });
  }
}
