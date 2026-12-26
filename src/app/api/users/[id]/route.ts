import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { dbDeleteUser, dbGetSites, dbGetUserById, dbGetUsers, dbUpdateUser } from '@/lib/store';
import type { Role } from '@/lib/types';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const { id } = await context.params;
  const body = await req.json();
  const existing = await dbGetUserById(id);
  if (!existing) return NextResponse.json({ error: 'User account not found' }, { status: 404 });

  const nextRole: Role =
    body.role === 'admin' || body.role === 'supervisor' || body.role === 'operator'
      ? body.role
      : existing.role;

  if (existing.role === 'admin' && nextRole !== 'admin') {
    const adminCnt = (await dbGetUsers()).filter((u) => u.role === 'admin').length;
    if (adminCnt <= 1) {
      return NextResponse.json(
        { error: 'Cannot change role of the only remaining Admin account' },
        { status: 400 }
      );
    }
  }

  let siteIds: string[] = Array.isArray(body.siteIds)
    ? body.siteIds.map((x: unknown) => String(x)).filter(Boolean)
    : existing.siteIds;
  if (nextRole === 'admin') {
    siteIds = (await dbGetSites(false)).map((s) => s.id);
  }

  const newPassword = body.newPassword ? String(body.newPassword) : '';
  if (newPassword && newPassword.length < 6) {
    return NextResponse.json({ error: 'New password must be at least 6 characters' }, { status: 400 });
  }

  try {
    const updated = await dbUpdateUser(id, {
      name: body.name !== undefined ? String(body.name).trim() : undefined,
      mobile: body.mobile !== undefined ? String(body.mobile).replace(/\s+/g, '').trim() : undefined,
      role: nextRole,
      employeeId: body.employeeId !== undefined ? (body.employeeId ? String(body.employeeId).trim() : null) : undefined,
      siteIds,
      newPassword: newPassword || undefined,
    });
    return NextResponse.json({ user: updated });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unable to update user';
    if (msg.includes('UNIQUE')) {
      return NextResponse.json({ error: 'Mobile number already in use' }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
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

  const existing = await dbGetUserById(id);
  if (!existing) return NextResponse.json({ error: 'User not found' }, { status: 404 });

  if (existing.role === 'admin') {
    const adminCnt = (await dbGetUsers()).filter((u) => u.role === 'admin').length;
    if (adminCnt <= 1) {
      return NextResponse.json({ error: 'Cannot delete the last remaining Admin account' }, { status: 400 });
    }
  }

  await dbDeleteUser(id);
  return NextResponse.json({ ok: true });
}
