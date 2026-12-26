# Deploying Skyline Agency Ops (Vercel + Supabase HTTPS)

Why HTTPS? Android Chrome and iPhone Safari **require `https://`** for live camera selfies (`getUserMedia`) and GPS geofencing.

## 1. Environment Variables
Set these in **`.env.local`** (local Supabase testing) AND in **Vercel → Project Settings → Environment Variables**:

```env
NEXT_PUBLIC_SUPABASE_URL=https://dyrzglbzeewbbshqcflp.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<from Supabase Dashboard -> Project Settings -> API -> service_role>
SUPABASE_SELFIE_BUCKET=skyline-selfies
SESSION_SECRET=<generate a 32+ char random string>
ALLOW_DEMO_LOGIN=false
```

> **Security:** Never commit `.env.local` and never expose `SUPABASE_SERVICE_ROLE_KEY` as `NEXT_PUBLIC_*`.

## 2. Backend Auto-Switch
- When `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are set, the app automatically uses **Supabase Postgres (`public.*`, RLS enabled)** + **Private Storage (`skyline-selfies`)**.
- Without those env vars (offline/local laptop dev), it falls back cleanly to local SQLite (`data/skyline.db`).

## 3. Initial Admin Password Setup (Supabase)
The 8 real login accounts (`Mansoor Sheik` + 7 supervisors) are already created in `public.users` with locked `password_hash = 'LOCKED_SET_PASSWORD'`. Before setting `ALLOW_DEMO_LOGIN=false`:
1. Temporarily leave `ALLOW_DEMO_LOGIN=true` on first deploy.
2. Sign in as **Mansoor Sheik** via Quick Demo Access.
3. Open **Users & Access → Reassign / Reset** and set strong real passwords for **Mansoor Sheik** and all **7 Supervisors**.
4. Switch `ALLOW_DEMO_LOGIN=false` in Vercel and redeploy.

## 4. Deploy on Vercel
1. Go to https://vercel.com/new and import **`sheikmansoor0057-SKYLINE/SKYLINE-WEBSITE`**.
2. Framework Preset: **Next.js** (auto-detected).
3. Add the 5 environment variables from Step 1.
4. Click **Deploy** — Vercel gives you a live `https://...vercel.app` URL ready to install on Android/iPhone via **"Add to Home Screen"**.
