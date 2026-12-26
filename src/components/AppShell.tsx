'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Clock,
  Wallet,
  Banknote,
  FileCheck2,
  CalendarClock,
  Camera,
  History,
  FileText,
  UserCheck,
  ShieldAlert,
  UserCog,
  LogOut,
  Menu,
  X,
  Search,
  Bell,
  HelpCircle,
  Plus,
  Crown,
  ChevronRight,
  ShieldCheck,
  HardHat,
} from 'lucide-react';
import type { Role, UserSession } from '@/lib/types';
import { AvatarPickerModal, UserAvatar } from './UserAvatar';

interface NavItem {
  href: string;
  label: string;
  shortLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeKey?: 'pending';
}

const ADMIN_NAV: NavItem[] = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/employees', label: 'Employees', icon: Users },
  { href: '/admin/attendance', label: 'Attendance', icon: Clock, badgeKey: 'pending' },
  { href: '/admin/advances', label: 'Advances', icon: Wallet },
  { href: '/admin/payroll', label: 'Payroll', icon: Banknote },
  { href: '/admin/compliance', label: 'PF / ESI & ECR', icon: FileCheck2 },
  { href: '/admin/billing', label: 'Billing & Calendar', icon: CalendarClock },
  { href: '/admin/users', label: 'Users & Access', icon: ShieldCheck },
];

const SUPERVISOR_NAV: NavItem[] = [
  { href: '/supervisor', label: 'Approvals', shortLabel: 'Approve', icon: UserCheck },
  { href: '/supervisor/override', label: 'Override', shortLabel: 'Override', icon: ShieldAlert },
  { href: '/supervisor/operators', label: 'Operators', shortLabel: 'Operators', icon: UserCog },
  { href: '/supervisor/payslip', label: 'My Payslip', shortLabel: 'Payslip', icon: FileText },
  { href: '/supervisor/team', label: 'My Sites', shortLabel: 'Sites', icon: Users },
];

const OPERATOR_NAV: NavItem[] = [
  { href: '/operator', label: 'Punch', shortLabel: 'Punch', icon: Camera },
  { href: '/operator/history', label: 'History', shortLabel: 'History', icon: History },
  { href: '/operator/advances', label: 'Advances', shortLabel: 'Advances', icon: Wallet },
  { href: '/operator/payslip', label: 'Payslip', shortLabel: 'Payslip', icon: FileText },
  { href: '/operator/profile', label: 'Profile', shortLabel: 'Profile', icon: Users },
];

