# Skyline Agency Ops

Mobile-first, role-based, PWA-ready manpower operations platform for **7 industrial client sites (168 operators, 6 supervisors)**.

## Tech Stack
- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS
- **Backend & Storage**: Next.js API Route Handlers + Node.js built-in SQLite (`node:sqlite`, WAL mode) + local disk selfie storage (`data/uploads/selfies/`)
- **Auth & Security**: `crypto.scrypt` salted password hashing, HMAC-SHA256 signed `HttpOnly` session cookies, strict server-side RBAC on every route & API endpoint. No passwords or secrets are ever embedded in client code.
- **Exports**: SheetJS (`xlsx`) for `.xlsx`, RFC-4180 `.csv`, and exact 11-field `#~#` delimited **EPF ECR `.txt`**
- **PWA**: `manifest.webmanifest`, Service Worker (`public/sw.js`), offline fallback screen, and localStorage offline punch queue

## Pre-Seeded Sites & Data
Automatically seeded on first startup into `data/skyline.db`:

| Site | Operators | Supervisors | Forklifts | Billing Cycle |
| --- | ---: | ---: | ---: | --- |
| **KSH** | 76 | 2 | 26 | 1st – End (Standard) |
| **Anatatech** | 36 | 1 | 14 | 16th – 15th (Separate) |
| **Hyundai Mobis** | 24 | 2 | 10 | 1st – End (Standard) |
| **JMTI** | 18 | 0 | 6 | 1st – End (Standard) |
| **Sungwoo** | 9 | 1 (shared w/ Tafe) | 4 | 1st – End (Standard) |
| **Tafe** | 3 | 1 (shared w/ Sungwoo) | 2 | 1st – End (Standard) |
| **DAS** | 2 | 0 | 1 | 1st – End (Standard) |

Total: **168 active/exited operators + 6 supervisors**. Also pre-seeded with realistic attendance (including pending punches, outside-geofence warnings, supervisor overrides, >26-shift incentive examples), shift notes, advances, billing tracker statuses, 2 Age-58+ employees (`EPS = 0`), 2 exited employees (`Reason Code 2`), and intentional PF/ESI anomalies for immediate testing of the Exception & Anomaly Report.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser (or via your local network IP / HTTPS tunnel on Android/iPhone to test live camera selfie & GPS geofencing).

### Quick Demo Access
On the login page, use **Quick Demo Access** (backed by server-side `/api/auth/demo-login` — zero passwords in frontend source) to test:
- **Sheik Mansoor** — Owner / Admin (all 7 sites)
- **Ramesh Reddy** — Supervisor (KSH)
- **Srinivas Rao** — Shared Supervisor (Sungwoo + Tafe)
- **Venkatesh K** — Operator (KSH)

To disable quick demo access in production, set `ALLOW_DEMO_LOGIN=false` and configure `SESSION_SECRET` + `SKYLINE_SEED_PASSWORD` environment variables.

## Statutory Rules Implemented
- **Dual-Cycle Separation**:
  - **Standard Cycle**: 1st – 30th/31st (6 sites)
  - **Anatatech Cycle**: 16th prev month – 15th current month (Anatatech only)
- **Paid Days Cap**: Default 26 paid days; excess approved regular shifts auto-bucketed into **Incentive Days**
- **EPF / EPS / EDLI**: Wage ceiling **₹25,000**; `EE = 12%`, `EPS = 8.33%` (`0` when `isAge58Plus = true`), `ER Diff = EE - EPS`
- **ESI**: `EE = 0.75%`, `ER = 3.25%` (when `esiApplicable = true`)
- **EPF ECR `.txt`**: Exact 11-field `#~#` delimited format:
  `UAN#~#Member Name#~#Gross Wages#~#EPF Wages#~#EPS Wages#~#EDLI Wages#~#EE Share#~#EPS Share#~#ER Share#~#NCP Days#~#Refund`
- **Plain-Text KYC Storage**: UAN, ESI No, Aadhaar, PAN, Mobile, and Bank Account No are stored strictly as `TEXT` so leading zeros are never stripped.

## Production Cloud Upgrade Path (Optional)
To deploy on multi-instance hosting (e.g., Vercel + Supabase or Firebase):
1. Replace SQLite queries in `src/lib/db.ts` and `src/app/api/**` with Supabase Postgres / Firebase Firestore tables matching the exact schema in `src/lib/db.ts`.
2. Replace local selfie writes in `src/app/api/attendance/route.ts` and `/api/selfies/[filename]` with Supabase Storage / Firebase Storage signed private URLs.
3. Replace `/api/auth/*` with Supabase Auth / Firebase Auth JWT claims, retaining the exact `role` (`admin` / `supervisor` / `operator`) and `site_ids` Row-Level Security policies.
