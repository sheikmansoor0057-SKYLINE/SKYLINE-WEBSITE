import { NextRequest, NextResponse } from 'next/server';
import { requireRole, canAccessSite } from '@/lib/auth';
import { dbDeleteEmployee, dbGetEmployeeById, dbUpdateEmployee } from '@/lib/store';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const { id } = await context.params;
  const emp = await dbGetEmployeeById(id);
  if (!emp) return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
  return NextResponse.json({ employee: emp });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['admin', 'supervisor']);
  if ('error' in auth) return auth.error;
  const { session } = auth;

  const { id } = await context.params;
  const body = await req.json();
  const existing = await dbGetEmployeeById(id);
  if (!existing) return NextResponse.json({ error: 'Employee not found' }, { status: 404 });

  if (session.role === 'supervisor') {
    if (existing.role !== 'operator') {
      return NextResponse.json({ error: 'Supervisors can only manage operators' }, { status: 403 });
    }
    const requestedSiteId =
      body.siteId !== undefined ? String(body.siteId).trim() : existing.siteId;
    const isRealigning = requestedSiteId !== existing.siteId;
    const inSupervisorSite = canAccessSite(session, existing.siteId);

    // Supervisors may pull/align an operator from any site INTO their own assigned site,
    // while removing/restoring status requires the operator to belong to their assigned site.
    if (isRealigning && !canAccessSite(session, requestedSiteId)) {
      return NextResponse.json(
        { error: 'You can only align operators into your assigned client site(s)' },
        { status: 403 }
      );
    }
    if (!inSupervisorSite && !isRealigning) {
      return NextResponse.json(
        { error: 'Align this operator to your site first before updating status' },
        { status: 403 }
      );
    }

    const nextStatus = inSupervisorSite
      ? body.status === 'Exited'
        ? 'Exited'
        : body.status === 'Active'
          ? 'Active'
          : existing.status
      : existing.status;

    const updated = await dbUpdateEmployee(id, {
      siteId: requestedSiteId,
      status: nextStatus,
      lastWorkingDay: inSupervisorSite ? body.lastWorkingDay : undefined,
      exitReasonCode: inSupervisorSite ? body.exitReasonCode : undefined,
    });
    if (!updated) return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
    return NextResponse.json({
      employee: {
        id: updated.id,
        empCode: updated.empCode,
        fullName: updated.fullName,
        role: updated.role,
        siteId: updated.siteId,
        siteName: updated.siteName,
        status: updated.status,
        mobile: updated.mobile,
        place: updated.place,
        joiningDate: updated.joiningDate,
      },
    });
  }

  const updated = await dbUpdateEmployee(id, {
    fullName: body.fullName !== undefined ? String(body.fullName).trim() : undefined,
    role: body.role === 'supervisor' || body.role === 'operator' ? body.role : undefined,
    siteId: body.siteId !== undefined ? String(body.siteId).trim() : undefined,
    joiningDate: body.joiningDate !== undefined ? String(body.joiningDate).trim() : undefined,
    status: body.status === 'Exited' ? 'Exited' : body.status === 'Active' ? 'Active' : undefined,
    lastWorkingDay: body.lastWorkingDay,
    exitReasonCode: body.exitReasonCode,
    uan: body.uan !== undefined ? String(body.uan).trim() : undefined,
    esiNo: body.esiNo !== undefined ? String(body.esiNo).trim() : undefined,
    aadhaar: body.aadhaar !== undefined ? String(body.aadhaar).trim() : undefined,
    pan: body.pan !== undefined ? String(body.pan).trim().toUpperCase() : undefined,
    mobile: body.mobile !== undefined ? String(body.mobile).trim() : undefined,
    bankAccountNo: body.bankAccountNo !== undefined ? String(body.bankAccountNo).trim() : undefined,
    ifsc: body.ifsc !== undefined ? String(body.ifsc).trim().toUpperCase() : undefined,
    place: body.place !== undefined ? String(body.place).trim() : undefined,
    monthlyBasicDa: body.monthlyBasicDa != null ? Number(body.monthlyBasicDa) : undefined,
    monthlyHra: body.monthlyHra != null ? Number(body.monthlyHra) : undefined,
    dailyRate: body.dailyRate != null ? Number(body.dailyRate) : undefined,
    otRate: body.otRate != null ? Number(body.otRate) : undefined,
    paidDaysCap: body.paidDaysCap != null ? Number(body.paidDaysCap) : undefined,
    pfApplicable: body.pfApplicable !== undefined ? Boolean(body.pfApplicable) : undefined,
    esiApplicable: body.esiApplicable !== undefined ? Boolean(body.esiApplicable) : undefined,
    isAge58Plus: body.isAge58Plus !== undefined ? Boolean(body.isAge58Plus) : undefined,
  });

  return NextResponse.json({ employee: updated });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const { id } = await context.params;
  const result = await dbDeleteEmployee(id);
  if (!result.ok) {
    const status = result.error === 'Employee not found' ? 404 : 400;
    return NextResponse.json({ error: result.error }, { status });
  }
  return NextResponse.json({ ok: true });
}
