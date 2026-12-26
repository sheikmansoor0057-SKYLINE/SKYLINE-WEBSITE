import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, requireRole } from '@/lib/auth';
import { dbCreateOtWindow, dbGetOtWindows } from '@/lib/store';

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if ('error' in auth) return auth.error;
  const { session } = auth;

  const date = req.nextUrl.searchParams.get('date') || undefined;
  const siteIdParam = req.nextUrl.searchParams.get('siteId') || undefined;

  if (session.role === 'operator') {
    const opSiteId = session.siteIds[0];
    const windows = opSiteId ? await dbGetOtWindows({ siteId: opSiteId, date }) : [];
    return NextResponse.json({ windows });
  }

  const windows = await dbGetOtWindows({
    siteId: siteIdParam,
    date,
  });
  return NextResponse.json({ windows });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  try {
    const body = await req.json();
    const otDate = String(body.otDate ?? '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(otDate)) {
      return NextResponse.json({ error: 'Valid OT date (YYYY-MM-DD) is required' }, { status: 400 });
    }
    const rawSite = String(body.siteId ?? '').trim();
    const siteId = !rawSite || rawSite === 'all' ? null : rawSite;
    const maxOtHours = Math.max(1, Math.min(16, Number(body.maxOtHours ?? 8)));
    const notes = String(body.notes ?? '').trim();

    const windowRow = await dbCreateOtWindow({
      siteId,
      otDate,
      maxOtHours,
      notes,
      createdBy: auth.session.userId,
    });
    return NextResponse.json({ window: windowRow }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unable to add OT day';
    const status = msg.includes('already exists') ? 409 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
