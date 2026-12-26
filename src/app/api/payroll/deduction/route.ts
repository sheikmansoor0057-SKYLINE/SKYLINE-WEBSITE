import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { requireRole } from '@/lib/auth';
import { getDb } from '@/lib/db';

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

  const db = getDb();
  const nowIso = new Date().toISOString();
  const existing = db
    .prepare('SELECT id FROM payroll_deductions WHERE employee_id = ? AND month = ? AND cycle = ?')
    .get(employeeId, month, cycle) as { id: string } | undefined;

  if (existing) {
    db.prepare('UPDATE payroll_deductions SET advance_deduction = ?, updated_at = ? WHERE id = ?').run(
      advanceDeduction,
      nowIso,
      existing.id
    );
  } else {
    db.prepare(`
      INSERT INTO payroll_deductions (id, employee_id, month, cycle, advance_deduction, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(`ded-${crypto.randomUUID().slice(0, 8)}`, employeeId, month, cycle, advanceDeduction, nowIso);
  }

  return NextResponse.json({ ok: true, employeeId, month, cycle, advanceDeduction });
}
