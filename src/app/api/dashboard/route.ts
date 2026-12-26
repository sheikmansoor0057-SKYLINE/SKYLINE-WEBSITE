import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getDb, mapAttendance, mapEmployee, mapSite } from '@/lib/db';
import { buildComplianceAnomalies } from '@/lib/compliance';
import { getCurrentMonth, getTodayDate, OPERATING_CALENDAR_PHASES } from '@/lib/cycles';

export async function GET() {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const db = getDb();
  const today = getTodayDate();
  const month = getCurrentMonth();
  const dayOfMonth = Number(today.slice(8, 10));

  const siteRows = db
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
  const sites = siteRows.map(mapSite);

  const pendingRow = db.prepare("SELECT COUNT(*) AS cnt FROM attendance WHERE status = 'pending'").get() as { cnt: number };
  const outsideRow = db.prepare("SELECT COUNT(*) AS cnt FROM attendance WHERE status = 'pending' AND geofence_status = 'outside'").get() as { cnt: number };
  const overridesRow = db.prepare('SELECT COUNT(*) AS cnt FROM attendance WHERE is_supervisor_override = 1').get() as { cnt: number };
  const activeOps = db.prepare("SELECT COUNT(*) AS cnt FROM employees WHERE role = 'operator' AND status = 'Active'").get() as { cnt: number };
  const activeSups = db.prepare("SELECT COUNT(*) AS cnt FROM employees WHERE role = 'supervisor' AND status = 'Active'").get() as { cnt: number };
  const exitedRow = db.prepare("SELECT COUNT(*) AS cnt FROM employees WHERE status = 'Exited'").get() as { cnt: number };
  const age58Row = db.prepare('SELECT COUNT(*) AS cnt FROM employees WHERE is_age_58_plus = 1').get() as { cnt: number };

  const advTotal = db.prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM advances WHERE status = 'Approved'").get() as { total: number };
  const dedTotal = db.prepare('SELECT COALESCE(SUM(advance_deduction), 0) AS total FROM payroll_deductions').get() as { total: number };
  const pendingAdvancesTotal = Math.max(0, Number(advTotal.total) - Number(dedTotal.total));

  const latestNotes = db
    .prepare(`
      SELECT site_id, forklifts_running, forklifts_total
      FROM shift_notes
      WHERE id IN (SELECT id FROM shift_notes GROUP BY site_id HAVING MAX(created_at))
    `)
    .all() as Array<{ site_id: string; forklifts_running: number; forklifts_total: number }>;
  const noteBySite = new Map(latestNotes.map((n) => [n.site_id, n]));

  const totalForklifts = sites.reduce((s, x) => s + x.forkliftCount, 0);
  const runningForklifts = sites.reduce((s, x) => {
    const n = noteBySite.get(x.id);
    return s + (n ? n.forklifts_running : x.forkliftCount);
  }, 0);

  // Anomalies count
  const employees = (
    db.prepare('SELECT e.*, s.name AS site_name, s.billing_cycle FROM employees e JOIN sites s ON s.id = e.site_id').all() as Array<Record<string, unknown>>
  ).map(mapEmployee);
  const attendance = (db.prepare('SELECT * FROM attendance').all() as Array<Record<string, unknown>>).map(mapAttendance);
  const siteNameMap = new Map(sites.map((s) => [s.id, s.name]));
  const anomalies = buildComplianceAnomalies(employees, siteNameMap, attendance, month);

  // Count supervisors assigned to each site from users.site_ids_json (accurate multi-site coverage!)
  const supUsers = db
    .prepare("SELECT site_ids_json FROM users WHERE role = 'supervisor'")
    .all() as Array<{ site_ids_json: string }>;
  const supCountBySite = new Map<string, number>();
  for (const su of supUsers) {
    const ids = JSON.parse(su.site_ids_json || '[]') as string[];
    for (const sid of ids) {
      supCountBySite.set(sid, (supCountBySite.get(sid) ?? 0) + 1);
    }
  }

  const siteStats = sites.map((s) => {
    const pCnt = db.prepare("SELECT COUNT(*) AS cnt FROM attendance WHERE site_id = ? AND status = 'pending'").get(s.id) as { cnt: number };
    const tCnt = db.prepare("SELECT COUNT(*) AS cnt FROM attendance WHERE site_id = ? AND shift_date = ? AND status != 'rejected'").get(s.id, today) as { cnt: number };
    const ovCnt = db.prepare('SELECT COUNT(*) AS cnt FROM attendance WHERE site_id = ? AND is_supervisor_override = 1').get(s.id) as { cnt: number };
    const note = noteBySite.get(s.id);
    return {
      ...s,
      supervisorCount: supCountBySite.get(s.id) ?? s.supervisorCount ?? 0,
      pendingPunches: Number(pCnt.cnt),
      todayPresent: Number(tCnt.cnt),
      overrideCount: Number(ovCnt.cnt),
      forkliftsRunning: note ? note.forklifts_running : s.forkliftCount,
    };
  });

  const currentPhase =
    OPERATING_CALENDAR_PHASES.find((p) => dayOfMonth >= p.startDay && dayOfMonth <= p.endDay) ??
    OPERATING_CALENDAR_PHASES[OPERATING_CALENDAR_PHASES.length - 1];

  return NextResponse.json({
    today,
    month,
    kpis: {
      totalSites: sites.length,
      activeOperators: Number(activeOps.cnt),
      activeSupervisors: Number(activeSups.cnt),
      exitedEmployees: Number(exitedRow.cnt),
      age58PlusCount: Number(age58Row.cnt),
      pendingPunches: Number(pendingRow.cnt),
      outsideGeofencePending: Number(outsideRow.cnt),
      supervisorOverrides: Number(overridesRow.cnt),
      totalForklifts,
      runningForklifts,
      pendingAdvancesTotal,
      anomalyErrors: anomalies.filter((a) => a.severity === 'error').length,
      anomalyWarnings: anomalies.filter((a) => a.severity === 'warning').length,
    },
    currentPhase,
    sites: siteStats,
  });
}
