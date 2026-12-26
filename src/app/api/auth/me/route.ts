import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { dbGetSites, dbGetUserById } from '@/lib/store';
import { isSupabaseConfigured } from '@/lib/supabase';

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  const [allSites, dbUser] = await Promise.all([
    dbGetSites(false),
    dbGetUserById(session.userId),
  ]);
  const sites = allSites.filter(
    (s) => session.role === 'admin' || session.siteIds.includes(s.id)
  );

  return NextResponse.json({
    user: {
      ...session,
      avatarFilename: dbUser?.avatarFilename ?? session.avatarFilename ?? null,
    },
    sites,
    backend: isSupabaseConfigured() ? 'supabase' : 'sqlite',
    demoLoginEnabled: process.env.ALLOW_DEMO_LOGIN !== 'false',
  });
}
