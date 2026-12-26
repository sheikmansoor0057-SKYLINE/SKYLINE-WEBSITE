import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { getDb, mapSite } from '@/lib/db';

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  const db = getDb();
  const allSites = db.prepare('SELECT * FROM sites ORDER BY name').all() as Array<Record<string, unknown>>;
  const sites = allSites
    .map(mapSite)
    .filter((s) => session.role === 'admin' || session.siteIds.includes(s.id));

  return NextResponse.json({
    user: session,
    sites,
    demoLoginEnabled: process.env.ALLOW_DEMO_LOGIN !== 'false',
  });
}
