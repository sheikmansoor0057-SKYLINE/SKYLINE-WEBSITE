import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { dbDeleteOtWindow } from '@/lib/store';

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const { id } = await context.params;
  const ok = await dbDeleteOtWindow(id);
  if (!ok) {
    return NextResponse.json({ error: 'OT day rule not found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
