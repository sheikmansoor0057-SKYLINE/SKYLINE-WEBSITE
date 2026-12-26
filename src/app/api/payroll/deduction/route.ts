import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { dbUpsertDeduction } from '@/lib/store';

export async function POST(req: NextRequest) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const body = await req.json();
  const employeeId = String(body.employeeId ?? '').trim();
  const month = String(body.month ?? '').trim();
  const cycle = body.cycle === 'anatatech' ? 'anatatech' : 'standard';
  const advanceDeduction = Math.max(0, Math.round(Number(body.advanceDeduction ?? 0)));

  if (!employeeId || !/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: 'Employee ID and YYYY-MM month are required' }, { status: 400 });
  }

  await dbUpsertDeduction(employeeId, month, cycle, advanceDeduction);
  return NextResponse.json({ ok: true, employeeId, month, cycle, advanceDeduction });
}
