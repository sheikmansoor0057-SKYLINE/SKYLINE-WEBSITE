import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { dbCleanupOldSelfies } from '@/lib/store';

export async function GET(req: NextRequest) {
  return handleCleanup(req);
}

export async function POST(req: NextRequest) {
  return handleCleanup(req);
}

async function handleCleanup(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get('authorization') || '';
  const isCronAuthorized = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);

  if (!isCronAuthorized) {
    const session = await getSession();
    if (!session || session.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  try {
    const retentionDays = Math.max(1, Math.min(90, Number(req.nextUrl.searchParams.get('days') || 7)));
    const result = await dbCleanupOldSelfies(retentionDays);
    return NextResponse.json({
      ok: true,
      retentionDays,
      ...result,
    });
  } catch (err) {
    console.error('Selfie cleanup error:', err);
    return NextResponse.json({ error: 'Cleanup failed' }, { status: 500 });
  }
}
