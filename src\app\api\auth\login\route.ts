import { NextRequest, NextResponse } from 'next/server';
import { getDb, verifyPassword } from '@/lib/db';
import { attachSessionCookie } from '@/lib/auth';
import type { Role, UserSession } from '@/lib/types';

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

    const db = getDb();
    const user = db
      .prepare('SELECT id, employee_id, name, mobile, password_hash, role, site_ids_json FROM users WHERE mobile = ?')
      .get(mobile) as
      | {
          id: string;
          employee_id: string | null;
          name: string;
          mobile: string;
          password_hash: string;
          role: Role;
          site_ids_json: string;
        }
      | undefined;

    if (!user || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json(
        { error: 'Invalid mobile number or password' },
        { status: 401 }
      );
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
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Unable to sign in' }, { status: 500 });
  }
}
