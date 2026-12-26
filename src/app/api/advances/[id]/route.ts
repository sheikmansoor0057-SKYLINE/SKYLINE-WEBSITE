import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { dbDeleteAdvance, dbUpdateAdvanceStatus } from '@/lib/store';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const { id } = await context.params;
  const body = await req.json();
  const status = String(body.status ?? '');
  if (!['Pending', 'Approved', 'Rejected'].includes(status)) {
    return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
  }

  const updated = await dbUpdateAdvanceStatus(
    id,
    status as 'Pending' | 'Approved' | 'Rejected',
    auth.session.name
  );
  if (!updated) return NextResponse.json({ error: 'Advance record not found' }, { status: 404 });
  return NextResponse.json({ advance: updated });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const { id } = await context.params;
  const ok = await dbDeleteAdvance(id);
  if (!ok) return NextResponse.json({ error: 'Advance record not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
