import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { attachSessionCookie } from '@/lib/auth';
import type { Role, UserSession } from '@/lib/types';

// Maps safe profile keys to seeded user IDs without exposing any passwords to client code.
const DEMO_PROFILE_MAP: Record<string, string> = {
  admin: 'user-admin',
  supervisor_imran: 'user-emp-sup-1', // Sungwoo Hitech, TAFE
  supervisor_abdul: 'user-emp-sup-2', // KSH, JMTI, DAS
  supervisor_murali: 'user-emp-sup-3', // KSH, JMTI
  supervisor_pavan: 'user-emp-sup-4', // Hyundai Mobis
  supervisor_ashok: 'user-emp-sup-7', // Anatatech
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

    const db = getDb();
    const user = db
      .prepare('SELECT id, employee_id, name, mobile, role, site_ids_json FROM users WHERE id = ?')
      .get(userId) as
      | {
          id: string;
          employee_id: string | null;
          name: string;
          mobile: string;
          role: Role;
          site_ids_json: string;
        }
      | undefined;

    if (!user) {
      return NextResponse.json({ error: 'Demo account not found' }, { status: 404 });
    }

    const session: UserSession = {
      userId: user.id,
      employeeId: user.employee_id,
      name: user.name,
      mobile: user.mobile,
      role: user.role,
      siteIds: JSON.parse(user.site_ids_json || '[]'),
    };

    const res = NextResponse.json({ user: session });
    return attachSessionCookie(res, session);
  } catch (err) {
    console.error('Demo login error:', err);
    return NextResponse.json({ error: 'Unable to start demo session' }, { status: 500 });
  }
}
