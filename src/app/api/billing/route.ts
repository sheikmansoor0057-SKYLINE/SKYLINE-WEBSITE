import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { dbGetBillingStatuses, dbUpdateBillingStatus } from '@/lib/store';
import { getCurrentMonth, OPERATING_CALENDAR_PHASES } from '@/lib/cycles';

export async function GET(req: NextRequest) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const month = /^\d{4}-\d{2}$/.test(req.nextUrl.searchParams.get('month') || '')
    ? req.nextUrl.searchParams.get('month')!
    : getCurrentMonth();

  const items = await dbGetBillingStatuses(month);
  return NextResponse.json({ month, items, calendarPhases: OPERATING_CALENDAR_PHASES });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const body = await req.json();
  const siteId = String(body.siteId ?? '').trim();
  const month = String(body.month ?? '').trim();
  if (!siteId || !/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: 'Valid siteId and YYYY-MM month are required' }, { status: 400 });
  }

  const item = await dbUpdateBillingStatus(siteId, month, {
    attendanceLocked: body.attendanceLocked,
    invoiceSubmitted: body.invoiceSubmitted,
    paymentReceived: body.paymentReceived,
    payrollReleased: body.payrollReleased,
    pfFiled: body.pfFiled,
    esiFiled: body.esiFiled,
    invoiceNumber: body.invoiceNumber,
    invoiceAmount: body.invoiceAmount,
    notes: body.notes,
  });

  if (!item) return NextResponse.json({ error: 'Billing row not found' }, { status: 404 });
  return NextResponse.json({ item });
}
