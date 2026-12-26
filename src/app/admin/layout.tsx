import React from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect('/login');
  if (session.role !== 'admin') {
    redirect(session.role === 'supervisor' ? '/supervisor' : '/operator');
  }

  return (
    <AppShell
      user={session}
      title="Skyline Agency Ops"
      subtitle="Chairman Control Tower • Mansoor Sheik"
    >
      {children}
    </AppShell>
  );
}
