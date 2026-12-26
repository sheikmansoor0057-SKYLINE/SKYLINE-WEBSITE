import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getDb, mapSite } from '@/lib/db';

export async function GET() {
  const auth = await requireAuth();
  if ('error' in auth) return auth.error;
  const { session } = auth;

  const db = getDb();
  const rows = db
    .prepare(`
      SELECT
        s.*,
        (SELECT COUNT(*) FROM employees e WHERE e.site_id = s.id AND e.role = 'operator' AND e.status = 'Active') AS active_operator_count,
        (SELECT COUNT(*) FROM employees e WHERE e.site_id = s.id AND e.role = 'supervisor' AND e.status = 'Active') AS supervisor_count
      FROM sites s
      ORDER BY
        CASE s.id
          WHEN 'ksh' THEN 1
          WHEN 'anatatech' THEN 2
          WHEN 'hyundai-mobis' THEN 3
          WHEN 'jmti' THEN 4
          WHEN 'sungwoo' THEN 5
          WHEN 'tafe' THEN 6
          WHEN 'das' THEN 7
          ELSE 99
        END
    `)
    .all() as Array<Record<string, unknown>>;

  const sites = rows
    .map(mapSite)
    .filter((s) => session.role === 'admin' || session.siteIds.includes(s.id));

  return NextResponse.json({ sites });
}
