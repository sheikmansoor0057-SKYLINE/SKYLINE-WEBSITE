import React from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';

export default async function OperatorLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect('/login');
  if (session.role !== 'operator') {
    redirect(session.role === 'admin' ? '/admin' : '/supervisor');
  }

  return (
    <AppShell
      user={session}
      title="Skyline Operator"
      subtitle="Attendance Punch • హాజరు నమోదు"
    >
      {children}
    </AppShell>
  );
}
