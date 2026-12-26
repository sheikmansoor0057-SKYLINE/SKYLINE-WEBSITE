import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, requireRole } from '@/lib/auth';
import { dbCreateAdvance, dbGetAdvances, dbGetAllDeductions, dbGetEmployeeById } from '@/lib/store';
import { getTodayDate } from '@/lib/cycles';
import type { EmployeeAdvanceSummary } from '@/lib/types';

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if ('error' in auth) return auth.error;
  const { session } = auth;

  if (session.role === 'supervisor') {
    return NextResponse.json(
      { error: 'Advance ledger is restricted to Admin and own Operator view' },
      { status: 403 }
    );
  }

  if (session.role === 'operator' && !session.employeeId) {
    return NextResponse.json({ advances: [], summaries: [], totalPendingBalance: 0 });
  }

  const siteFilter = req.nextUrl.searchParams.get('siteId') || undefined;
  const [advances, deductions] = await Promise.all([
    dbGetAdvances({
      employeeId: session.role === 'operator' ? session.employeeId! : undefined,
      siteId: session.role === 'admin' ? siteFilter : undefined,
    }),
    dbGetAllDeductions(),
  ]);

  const recoveredMap = new Map<string, number>();
  for (const d of deductions) {
    recoveredMap.set(d.employeeId, (recoveredMap.get(d.employeeId) ?? 0) + d.advanceDeduction);
  }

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

  return NextResponse.json({ advances, summaries, totalPendingBalance });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;
  const { session } = auth;

  const body = await req.json();
  const employeeId = String(body.employeeId ?? '').trim();
  const amount = Math.round(Number(body.amount ?? 0));
  const reason = String(body.reason ?? '').trim();
  const mode = ['Cash', 'UPI', 'Bank'].includes(String(body.mode))
    ? (String(body.mode) as 'Cash' | 'UPI' | 'Bank')
    : 'Cash';
  const advanceDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.advanceDate ?? ''))
    ? String(body.advanceDate)
    : getTodayDate();
  const approvedBy = String(body.approvedBy ?? session.name).trim() || session.name;
  const status = ['Pending', 'Approved', 'Rejected'].includes(String(body.status))
    ? (String(body.status) as 'Pending' | 'Approved' | 'Rejected')
    : 'Approved';

  if (!employeeId || amount <= 0 || !reason) {
    return NextResponse.json({ error: 'Employee, positive amount, and reason are required' }, { status: 400 });
  }

  const emp = await dbGetEmployeeById(employeeId);
  if (!emp) return NextResponse.json({ error: 'Employee not found' }, { status: 404 });

  const advance = await dbCreateAdvance({
    employeeId: emp.id,
    siteId: emp.siteId,
    advanceDate,
    amount,
    reason,
    mode,
    approvedBy,
    status,
  });

  return NextResponse.json({ advance }, { status: 201 });
}
