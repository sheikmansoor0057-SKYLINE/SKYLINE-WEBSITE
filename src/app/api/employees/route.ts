import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, requireRole, canAccessSite } from '@/lib/auth';
import {
  dbCreateEmployee,
  dbGenerateEmpCode,
  dbGetEmployeeById,
  dbGetEmployees,
  dbGetSiteById,
} from '@/lib/store';
import { maskTail } from '@/lib/client-utils';
import type { OperatorProfileDTO } from '@/lib/types';

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if ('error' in auth) return auth.error;
  const { session } = auth;

  if (session.role === 'operator') {
    if (!session.employeeId) {
      return NextResponse.json({ employees: [], profile: null });
    }
    const emp = await dbGetEmployeeById(session.employeeId);
    if (!emp) return NextResponse.json({ employees: [], profile: null });
    const profile: OperatorProfileDTO = {
      id: emp.id,
      empCode: emp.empCode,
      fullName: emp.fullName,
      siteId: emp.siteId,
      siteName: emp.siteName || emp.siteId,
      billingCycle: emp.billingCycle || 'standard',
      joiningDate: emp.joiningDate,
      status: emp.status,
      mobile: emp.mobile,
      place: emp.place,
      uanMasked: maskTail(emp.uan, 4),
      esiMasked: maskTail(emp.esiNo, 4),
      bankMasked: maskTail(emp.bankAccountNo, 4),
      ifsc: emp.ifsc,
      pfApplicable: emp.pfApplicable,
      esiApplicable: emp.esiApplicable,
      dailyRate: emp.dailyRate,
      otRate: emp.otRate,
    };
    return NextResponse.json({ profile });
  }

  const url = req.nextUrl;
  const siteIdFilter = url.searchParams.get('siteId') || '';
  const statusFilter = url.searchParams.get('status') || '';
  const roleFilter = url.searchParams.get('role') || '';
  const cycleFilter = url.searchParams.get('cycle') || '';
  const scope = url.searchParams.get('scope') || '';
  const search = (url.searchParams.get('search') || '').trim().toLowerCase();

  const isSupervisorAllOperators = session.role === 'supervisor' && scope === 'all' && roleFilter === 'operator';

  if (siteIdFilter && !isSupervisorAllOperators && !canAccessSite(session, siteIdFilter)) {
    return NextResponse.json({ error: 'Access denied for this site' }, { status: 403 });
  }

  let employees = await dbGetEmployees();
  if (session.role === 'supervisor' && !isSupervisorAllOperators) {
    employees = employees.filter((e) => session.siteIds.includes(e.siteId));
  }
  if (siteIdFilter) employees = employees.filter((e) => e.siteId === siteIdFilter);
  if (statusFilter) employees = employees.filter((e) => e.status === statusFilter);
  if (roleFilter) employees = employees.filter((e) => e.role === roleFilter);
  if (cycleFilter) employees = employees.filter((e) => e.billingCycle === cycleFilter);
  if (search) {
    employees = employees.filter(
      (e) =>
        e.fullName.toLowerCase().includes(search) ||
        e.empCode.toLowerCase().includes(search) ||
        e.mobile.includes(search) ||
        e.uan.includes(search) ||
        e.esiNo.includes(search)
    );
  }

  if (session.role === 'supervisor') {
    return NextResponse.json({
      employees: employees.map((e) => ({
        id: e.id,
        empCode: e.empCode,
        fullName: e.fullName,
        role: e.role,
        siteId: e.siteId,
        siteName: e.siteName,
        status: e.status,
        mobile: e.mobile,
        place: e.place,
        joiningDate: e.joiningDate,
      })),
    });
  }

  return NextResponse.json({ employees });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(['admin', 'supervisor']);
  if ('error' in auth) return auth.error;
  const { session } = auth;

  try {
    const body = await req.json();
    const fullName = String(body.fullName ?? '').trim();
    const siteId = String(body.siteId ?? '').trim();
    const role = session.role === 'supervisor' ? 'operator' : body.role === 'supervisor' ? 'supervisor' : 'operator';

    if (session.role === 'supervisor' && !canAccessSite(session, siteId)) {
      return NextResponse.json({ error: 'You can only add operators to your assigned client site(s)' }, { status: 403 });
    }
    if (!fullName || !siteId) {
      return NextResponse.json({ error: 'Full Name and Assigned Site are required' }, { status: 400 });
    }

    const site = await dbGetSiteById(siteId);
    if (!site) {
      return NextResponse.json({ error: 'Selected site does not exist' }, { status: 400 });
    }

    let empCode = String(body.empCode ?? '').trim().toUpperCase();
    if (!empCode) empCode = await dbGenerateEmpCode(site.id, site.code);

    const emp = await dbCreateEmployee({
      empCode,
      fullName,
      role,
      siteId,
      joiningDate: String(body.joiningDate || new Date().toISOString().slice(0, 10)),
      status: body.status === 'Exited' ? 'Exited' : 'Active',
      lastWorkingDay: body.lastWorkingDay ? String(body.lastWorkingDay) : null,
      exitReasonCode: body.exitReasonCode ? String(body.exitReasonCode) : null,
      uan: String(body.uan ?? '').trim(),
      esiNo: String(body.esiNo ?? '').trim(),
      aadhaar: String(body.aadhaar ?? '').trim(),
      pan: String(body.pan ?? '').trim().toUpperCase(),
      mobile: String(body.mobile ?? '').trim(),
      bankAccountNo: String(body.bankAccountNo ?? '').trim(),
      ifsc: String(body.ifsc ?? '').trim().toUpperCase(),
      place: String(body.place ?? '').trim(),
      monthlyBasicDa: Math.max(0, Number(body.monthlyBasicDa ?? 14500)),
      monthlyHra: Math.max(0, Number(body.monthlyHra ?? 3000)),
      dailyRate: Math.max(0, Number(body.dailyRate ?? 673)),
      otRate: Math.max(0, Number(body.otRate ?? 112)),
      paidDaysCap: Math.max(1, Math.min(31, Number(body.paidDaysCap ?? 26))),
      pfApplicable: body.pfApplicable !== false,
      esiApplicable: body.esiApplicable !== false,
      isAge58Plus: Boolean(body.isAge58Plus),
    });

    if (session.role === 'supervisor') {
      return NextResponse.json(
        {
          employee: {
            id: emp.id,
            empCode: emp.empCode,
            fullName: emp.fullName,
            role: emp.role,
            siteId: emp.siteId,
            siteName: emp.siteName,
            status: emp.status,
            mobile: emp.mobile,
            place: emp.place,
            joiningDate: emp.joiningDate,
          },
        },
        { status: 201 }
      );
    }

    return NextResponse.json({ employee: emp }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unable to create employee';
    if (msg.includes('UNIQUE')) {
      return NextResponse.json({ error: 'Employee Code already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
