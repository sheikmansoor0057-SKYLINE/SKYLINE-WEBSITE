import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { requireAuth, requireRole } from '@/lib/auth';
import { getDb, mapAdvance } from '@/lib/db';
import { getTodayDate } from '@/lib/cycles';
import type { EmployeeAdvanceSummary } from '@/lib/types';

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if ('error' in auth) return auth.error;
  const { session } = auth;
  const db = getDb();

  if (session.role === 'supervisor') {
    return NextResponse.json({ error: 'Advance ledger is restricted to Admin and own Operator view' }, { status: 403 });
  }

  const siteFilter = req.nextUrl.searchParams.get('siteId') || '';

  const clauses: string[] = [];
  const params: string[] = [];
  if (session.role === 'operator') {
    if (!session.employeeId) return NextResponse.json({ advances: [], summaries: [], pendingBalance: 0 });
    clauses.push('adv.employee_id = ?');
    params.push(session.employeeId);
  } else if (siteFilter) {
    clauses.push('adv.site_id = ?');
    params.push(siteFilter);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`
      SELECT adv.*, e.full_name AS employee_name, e.emp_code, s.name AS site_name
      FROM advances adv
      JOIN employees e ON e.id = adv.employee_id
      JOIN sites s ON s.id = adv.site_id
      ${whereSql}
      ORDER BY adv.advance_date DESC, adv.created_at DESC
    `)
    .all(...params) as Array<Record<string, unknown>>;

  const advances = rows.map(mapAdvance);

  // Sum recovered deductions per employee from payroll_deductions
  const dedRows = db
    .prepare('SELECT employee_id, SUM(advance_deduction) AS total_recovered FROM payroll_deductions GROUP BY employee_id')
    .all() as Array<{ employee_id: string; total_recovered: number }>;
  const recoveredMap = new Map(dedRows.map((d) => [d.employee_id, Number(d.total_recovered || 0)]));

  // Build per-employee Pending Advance Balance summary
  const summaryMap = new Map<string, EmployeeAdvanceSummary>();
  for (const a of advances) {
    if (a.status !== 'Approved') continue;
    const existing = summaryMap.get(a.employeeId) ?? {
      employeeId: a.employeeId,
      employeeName: a.employeeName || a.employeeId,
      empCode: a.empCode || '',
      siteId: a.siteId,
      siteName: a.siteName || a.siteId,
      totalApprovedAdvances: 0,
      totalRecovered: recoveredMap.get(a.employeeId) ?? 0,
      pendingBalance: 0,
    };
    existing.totalApprovedAdvances += a.amount;
    existing.pendingBalance = Math.max(0, existing.totalApprovedAdvances - existing.totalRecovered);
    summaryMap.set(a.employeeId, existing);
  }

  const summaries = Array.from(summaryMap.values()).sort((a, b) => b.pendingBalance - a.pendingBalance);
  const totalPendingBalance = summaries.reduce((s, x) => s + x.pendingBalance, 0);

  return NextResponse.json({
    advances,
    summaries,
    totalPendingBalance,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;
  const { session } = auth;

  const body = await req.json();
  const employeeId = String(body.employeeId ?? '').trim();
  const amount = Math.round(Number(body.amount ?? 0));
  const reason = String(body.reason ?? '').trim();
  const mode = ['Cash', 'UPI', 'Bank'].includes(String(body.mode)) ? String(body.mode) : 'Cash';
  const advanceDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.advanceDate ?? ''))
    ? String(body.advanceDate)
    : getTodayDate();
  const approvedBy = String(body.approvedBy ?? session.name).trim() || session.name;
  const status = ['Pending', 'Approved', 'Rejected'].includes(String(body.status))
    ? String(body.status)
    : 'Approved';

  if (!employeeId || amount <= 0 || !reason) {
    return NextResponse.json(
      { error: 'Employee, positive amount, and reason are required' },
      { status: 400 }
    );
  }

  const db = getDb();
  const emp = db.prepare('SELECT id, site_id FROM employees WHERE id = ?').get(employeeId) as
    | { id: string; site_id: string }
    | undefined;
  if (!emp) return NextResponse.json({ error: 'Employee not found' }, { status: 404 });

  const id = `adv-${crypto.randomUUID().slice(0, 8)}`;
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO advances (id, employee_id, site_id, advance_date, amount, reason, mode, approved_by, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, emp.id, emp.site_id, advanceDate, amount, reason, mode, approvedBy, status, nowIso);

  const created = db
    .prepare(`
      SELECT adv.*, e.full_name AS employee_name, e.emp_code, s.name AS site_name
      FROM advances adv
      JOIN employees e ON e.id = adv.employee_id
      JOIN sites s ON s.id = adv.site_id
      WHERE adv.id = ?
    `)
    .get(id) as Record<string, unknown>;

  return NextResponse.json({ advance: mapAdvance(created) }, { status: 201 });
}
