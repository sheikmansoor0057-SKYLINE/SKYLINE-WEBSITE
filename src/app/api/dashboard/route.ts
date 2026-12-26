import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import {
  dbGetAdvances,
  dbGetAllDeductions,
  dbGetAttendance,
  dbGetEmployees,
  dbGetShiftNotes,
  dbGetSites,
} from '@/lib/store';
import { buildComplianceAnomalies } from '@/lib/compliance';
import { getCurrentMonth, getTodayDate, OPERATING_CALENDAR_PHASES } from '@/lib/cycles';

export async function GET() {
  const auth = await requireRole(['admin']);
  if ('error' in auth) return auth.error;

  const today = getTodayDate();
  const month = getCurrentMonth();
  const dayOfMonth = Number(today.slice(8, 10));

  const [sites, employees, attendance, shiftNotes, advances, deductions] = await Promise.all([
    dbGetSites(true),
    dbGetEmployees(),
    dbGetAttendance({ limit: 2000 }),
    dbGetShiftNotes(),
    dbGetAdvances(),
    dbGetAllDeductions(),
  ]);

  const activeOperators = employees.filter((e) => e.role === 'operator' && e.status === 'Active').length;
  const activeSupervisors = employees.filter((e) => e.role === 'supervisor' && e.status === 'Active').length;
  const exitedEmployees = employees.filter((e) => e.status === 'Exited').length;
  const age58PlusCount = employees.filter((e) => e.isAge58Plus).length;

  const pendingPunches = attendance.filter((a) => a.status === 'pending').length;
  const outsideGeofencePending = attendance.filter((a) => a.status === 'pending' && a.geofenceStatus === 'outside').length;
  const supervisorOverrides = attendance.filter((a) => a.isSupervisorOverride).length;

  const advTotal = advances.filter((a) => a.status === 'Approved').reduce((s, a) => s + a.amount, 0);
  const dedTotal = deductions.reduce((s, d) => s + d.advanceDeduction, 0);
  const pendingAdvancesTotal = Math.max(0, advTotal - dedTotal);

  const noteBySite = new Map<string, { forkliftsRunning: number; forkliftsTotal: number }>();
  for (const n of shiftNotes) {
    if (!noteBySite.has(n.siteId)) {
      noteBySite.set(n.siteId, { forkliftsRunning: n.forkliftsRunning, forkliftsTotal: n.forkliftsTotal });
    }
  }

  const totalForklifts = sites.reduce((s, x) => s + x.forkliftCount, 0);
  const runningForklifts = sites.reduce((s, x) => {
    const n = noteBySite.get(x.id);
    return s + (n ? n.forkliftsRunning : x.forkliftCount);
  }, 0);

  const siteNameMap = new Map(sites.map((s) => [s.id, s.name]));
  const anomalies = buildComplianceAnomalies(employees, siteNameMap, attendance, month);

  const siteStats = sites.map((s) => {
    const pCnt = attendance.filter((a) => a.siteId === s.id && a.status === 'pending').length;
    const tCnt = attendance.filter((a) => a.siteId === s.id && a.shiftDate === today && a.status !== 'rejected').length;
    const ovCnt = attendance.filter((a) => a.siteId === s.id && a.isSupervisorOverride).length;
    const note = noteBySite.get(s.id);
    return {
      ...s,
      pendingPunches: pCnt,
      todayPresent: tCnt,
      overrideCount: ovCnt,
      forkliftsRunning: note ? note.forkliftsRunning : s.forkliftCount,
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
      activeOperators,
      activeSupervisors,
      exitedEmployees,
      age58PlusCount,
      pendingPunches,
      outsideGeofencePending,
      supervisorOverrides,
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
