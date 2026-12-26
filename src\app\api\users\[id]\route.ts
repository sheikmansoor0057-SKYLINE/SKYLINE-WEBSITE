import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getDb, hashPassword } from '@/lib/db';
import type { Role } from '@/lib/types';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const { id } = await context.params;
  const body = await req.json();
  const db = getDb();

  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    return NextResponse.json({ error: 'User account not found' }, { status: 404 });
  }

  const nextRole: Role =
    body.role === 'admin' || body.role === 'supervisor' || body.role === 'operator'
      ? body.role
      : (existing.role as Role);

  // Prevent demoting the very last admin account
  if (existing.role === 'admin' && nextRole !== 'admin') {
    const adminCnt = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'").get() as { cnt: number };
    if (adminCnt.cnt <= 1) {
      return NextResponse.json(
        { error: 'Cannot change role of the only remaining Admin account' },
        { status: 400 }
      );
    }
  }

  let siteIds: string[] = Array.isArray(body.siteIds)
    ? body.siteIds.map((x: unknown) => String(x)).filter(Boolean)
    : JSON.parse(String(existing.site_ids_json || '[]'));

  if (nextRole === 'admin') {
    const allSites = db.prepare('SELECT id FROM sites').all() as Array<{ id: string }>;
    siteIds = allSites.map((s) => s.id);
  }

  const nextName = body.name !== undefined ? String(body.name).trim() : String(existing.name);
  const nextMobile =
    body.mobile !== undefined
      ? String(body.mobile).replace(/\s+/g, '').trim()
      : String(existing.mobile);
  const nextEmployeeId =
    body.employeeId !== undefined
      ? body.employeeId
        ? String(body.employeeId).trim()
        : null
      : existing.employee_id
        ? String(existing.employee_id)
        : null;

  const newPassword = body.newPassword ? String(body.newPassword) : '';
  if (newPassword && newPassword.length < 6) {
    return NextResponse.json(
      { error: 'New password must be at least 6 characters' },
      { status: 400 }
    );
  }

  try {
    if (newPassword) {
      const pwdHash = hashPassword(newPassword);
      db.prepare(`
        UPDATE users
        SET name = ?, mobile = ?, role = ?, employee_id = ?, site_ids_json = ?, password_hash = ?
        WHERE id = ?
      `).run(nextName, nextMobile, nextRole, nextEmployeeId, JSON.stringify(siteIds), pwdHash, id);
    } else {
      db.prepare(`
        UPDATE users
        SET name = ?, mobile = ?, role = ?, employee_id = ?, site_ids_json = ?
        WHERE id = ?
      `).run(nextName, nextMobile, nextRole, nextEmployeeId, JSON.stringify(siteIds), id);
    }
    // Keep linked supervisor's primary employee site in sync when agencies are reassigned
    if (nextRole === 'supervisor' && nextEmployeeId && siteIds.length > 0) {
      db.prepare('UPDATE employees SET site_id = ? WHERE id = ?').run(siteIds[0], nextEmployeeId);
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unable to update user';
    if (msg.includes('UNIQUE')) {
      return NextResponse.json({ error: 'Mobile number already in use' }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }

  return NextResponse.json({
    user: { id, employeeId: nextEmployeeId, name: nextName, mobile: nextMobile, role: nextRole, siteIds },
  });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const { id } = await context.params;
  if (id === auth.session.userId) {
    return NextResponse.json({ error: 'You cannot delete your own active Admin login' }, { status: 400 });
  }

  const db = getDb();
  const existing = db.prepare('SELECT id, role FROM users WHERE id = ?').get(id) as
    | { id: string; role: Role }
    | undefined;
  if (!existing) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 });
  }

  if (existing.role === 'admin') {
    const adminCnt = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'").get() as { cnt: number };
    if (adminCnt.cnt <= 1) {
      return NextResponse.json({ error: 'Cannot delete the last remaining Admin account' }, { status: 400 });
    }
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  return NextResponse.json({ ok: true });
}
