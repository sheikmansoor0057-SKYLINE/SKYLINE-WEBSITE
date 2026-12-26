import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { dbGetSites } from '@/lib/store';

export async function GET() {
  const auth = await requireAuth();
  if ('error' in auth) return auth.error;
  const { session } = auth;

  const allSites = await dbGetSites(true);
  const sites = allSites.filter(
    (s) => session.role === 'admin' || session.siteIds.includes(s.id)
  );

  return NextResponse.json({ sites });
}