export function AppShell({
  user,
  title,
  subtitle,
  children,
}: {
  user: UserSession;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pendingBadge, setPendingBadge] = useState<number>(0);
  const [topSearch, setTopSearch] = useState('');
  const [avatarFilename, setAvatarFilename] = useState<string | null>(user.avatarFilename ?? null);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);

  useEffect(() => {
    setAvatarFilename(user.avatarFilename ?? null);
  }, [user.avatarFilename]);

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user && 'avatarFilename' in d.user) {
          setAvatarFilename(d.user.avatarFilename ?? null);
        }
      })
      .catch(() => {});
  }, [user.userId]);

  const navItems =
    user.role === 'admin'
      ? ADMIN_NAV
      : user.role === 'supervisor'
        ? SUPERVISOR_NAV
        : OPERATOR_NAV;

  const isMobileRole = user.role === 'operator' || user.role === 'supervisor';

  useEffect(() => {
    if (user.role !== 'admin') return;
    fetch('/api/dashboard')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.kpis?.pendingPunches != null) {
          setPendingBadge(d.kpis.pendingPunches);
        }
      })
      .catch(() => {});
  }, [user.role, pathname]);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  };

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!topSearch.trim()) return;
    router.push(`/admin/employees?search=${encodeURIComponent(topSearch.trim())}`);
  };

  const isActive = (href: string) => {
    if (href === '/admin' || href === '/supervisor' || href === '/operator') {
      return pathname === href;
    }
    return pathname.startsWith(href);
  };

  const roleBadgeLabel = (role: Role) =>
    role === 'admin' ? 'Chairman' : role === 'supervisor' ? 'Supervisor' : 'Operator';

  return (
    <div className="min-h-screen flex">
      {/* Floating Frosted Sidebar for Admin (matches reference image) */}
      {!isMobileRole && (
        <aside className="hidden lg:flex lg:flex-col lg:w-[248px] lg:fixed lg:inset-y-4 lg:left-4 frost-card z-30 overflow-hidden">
          {/* Brand */}
          <div className="px-5 pt-6 pb-4">
            <Link href="/admin" className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#005EB8] to-[#E65100] text-white shadow-frost-glow">
                <HardHat className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[15px] font-bold tracking-tight text-[#005EB8] leading-tight">
                  Skyline<span className="text-[#E65100]"> Agency</span>
                </p>
                <p className="text-[11px] font-medium text-[#4f6280]">Operations Portal</p>
              </div>
            </Link>
          </div>

          {/* Nav Links */}
          <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              const showBadge = item.badgeKey === 'pending' && pendingBadge > 0;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-[13.5px] font-medium transition ${
                    active
                      ? 'bg-[#005EB8] text-white font-bold shadow-[0_6px_14px_-6px_rgba(0,94,184,0.55)]'
                      : 'text-[#425574] hover:bg-white/70 hover:text-[#005EB8]'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`h-[18px] w-[18px] shrink-0 ${
                        active ? 'text-white' : 'text-[#526787]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {showBadge && (
                    <span className="inline-flex items-center justify-center min-w-[22px] h-[20px] rounded-full bg-[#E65100] px-1.5 text-[10px] font-bold text-white shadow-sm tabular-nums">
                      {pendingBadge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Bottom Promo / Statutory Card (mirrors "Brand Your Store" card) */}
          <div className="px-3.5 pt-2 pb-3">
            <div className="frost-inner p-3.5 space-y-2.5 bg-gradient-to-br from-white/90 to-[#eef4ff]/90">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#fef3c7] text-[#f59e0b]">
                <Crown className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-navy-900">PF / ESI Filing Ready</p>
                <p className="text-[11px] text-[#6c7f9e] leading-snug mt-0.5">
                  Statutory deadline 15th. Generate ECR & ESIC pack.
                </p>
              </div>
              <Link
                href="/admin/compliance"
                className="inline-flex items-center gap-1 rounded-full bg-white border border-[#dbe6fa] px-3 py-1.5 text-[11px] font-bold text-[#2563eb] shadow-sm hover:bg-[#eff5ff] transition"
              >
                Open Pack <ChevronRight className="h-3 w-3" />
              </Link>
            </div>
          </div>

          {/* Profile Footer */}
          <div className="px-3.5 pb-4 pt-1 border-t border-white/70">
            <div className="flex items-center justify-between gap-2 pt-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <UserAvatar
                  key={avatarFilename || 'sidebar-initials'}
                  name={user.name}
                  avatarFilename={avatarFilename}
                  size="sm"
                  showCameraBadge
                  onClick={() => setAvatarModalOpen(true)}
                  title="Tap to change profile photo"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-navy-900 truncate">{user.name}</p>
                  <p className="text-[10.5px] font-medium text-[#6c7f9e]">
                    {roleBadgeLabel(user.role)}
                  </p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                title="Sign Out"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/80 border border-[#dbe6fa] text-[#526787] hover:text-[#d13349] hover:bg-[#ffe0e3]/50 transition shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Mobile slide-over drawer for Admin */}
      {!isMobileRole && drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#121d33]/30 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
          <div className="relative w-72 max-w-[85vw] m-3 frost-card flex flex-col z-10 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-4 border-b border-white/70">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#3b82f6] to-[#2563eb] text-white shadow-frost-glow">
                  <HardHat className="h-5 w-5" />
                </div>
                <span className="text-sm font-bold text-navy-900">
                  Skyline<span className="text-[#2563eb]">Ops</span>
                </span>
              </div>
              <button onClick={() => setDrawerOpen(false)} className="p-1.5 rounded-full hover:bg-white/70 text-[#526787]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center gap-3 rounded-2xl px-3.5 py-3 text-sm font-medium ${
                      active
                        ? 'bg-gradient-to-r from-[#cfe1ff] to-[#e1edff] text-[#1d4ed8] font-bold'
                        : 'text-[#526787] hover:bg-white/60'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/70">
              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 rounded-full frost-btn-primary py-2.5 text-sm font-bold"
              >
                <LogOut className="h-4 w-4" /> Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className={`flex-1 flex flex-col min-w-0 ${!isMobileRole ? 'lg:pl-[280px]' : ''}`}>
        {/* Airy Top Header Bar (matches reference pill search + icons + primary CTA) */}
        <header className="sticky top-0 z-20 pt-safe px-4 sm:px-6 pt-3 pb-2">
          {isMobileRole ? (
            <div className="mx-auto max-w-lg frost-card px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <UserAvatar
                  key={avatarFilename || 'mobile-initials'}
                  name={user.name}
                  avatarFilename={avatarFilename}
                  size="md"
                  shape="circle"
                  showCameraBadge
                  onClick={() => setAvatarModalOpen(true)}
                  title="Tap to update your profile photo"
                />
                <div className="min-w-0">
                  <h1 className="text-[15px] font-bold text-navy-900 truncate leading-tight">{title}</h1>
                  {subtitle && <p className="text-[11px] font-medium text-[#526787] truncate">{subtitle}</p>}
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="flex items-center gap-1 rounded-full bg-white/90 border border-[#dbe6fa] px-3 py-1.5 text-xs font-bold text-[#526787] hover:text-[#d13349] shadow-sm"
                aria-label="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
                Exit
              </button>
            </div>
          ) : (
            <div className="mx-auto max-w-[1440px] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <button
                  onClick={() => setDrawerOpen(true)}
                  className="lg:hidden flex h-10 w-10 items-center justify-center rounded-full frost-inner text-[#526787] shrink-0"
                  aria-label="Open menu"
                >
                  <Menu className="h-5 w-5" />
                </button>

                <form onSubmit={handleGlobalSearch} className="relative flex-1 max-w-md hidden sm:block">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7c8ea8]" />
                  <input
                    type="search"
                    value={topSearch}
                    onChange={(e) => setTopSearch(e.target.value)}
                    placeholder="Search operator, site, UAN, or ESI..."
                    className="w-full h-11 rounded-full frost-inner pl-11 pr-4 text-[13px] font-medium text-navy-900 placeholder:text-[#7c8ea8] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/25"
                  />
                </form>

                <div className="sm:hidden min-w-0">
                  <h1 className="text-base font-bold text-navy-900 truncate">{title}</h1>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setAvatarModalOpen(true)}
                  className="lg:hidden flex items-center justify-center shrink-0"
                  aria-label="Update profile photo"
                >
                  <UserAvatar
                    key={avatarFilename || 'topbar-initials'}
                    name={user.name}
                    avatarFilename={avatarFilename}
                    size="sm"
                    showCameraBadge
                  />
                </button>
                <Link
                  href="/admin/attendance"
                  className="relative flex h-10 w-10 items-center justify-center rounded-full frost-inner text-[#526787] hover:text-[#2563eb] transition"
                  aria-label="Pending attendance notifications"
                >
                  <Bell className="h-[18px] w-[18px]" />
                  {pendingBadge > 0 && (
                    <span className="absolute top-1.5 right-2 h-2 w-2 rounded-full bg-[#ef4444] ring-2 ring-white" />
                  )}
                </Link>
                <Link
                  href="/admin/billing"
                  className="hidden sm:flex h-10 w-10 items-center justify-center rounded-full frost-inner text-[#526787] hover:text-[#2563eb] transition"
                  aria-label="Operating calendar"
                >
                  <HelpCircle className="h-[18px] w-[18px]" />
                </Link>
                <Link
                  href="/admin/employees"
                  className="h-10 inline-flex items-center gap-1.5 rounded-full frost-btn-primary px-4 sm:px-5 text-[13px] font-bold"
                >
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">Add Operator</span>
                  <span className="sm:hidden">Add</span>
                </Link>
              </div>
            </div>
          )}
        </header>

        <main
          className={`flex-1 mx-auto w-full ${
            isMobileRole ? 'max-w-lg px-4 pt-4 pb-32' : 'max-w-[1440px] px-4 sm:px-6 lg:px-8 pt-4 pb-12'
          }`}
        >
          {children}
        </main>

        {/* Floating Frosted Bottom Navigation Bar for Operator & Supervisor */}
        {isMobileRole && (
          <div className="fixed bottom-3 inset-x-3 z-30 pb-safe pointer-events-none">
            <nav className="mx-auto max-w-lg frost-card px-2 py-1.5 pointer-events-auto">
              <div
                className={`grid gap-1 ${
                  navItems.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
                }`}
              >
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex flex-col items-center justify-center gap-1 py-2 min-h-[56px] rounded-2xl text-[11.5px] font-bold leading-none transition ${
                        active
                          ? 'bg-gradient-to-b from-[#d4e5ff] to-[#e4efff] text-[#1d4ed8] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]'
                          : 'text-[#526787] hover:text-navy-900'
                      }`}
                    >
                      <Icon className={`h-5 w-5 ${active ? 'text-[#2563eb]' : ''}`} />
                      <span>{item.shortLabel || item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </nav>
          </div>
        )}
      </div>

      <AvatarPickerModal
        open={avatarModalOpen}
        onClose={() => setAvatarModalOpen(false)}
        name={user.name}
        roleLabel={roleBadgeLabel(user.role)}
        avatarFilename={avatarFilename}
        onUpdated={(next) => {
          setAvatarFilename(next);
          router.refresh();
        }}
      />
    </div>
  );
}
