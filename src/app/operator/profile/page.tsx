'use client';

import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/Badge';
import { formatINR, formatShortDate } from '@/lib/client-utils';
import type { OperatorProfileDTO } from '@/lib/types';

export default function OperatorProfilePage() {
  const [profile, setProfile] = useState<OperatorProfileDTO | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/employees')
      .then((r) => r.json())
      .then((d) => setProfile(d.profile ?? null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <p className="text-xs text-slate-500 py-8 text-center">Loading profile...</p>;
  }
  if (!profile) {
    return <p className="text-xs text-slate-500 py-8 text-center">Profile not found.</p>;
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-slate-900 text-white p-5">
        <p className="text-xs font-bold text-amber-400">{profile.empCode}</p>
        <h2 className="text-xl font-black mt-0.5">{profile.fullName}</h2>
        <p className="text-xs text-slate-300 mt-0.5">
          Forklift Operator • {profile.siteName}
        </p>
        <div className="mt-3 flex gap-2">
          <Badge tone={profile.status === 'Active' ? 'green' : 'red'}>{profile.status}</Badge>
          <Badge tone="blue">
            {profile.billingCycle === 'anatatech' ? '16th–15th Cycle' : '1st–End Cycle'}
          </Badge>
        </div>
      </div>

      <section className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
          Work Details
        </h3>
        <Field label="Assigned Site" value={profile.siteName} />
        <Field label="Joining Date" value={formatShortDate(profile.joiningDate)} />
        <Field label="Mobile" value={profile.mobile} />
        <Field label="Location / Place" value={profile.place} />
        <Field label="Daily / Shift Rate" value={formatINR(profile.dailyRate)} />
        <Field label="OT Hourly Rate" value={`${formatINR(profile.otRate)}/hr`} />
      </section>

      <section className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
        <div className="flex items-center gap-1.5 text-emerald-700 text-xs font-extrabold uppercase tracking-wider">
          <ShieldCheck className="h-4 w-4" /> My KYC & Compliance (Masked)
        </div>
        <Field label="UAN (PF)" value={profile.pfApplicable ? profile.uanMasked : 'Not Applicable'} />
        <Field label="ESI Number" value={profile.esiApplicable ? profile.esiMasked : 'Not Applicable'} />
        <Field label="Bank Account" value={profile.bankMasked} />
        <Field label="IFSC Code" value={profile.ifsc} />
        <p className="text-[11px] text-slate-500 pt-1">
          For privacy protection, you can only view your own records. Contact Chairman (Mansoor Sheik) for KYC corrections.
        </p>
      </section>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-0">
      <span className="text-slate-500 font-medium">{label}</span>
      <span className="font-bold text-slate-900 tabular-nums">{value}</span>
    </div>
  );
}
