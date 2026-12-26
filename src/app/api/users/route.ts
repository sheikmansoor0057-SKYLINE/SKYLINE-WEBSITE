import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { dbCreateUser, dbGetEmployeeById, dbGetSites, dbGetUsers } from '@/lib/store';
import type { Role } from '@/lib/types';

export async function GET() {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;
  const users = await dbGetUsers();
  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  try {
    const body = await req.json();
    const name = String(body.name ?? '').trim();
    const mobile = String(body.mobile ?? '').replace(/\s+/g, '').trim();
    const password = String(body.password ?? '');
    const role: Role =
      body.role === 'admin' || body.role === 'supervisor' || body.role === 'operator'
        ? body.role
        : 'operator';
    const employeeId = body.employeeId ? String(body.employeeId).trim() : null;

    if (!name || !mobile) {
      return NextResponse.json({ error: 'Name and mobile number are required' }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 });
    }

    let siteIds: string[] = Array.isArray(body.siteIds)
      ? body.siteIds.map((x: unknown) => String(x)).filter(Boolean)
      : [];

    if (role === 'admin') {
      siteIds = (await dbGetSites(false)).map((s) => s.id);
    } else if (role === 'operator' && employeeId) {
      const emp = await dbGetEmployeeById(employeeId);
      if (emp) siteIds = [emp.siteId];
    }

    if (role !== 'admin' && siteIds.length === 0) {
      return NextResponse.json(
        { error: 'Assign at least one client site for Supervisor/Operator accounts' },
        { status: 400 }
      );
    }

    const user = await dbCreateUser({ name, mobile, password, role, employeeId, siteIds });
    return NextResponse.json({ user }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unable to create user';
    if (msg.includes('UNIQUE')) {
      return NextResponse.json({ error: 'A login account with this mobile number already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
