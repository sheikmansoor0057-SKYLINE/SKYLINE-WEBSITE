import React from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';

export default async function SupervisorLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect('/login');
  if (session.role !== 'supervisor' && session.role !== 'admin') {
    redirect('/operator');
  }

  return (
    <AppShell
      user={session}
      title="Supervisor Desk"
      subtitle="Shift Approvals • Overrides • Operators"
    >
      {children}
    </AppShell>
  );
}
