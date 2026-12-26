import type { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import { getCycleDateRange, getCurrentMonth, getTodayDate } from './cycles';

function hashPasswordSeed(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function deterministicRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const FIRST_NAMES = [
  'Venkatesh', 'Ramesh', 'Suresh', 'Naresh', 'Mahesh', 'Kiran', 'Prakash', 'Rajesh',
  'Subramanyam', 'Narayana', 'Balaji', 'Harish', 'Ganesh', 'Dinesh', 'Murali', 'Mohan',
  'Ravi', 'Srinivas', 'Ashok', 'Vijay', 'Anil', 'Sunil', 'Satish', 'Prasad',
  'Shankar', 'Nagendra', 'Govind', 'Chandra', 'Madhav', 'Raghava', 'Krishnamurthy', 'Siva',
  'Tharun', 'Pavan', 'Vamsi', 'Nikhil', 'Babu', 'Imran', 'Salman', 'Farooq',
  'Yusuf', 'Rafi', 'Karthik', 'Arjun', 'Manoj', 'Deepak', 'Santosh', 'Bhaskar',
];

const LAST_INITIALS = ['K', 'R', 'M', 'N', 'P', 'S', 'V', 'B', 'G', 'T', 'D', 'Reddy', 'Rao', 'Naidu', 'Babu', 'Shaik'];

const PLACES = ['Sri City', 'Tada', 'Gummidipoondi', 'Sullurpeta', 'Nellore', 'Naidupeta', 'Tirupati', 'Kavarapettai'];

const IFSC_CODES = ['SBIN0001234', 'HDFC0002418', 'ICIC0000912', 'CNRB0003105', 'UBIN0554321'];

const ADVANCE_REASONS = [
  'Medical emergency',
  'Festival advance',
  'Family function',
  'Bike repair',
  'House rent deposit',
  'Children school fees',
];

export function seedIfNeeded(db: DatabaseSync) {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM sites').get() as { cnt: number };
  if (existing.cnt > 0) return;

  const rand = deterministicRand(20261225);
  const nowIso = new Date().toISOString();
  const currentMonth = getCurrentMonth();
  const today = getTodayDate();

  // Default statutory settings
  const insertSetting = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
  insertSetting.run('epf_wage_ceiling', '25000');
  insertSetting.run('default_paid_days_cap', '26');
  insertSetting.run('company_name', 'Skyline Agency Ops');
  insertSetting.run('owner_name', 'Mansoor Sheik');

  // 1. Pre-seed 7 Industrial Client Sites (exact counts & billing cycles)
  const sites = [
    {
      id: 'ksh',
      code: 'KSH',
      name: 'KSH',
      billingCycle: 'standard',
      forkliftCount: 26,
      lat: 13.5535,
      lon: 80.0241,
      radius: 450,
      address: 'KSH Logistics Park, Sri City SEZ, Tirupati Dist',
      contact: 'Logistics Head - KSH',
      opCount: 76,
    },
    {
      id: 'anatatech',
      code: 'ANA',
      name: 'Anatatech',
      billingCycle: 'anatatech',
      forkliftCount: 14,
      lat: 13.5412,
      lon: 80.0118,
      radius: 400,
      address: 'Anatatech Industrial Campus, Sri City',
      contact: 'Plant Admin - Anatatech',
      opCount: 36, // 35+ operators
    },
    {
      id: 'hyundai-mobis',
      code: 'MOB',
      name: 'Hyundai Mobis',
      billingCycle: 'standard',
      forkliftCount: 10,
      lat: 13.5284,
      lon: 79.9985,
      radius: 450,
      address: 'Hyundai Mobis Module Plant, Sri City',
      contact: 'Operations Manager - Mobis',
      opCount: 24,
    },
    {
      id: 'jmti',
      code: 'JMT',
      name: 'JMTI',
      billingCycle: 'standard',
      forkliftCount: 6,
      lat: 13.4892,
      lon: 80.0423,
      radius: 350,
      address: 'JMTI Manufacturing Hub, Tada',
      contact: 'Shift Coordinator - JMTI',
      opCount: 18,
    },
    {
      id: 'sungwoo',
      code: 'SWO',
      name: 'Sungwoo Hitech',
      billingCycle: 'standard',
      forkliftCount: 4,
      lat: 13.4628,
      lon: 80.0681,
      radius: 350,
      address: 'Sungwoo Hitech Warehouse, Gummidipoondi',
      contact: 'Warehouse Lead - Sungwoo Hitech',
      opCount: 9,
    },
    {
      id: 'tafe',
      code: 'TAF',
      name: 'TAFE',
      billingCycle: 'standard',
      forkliftCount: 2,
      lat: 13.4651,
      lon: 80.0724,
      radius: 350,
      address: 'TAFE Tractors Parts Yard, Gummidipoondi',
      contact: 'Yard Supervisor - TAFE',
      opCount: 3,
    },
    {
      id: 'das',
      code: 'DAS',
      name: 'DAS',
      billingCycle: 'standard',
      forkliftCount: 1,
      lat: 13.5015,
      lon: 80.0312,
      radius: 300,
      address: 'DAS Industrial Supplies, Tada',
      contact: 'Stores Officer - DAS',
      opCount: 2,
    },
  ];

  const insertSite = db.prepare(`
    INSERT INTO sites (id, code, name, billing_cycle, forklift_count, latitude, longitude, radius_meters, address, client_contact)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const s of sites) {
    insertSite.run(s.id, s.code, s.name, s.billingCycle, s.forkliftCount, s.lat, s.lon, s.radius, s.address, s.contact);
  }

  // 2. Pre-seed 6 Supervisors + 168 Operators (174 total employees)
  const insertEmp = db.prepare(`
    INSERT INTO employees (
      id, emp_code, full_name, role, site_id, joining_date, status, last_working_day, exit_reason_code,
      uan, esi_no, aadhaar, pan, mobile, bank_account_no, ifsc, place,
      monthly_basic_da, monthly_hra, daily_rate, ot_rate, paid_days_cap,
      pf_applicable, esi_applicable, is_age_58_plus, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const supervisorDefs = [
    { id: 'emp-sup-1', code: 'SKY-SUP-01', name: 'Imran Basha', siteId: 'sungwoo', mobile: '9000000003', siteIds: ['sungwoo', 'tafe'] },
    { id: 'emp-sup-2', code: 'SKY-SUP-02', name: 'Abdul Jeelan', siteId: 'ksh', mobile: '9000000002', siteIds: ['ksh', 'jmti', 'das'] },
    { id: 'emp-sup-3', code: 'SKY-SUP-03', name: 'Murali', siteId: 'ksh', mobile: '9848000103', siteIds: ['ksh', 'jmti'] },
    { id: 'emp-sup-4', code: 'SKY-SUP-04', name: 'M Pavan Kumar', siteId: 'hyundai-mobis', mobile: '9848000104', siteIds: ['hyundai-mobis'] },
    { id: 'emp-sup-5', code: 'SKY-SUP-05', name: 'B Mahesh', siteId: 'hyundai-mobis', mobile: '9848000105', siteIds: ['hyundai-mobis'] },
    { id: 'emp-sup-6', code: 'SKY-SUP-06', name: 'Umesh', siteId: 'hyundai-mobis', mobile: '9848000106', siteIds: ['hyundai-mobis'] },
    { id: 'emp-sup-7', code: 'SKY-SUP-07', name: 'Ashok', siteId: 'anatatech', mobile: '9000000004', siteIds: ['anatatech'] },
  ];

  let empSeq = 1;
  for (const sup of supervisorDefs) {
    // Leading zeros preserved as plain TEXT
    const uan = `0010900${String(10000 + empSeq).padStart(5, '0')}`;
    const esi = `5200100${String(100000000 + empSeq).padStart(9, '0')}`;
    const aadhaar = `45128901${String(1000 + empSeq).padStart(4, '0')}`;
    const pan = `ABCPS${String(1000 + empSeq).slice(-4)}K`;
    const bankAcc = `0045012000${String(100 + empSeq).padStart(4, '0')}`;
    insertEmp.run(
      sup.id,
      sup.code,
      sup.name,
      'supervisor',
      sup.siteId,
      '2022-04-01',
      'Active',
      null,
      null,
      uan,
      esi,
      aadhaar,
      pan,
      sup.mobile,
      bankAcc,
      IFSC_CODES[empSeq % IFSC_CODES.length],
      'Sri City',
      21000,
      5500,
      1020,
      160,
      26,
      1,
      0, // Supervisor gross > 21,000 so ESI not applicable
      0,
      nowIso
    );
    empSeq += 1;
  }

  const allOperators: Array<{ id: string; code: string; name: string; siteId: string; billingCycle: string; status: string }> = [];
  let opIndex = 1;

  for (const site of sites) {
    for (let i = 0; i < site.opCount; i++) {
      const id = `emp-op-${opIndex}`;
      const code = `${site.code}-${String(i + 1).padStart(3, '0')}`;
      const isPrimaryDemoOp = opIndex === 1; // First KSH operator is demo operator Venkatesh K
      const fn = isPrimaryDemoOp ? 'Venkatesh' : FIRST_NAMES[Math.floor(rand() * FIRST_NAMES.length)];
      const ln = isPrimaryDemoOp ? 'K' : LAST_INITIALS[Math.floor(rand() * LAST_INITIALS.length)];
      const fullName = `${fn} ${ln}`;

      // Leading zeros deliberately preserved in UAN & Bank Account Number
      let uan = (opIndex % 5 === 0 ? '00' : '10') + String(1400000000 + opIndex).padStart(10, '0');
      let esiNo = '52' + String(100000000000000 + opIndex).padStart(15, '0');
      const aadhaar = '62' + String(1000000000 + opIndex).padStart(10, '0');
      const pan = `BKOPM${String(2000 + opIndex).slice(-4)}R`;
      const mobile = isPrimaryDemoOp ? '9000000005' : `98${String(48000000 + opIndex).slice(-8)}`;
      const bankAcc = `00780100${String(100000 + opIndex).padStart(6, '0')}`;
      const ifsc = IFSC_CODES[opIndex % IFSC_CODES.length];
      const place = PLACES[opIndex % PLACES.length];

      // Realistic salary variations
      const basicBase = site.id === 'ksh' ? 14500 : site.id === 'anatatech' ? 15200 : site.id === 'hyundai-mobis' ? 15800 : 13800;
      const monthlyBasicDa = basicBase + (opIndex % 4) * 500;
      const monthlyHra = 2800 + (opIndex % 3) * 400;
      const dailyRate = Math.round((monthlyBasicDa + monthlyHra) / 26);
      const otRate = Math.round(dailyRate / 6);

      // Edge cases for immediate verification of compliance rules & anomaly report
      let status: 'Active' | 'Exited' = 'Active';
      let lastWorkingDay: string | null = null;
      let exitReasonCode: string | null = null;
      let isAge58Plus = 0;

      if (opIndex === 14 || opIndex === 89) {
        isAge58Plus = 1; // EPS must be 0 in payroll & ECR!
      }
      if (opIndex === 28 || opIndex === 104) {
        status = 'Exited';
        lastWorkingDay = `${currentMonth}-01`;
        exitReasonCode = '2'; // Left Service
      }
      if (opIndex === 32) {
        uan = ''; // Triggers Missing UAN error
      }
      if (opIndex === 47) {
        esiNo = ''; // Triggers Missing ESI error
      }
      if (opIndex === 63) {
        uan = `10${String(1400000000 + 1).padStart(10, '0')}`; // Triggers Duplicate UAN check (matches emp-op-1)
      }

      insertEmp.run(
        id,
        code,
        fullName,
        'operator',
        site.id,
        `202${1 + (opIndex % 4)}-${String(1 + (opIndex % 12)).padStart(2, '0')}-${String(1 + (opIndex % 25)).padStart(2, '0')}`,
        status,
        lastWorkingDay,
        exitReasonCode,
        uan,
        esiNo,
        aadhaar,
        pan,
        mobile,
        bankAcc,
        ifsc,
        place,
        monthlyBasicDa,
        monthlyHra,
        dailyRate,
        otRate,
        26,
        1,
        1,
        isAge58Plus,
        nowIso
      );

      allOperators.push({ id, code, name: fullName, siteId: site.id, billingCycle: site.billingCycle, status });
      opIndex += 1;
    }
  }

  // 3. Pre-seed User Login Accounts (server-side scrypt hashes only — zero plaintext passwords stored)
  const defaultSeedPwd = process.env.SKYLINE_SEED_PASSWORD || crypto.randomBytes(18).toString('base64url');
  const pwdHash = hashPasswordSeed(defaultSeedPwd);
  const insertUser = db.prepare(`
    INSERT INTO users (id, employee_id, name, mobile, password_hash, role, site_ids_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Admin: Mansoor Sheik (all 7 sites)
  insertUser.run(
    'user-admin',
    null,
    'Mansoor Sheik',
    '9000000001',
    pwdHash,
    'admin',
    JSON.stringify(sites.map((s) => s.id)),
    nowIso
  );

  // All 6 Supervisors
  for (const sup of supervisorDefs) {
    insertUser.run(
      `user-${sup.id}`,
      sup.id,
      sup.name,
      sup.mobile,
      pwdHash,
      'supervisor',
      JSON.stringify(sup.siteIds),
      nowIso
    );
  }

  // Primary demo operator + first 15 operators can also log in via standard auth
  insertUser.run(
    'user-op-1',
    'emp-op-1',
    'Venkatesh K',
    '9000000005',
    pwdHash,
    'operator',
    JSON.stringify(['ksh']),
    nowIso
  );

  // 4. Pre-seed realistic Attendance for current month (both Standard & Anatatech cycles!)
  const insertAtt = db.prepare(`
    INSERT INTO attendance (
      id, employee_id, site_id, shift_date, shift_code, ot_hours, punched_at,
      latitude, longitude, distance_meters, geofence_status, selfie_filename,
      status, approved_by, approved_at, rejection_reason,
      is_supervisor_override, override_reason, created_by, offline_queued
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const siteCoords = new Map(sites.map((s) => [s.id, s]));
  const shifts: Array<'A' | 'B' | 'C'> = ['A', 'B', 'C'];
  const stdRange = getCycleDateRange(currentMonth, 'standard');
  const anaRange = getCycleDateRange(currentMonth, 'anatatech');

  let attCounter = 1;
  const maxDayOfToday = Number(today.slice(8, 10));

  const dateListBetween = (start: string, end: string): string[] => {
    const out: string[] = [];
    const cur = new Date(`${start}T00:00:00Z`);
    const last = new Date(`${end}T00:00:00Z`);
    while (cur <= last) {
      out.push(cur.toISOString().slice(0, 10));
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
    return out;
  };

  const stdDates = dateListBetween(stdRange.periodStart, today < stdRange.periodEnd ? today : stdRange.periodEnd);
  const anaDates = dateListBetween(anaRange.periodStart, today < anaRange.periodEnd ? today : anaRange.periodEnd);

  // Seed inside a transaction for fast startup
  db.exec('BEGIN TRANSACTION;');
  try {
    // Seed regular approved shifts + OT + pending punches for operators
    for (let oi = 0; oi < allOperators.length; oi++) {
      const op = allOperators[oi];
      if (op.status === 'Exited') continue; // Zero-day exited employee for ESIC Reason Code 2

      const site = siteCoords.get(op.siteId)!;
      const dates = op.billingCycle === 'anatatech' ? anaDates : stdDates;
      const forceHighShifts = oi < 6; // First 6 KSH operators exceed 26 shifts (demonstrates Incentive Days!)

      for (let di = 0; di < dates.length; di++) {
        const dStr = dates[di];
        const isToday = dStr === today;
        const isYesterday = di === dates.length - 2;

        // If today, leave ~18 punches as "pending" across sites for supervisor approval demo
        const shouldBePending = isToday && oi % 8 < 2;
        if (!forceHighShifts && !isToday && rand() < 0.09) continue; // realistic occasional absence / NCP days

        const shiftCode = shifts[(oi + di) % 3];
        const latOffset = (rand() - 0.5) * 0.002;
        const lonOffset = (rand() - 0.5) * 0.002;
        const isOutside = shouldBePending && oi % 16 === 1;
        const isOverride = isYesterday && oi % 19 === 3;

        const punchLat = isOverride ? null : site.lat + (isOutside ? 0.0085 : latOffset);
        const punchLon = isOverride ? null : site.lon + (isOutside ? 0.0085 : lonOffset);
        const dist = isOverride ? null : isOutside ? 920 : Math.round(45 + rand() * 190);
        const geoStatus = isOverride ? 'override' : isOutside ? 'outside' : 'inside';

        insertAtt.run(
          `att-${attCounter++}`,
          op.id,
          op.siteId,
          dStr,
          shiftCode,
          0,
          `${dStr}T0${6 + (di % 3)}:${String(10 + (oi % 45)).padStart(2, '0')}:00.000Z`,
          punchLat,
          punchLon,
          dist,
          geoStatus,
          null,
          shouldBePending ? 'pending' : 'approved',
          shouldBePending ? null : 'user-admin',
          shouldBePending ? null : `${dStr}T10:30:00.000Z`,
          null,
          isOverride ? 1 : 0,
          isOverride ? (oi % 2 === 0 ? 'Low Battery' : 'No Network') : null,
          isOverride ? 'emp-sup-2' : op.id,
          0
        );

        // Occasional OT punch
        if ((oi % 5 === 0 && di % 6 === 2) || (forceHighShifts && di % 4 === 1)) {
          insertAtt.run(
            `att-${attCounter++}`,
            op.id,
            op.siteId,
            dStr,
            'OT',
            4 + (oi % 2) * 4,
            `${dStr}T18:15:00.000Z`,
            site.lat + latOffset,
            site.lon + lonOffset,
            Math.round(50 + rand() * 150),
            'inside',
            null,
            isToday ? 'pending' : 'approved',
            isToday ? null : 'user-admin',
            isToday ? null : `${dStr}T22:00:00.000Z`,
            null,
            0,
            null,
            op.id,
            0
          );
        }
      }

      // Ensure first 4 KSH ops have 28 shifts (26 Paid + 2 Incentive) even early in month
      if (forceHighShifts && maxDayOfToday < 28) {
        const extraNeeded = 28 - dates.length;
        for (let k = 0; k < Math.max(0, extraNeeded); k++) {
          const syntheticDay = String(Math.min(30, dates.length + 1 + k)).padStart(2, '0');
          const dStr = `${currentMonth}-${syntheticDay}`;
          insertAtt.run(
            `att-${attCounter++}`,
            op.id,
            op.siteId,
            dStr,
            shifts[k % 3],
            0,
            `${dStr}T06:15:00.000Z`,
            site.lat,
            site.lon,
            85,
            'inside',
            null,
            'approved',
            'user-admin',
            `${dStr}T11:00:00.000Z`,
            null,
            0,
            null,
            op.id,
            0
          );
        }
      }
    }

    // Intentional Multi-Site Attendance anomaly for emp-op-12 (logged at both KSH & JMTI in same month!)
    const jmtiSite = siteCoords.get('jmti')!;
    insertAtt.run(
      `att-${attCounter++}`,
      'emp-op-12',
      'jmti',
      today,
      'B',
      0,
      `${today}T14:10:00.000Z`,
      jmtiSite.lat,
      jmtiSite.lon,
      110,
      'inside',
      null,
      'pending',
      null,
      null,
      null,
      1,
      'Reliever Transfer',
      'emp-sup-2',
      0
    );

    // 5. Seed Shift Notes (forklifts running vs total, breakdowns, relievers)
    const insertNote = db.prepare(`
      INSERT INTO shift_notes (
        id, site_id, note_date, shift_code, forklifts_running, forklifts_total,
        breakdowns, relievers, general_notes, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertNote.run(
      'note-1',
      'ksh',
      today,
      'A',
      24,
      26,
      'FL-07 hydraulic hose leak; FL-19 scheduled battery swap',
      '2 relievers deployed from standby pool',
      'Morning dispatch smooth across Bay 1–4. Client requested 2 extra OT operators for evening container unload.',
      'user-emp-sup-2',
      nowIso
    );
    insertNote.run(
      'note-2',
      'hyundai-mobis',
      today,
      'A',
      10,
      10,
      'None',
      'None needed',
      'All 10 forklifts operational. Safety briefing completed.',
      'user-emp-sup-4',
      nowIso
    );
    insertNote.run(
      'note-3',
      'anatatech',
      today,
      'B',
      13,
      14,
      'FL-04 tyre puncture reported at Dock 2',
      '1 reliever from Shift A extended OT',
      'Vendor mechanic arriving tomorrow morning.',
      'user-emp-sup-7',
      nowIso
    );

    // 6. Seed Advances (Cash, UPI, Bank)
    const insertAdv = db.prepare(`
      INSERT INTO advances (id, employee_id, site_id, advance_date, amount, reason, mode, approved_by, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const advModes: Array<'Cash' | 'UPI' | 'Bank'> = ['Cash', 'UPI', 'Bank'];
    const advTargets = [1, 2, 3, 5, 8, 12, 19, 25, 41, 55, 78, 84, 96, 114, 128, 145, 160];
    advTargets.forEach((opIdx, i) => {
      const op = allOperators[opIdx - 1];
      if (!op) return;
      const amt = [1500, 2000, 2500, 3000, 4000, 5000][i % 6];
      insertAdv.run(
        `adv-${i + 1}`,
        op.id,
        op.siteId,
        `${currentMonth}-${String(Math.max(1, Math.min(20, 2 + i))).padStart(2, '0')}`,
        amt,
        ADVANCE_REASONS[i % ADVANCE_REASONS.length],
        advModes[i % 3],
        'Mansoor Sheik',
        i === 15 ? 'Pending' : 'Approved',
        nowIso
      );
    });

    // Seed sample EMI deductions on payroll for demo
    const insertDed = db.prepare(`
      INSERT INTO payroll_deductions (id, employee_id, month, cycle, advance_deduction, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertDed.run('ded-1', 'emp-op-1', currentMonth, 'standard', 1000, nowIso);
    insertDed.run('ded-2', 'emp-op-2', currentMonth, 'standard', 1500, nowIso);
    insertDed.run('ded-3', 'emp-op-78', currentMonth, 'anatatech', 1000, nowIso);

    // 7. Seed Billing & Compliance Status Tracker for all 7 sites
    const insertBill = db.prepare(`
      INSERT INTO billing_status (
        id, site_id, month, attendance_locked, invoice_submitted, payment_received,
        payroll_released, pf_filed, esi_filed, invoice_number, invoice_amount, notes, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const billTemplates: Record<string, { lock: string; inv: string; pay: string; payr: string; pf: string; esi: string; amt: number }> = {
      ksh: { lock: 'Done', inv: 'Done', pay: 'In Progress', payr: 'In Progress', pf: 'Pending', esi: 'Pending', amt: 1580000 },
      anatatech: { lock: 'In Progress', inv: 'Pending', pay: 'Pending', payr: 'Pending', pf: 'Pending', esi: 'Pending', amt: 745000 },
      'hyundai-mobis': { lock: 'Done', inv: 'Done', pay: 'Done', payr: 'Done', pf: 'In Progress', esi: 'Pending', amt: 528000 },
      jmti: { lock: 'Done', inv: 'In Progress', pay: 'Pending', payr: 'Pending', pf: 'Pending', esi: 'Pending', amt: 372000 },
      sungwoo: { lock: 'Done', inv: 'Done', pay: 'Pending', payr: 'In Progress', pf: 'Pending', esi: 'Pending', amt: 186000 },
      tafe: { lock: 'Done', inv: 'Done', pay: 'Done', payr: 'Done', pf: 'Done', esi: 'Done', amt: 64000 },
      das: { lock: 'In Progress', inv: 'Pending', pay: 'Pending', payr: 'Pending', pf: 'Pending', esi: 'Pending', amt: 42000 },
    };

    for (const s of sites) {
      const b = billTemplates[s.id];
      insertBill.run(
        `bill-${s.id}-${currentMonth}`,
        s.id,
        currentMonth,
        b.lock,
        b.inv,
        b.pay,
        b.payr,
        b.pf,
        b.esi,
        b.inv === 'Done' ? `SKY/${currentMonth.replace('-', '')}/${s.code}` : '',
        b.amt,
        s.billingCycle === 'anatatech' ? '16th–15th Cycle' : '1st–End Standard Cycle',
        nowIso
      );
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
