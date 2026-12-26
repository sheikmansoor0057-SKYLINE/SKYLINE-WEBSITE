import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { requireRole } from '@/lib/auth';
import { getDb, hashPassword } from '@/lib/db';
import type { Role } from '@/lib/types';

export async function GET() {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const db = getDb();
  const rows = db
    .prepare(`
      SELECT
        u.id, u.employee_id, u.name, u.mobile, u.role, u.site_ids_json, u.created_at,
        e.emp_code, e.site_id AS emp_site_id
      FROM users u
      LEFT JOIN employees e ON e.id = u.employee_id
      ORDER BY
        CASE u.role
          WHEN 'admin' THEN 1
          WHEN 'supervisor' THEN 2
          ELSE 3
        END,
        u.name
    `)
    .all() as Array<Record<string, unknown>>;

  // Never expose password_hash!
  const users = rows.map((r) => ({
    id: String(r.id),
    employeeId: r.employee_id ? String(r.employee_id) : null,
    empCode: r.emp_code ? String(r.emp_code) : null,
    name: String(r.name),
    mobile: String(r.mobile),
    role: r.role as Role,
    siteIds: JSON.parse(String(r.site_ids_json || '[]')) as string[],
    createdAt: String(r.created_at),
  }));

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
      return NextResponse.json(
        { error: 'Password must be at least 6 characters' },
        { status: 400 }
      );
    }

    const db = getDb();
    let siteIds: string[] = Array.isArray(body.siteIds)
      ? body.siteIds.map((x: unknown) => String(x)).filter(Boolean)
      : [];

    if (role === 'admin') {
      const allSites = db.prepare('SELECT id FROM sites').all() as Array<{ id: string }>;
      siteIds = allSites.map((s) => s.id);
    } else if (role === 'operator' && employeeId) {
      const emp = db.prepare('SELECT site_id FROM employees WHERE id = ?').get(employeeId) as
        | { site_id: string }
        | undefined;
      if (emp) siteIds = [emp.site_id];
    }

    if (role !== 'admin' && siteIds.length === 0) {
      return NextResponse.json(
        { error: 'Assign at least one client site for Supervisor/Operator accounts' },
        { status: 400 }
      );
    }

    const id = `user-${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = new Date().toISOString();
    const pwdHash = hashPassword(password);

    db.prepare(`
      INSERT INTO users (id, employee_id, name, mobile, password_hash, role, site_ids_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, employeeId, name, mobile, pwdHash, role, JSON.stringify(siteIds), nowIso);

    return NextResponse.json(
      {
        user: { id, employeeId, name, mobile, role, siteIds, createdAt: nowIso },
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unable to create user';
    if (msg.includes('UNIQUE')) {
      return NextResponse.json(
        { error: 'A login account with this mobile number already exists' },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
