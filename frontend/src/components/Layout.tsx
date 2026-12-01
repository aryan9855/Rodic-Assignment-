import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FileText,
  PlusCircle,
  Bell,
  Calendar,
  Clock,
  ShieldCheck,
  Settings,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../AuthContext';
import api, { formatIST } from '../api';

function getPageTitle(pathname: string): string {
  if (pathname.startsWith('/dashboard')) return 'Dashboard';
  if (pathname === '/grievances/new') return 'Raise grievance';
  if (pathname.startsWith('/grievances/')) return 'Grievance detail';
  if (pathname.startsWith('/grievances')) return 'Grievances';
  if (pathname.startsWith('/calendar')) return 'Working calendar';
  if (pathname.startsWith('/notifications')) return 'Notifications';
  if (pathname.startsWith('/admin/manage')) return 'Administration';
  if (pathname.startsWith('/admin/audit')) return 'Audit trail';
  if (pathname.startsWith('/admin/clock')) return 'Test clock and proofs';
  return 'NH-66 Grievance Portal';
}

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout, clockState, refreshClock } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    api
      .get('/notifications?limit=1')
      .then((res) => setUnreadCount(res.data.unreadCount || 0))
      .catch(() => {});
    refreshClock();
  }, [location.pathname, user]);

  if (!user) return <>{children}</>;

  const isAdmin = user.role === 'ADMIN';
  const isContractor = user.role === 'CONTRACTOR';

  const roleLabels: Record<string, string> = {
    CONTRACTOR: 'Contractor',
    OFFICER_L1: 'Level 1 officer',
    OFFICER_L2: 'Level 2 officer',
    OFFICER_L3: 'Level 3 officer',
    ADMIN: 'Administrator',
  };

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', shortLabel: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { to: '/grievances', label: isContractor ? 'My grievances' : 'Grievance inbox', shortLabel: isContractor ? 'My list' : 'Inbox', icon: <FileText className="w-4 h-4" /> },
    ...(isContractor ? [{ to: '/grievances/new', label: 'Raise grievance', shortLabel: 'Raise', icon: <PlusCircle className="w-4 h-4" /> }] : []),
    { to: '/calendar', label: 'Working calendar', shortLabel: 'Calendar', icon: <Calendar className="w-4 h-4" /> },
    {
      to: '/notifications',
      label: 'Notifications',
      shortLabel: 'Alerts',
      icon: <Bell className="w-4 h-4" />,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
    ...(isAdmin
      ? [
          { to: '/admin/manage', label: 'Configuration', shortLabel: 'Config', icon: <Settings className="w-4 h-4" /> },
          { to: '/admin/audit', label: 'Audit trail', shortLabel: 'Audit', icon: <ShieldCheck className="w-4 h-4" /> },
          ...(clockState?.test_clock_enabled ? [{ to: '/admin/clock', label: 'Test clock & proofs', shortLabel: 'Clock', icon: <Clock className="w-4 h-4" /> }] : []),
        ]
      : []),
  ];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const pageTitle = getPageTitle(location.pathname);

  return (
    <div className="min-h-screen flex bg-[var(--color-road)] text-[var(--color-asphalt)]">
      {/* Mobile drawer backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#22282D]/50 md:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Fixed Asphalt Sidebar */}
      <aside
        aria-label="Primary navigation"
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[var(--color-asphalt)] text-white flex flex-col transform transition-transform md:sticky md:top-0 md:h-screen md:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Highway Signboard Brand */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <Link to="/dashboard" className="block">
            <div className="flex items-center gap-2">
              <span className="inline-block w-2.5 h-6 rounded-[2px] bg-[var(--color-sign-green)] border border-white/40" />
              <div>
                <div className="font-display text-lg font-bold tracking-tight text-white leading-none">
                  NH-66 Redressal
                </div>
                <div className="text-[12px] text-white/65 mt-1">Contractor SLA portal</div>
              </div>
            </div>
          </Link>
          <button
            className="md:hidden p-1.5 rounded-[var(--radius-control)] text-white/70 hover:text-white"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation links */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active =
              location.pathname === item.to ||
              (item.to === '/grievances' && location.pathname.startsWith('/grievances/') && location.pathname !== '/grievances/new');
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center justify-between px-3 py-2.5 rounded-[var(--radius-control)] text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[var(--color-sign-green)] text-white'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="px-1.5 py-0.5 rounded-[var(--radius-control)] bg-[var(--color-lane-yellow)] text-[var(--color-asphalt)] text-xs font-semibold tabular-nums">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* User footer */}
        <div className="p-4 border-t border-white/10 space-y-3 text-xs">
          <div>
            <span className="inline-block px-2 py-0.5 rounded-[var(--radius-control)] bg-white/10 text-[var(--color-lane-yellow)] font-medium mb-1.5">
              {roleLabels[user.role] || user.role}
            </span>
            <div className="font-medium text-white truncate">{user.full_name}</div>
            <div className="text-white/60 truncate">{user.email}</div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-[var(--radius-control)] bg-white/10 hover:bg-white/15 text-white font-medium transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
        {/* Slim Top Bar */}
        <header className="bg-[var(--color-paper)] border-b border-[var(--color-border)] px-4 md:px-6 h-14 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              className="md:hidden p-1.5 rounded-[var(--radius-control)] text-[var(--color-asphalt)] hover:bg-[var(--color-road)]"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display text-lg font-semibold text-[var(--color-asphalt)] truncate">
              {pageTitle}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {clockState?.test_clock_enabled && (
              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[var(--radius-control)] text-xs font-medium border tabular-nums ${
                  clockState.is_active
                    ? 'bg-[var(--color-lane-yellow)] text-[var(--color-asphalt)] border-[#D19C00]'
                    : 'bg-[var(--color-sign-green-soft)] text-[var(--color-sign-green)] border-[#B7DBCF]'
                }`}
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{clockState.is_active ? 'TEST CLOCK:' : 'Server IST:'}</span>
                <span className="font-semibold">{formatIST(clockState.current_time)}</span>
              </div>
            )}

            <Link
              to="/notifications"
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative p-2 rounded-[var(--radius-control)] text-[var(--color-asphalt)] hover:bg-[var(--color-road)] transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--color-signal-red)] text-white text-[11px] font-semibold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 py-6 md:px-6 md:py-6">
          {children}
        </main>
      </div>

      {/* Mobile bottom quick navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed bottom-0 inset-x-0 z-20 md:hidden bg-[var(--color-paper)] border-t border-[var(--color-border)] flex justify-around py-1.5"
      >
        {navItems.slice(0, 4).map((item) => {
          const active = location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium ${
                active ? 'text-[var(--color-sign-green)]' : 'text-[var(--color-muted)]'
              }`}
            >
              {item.icon}
              <span className="truncate max-w-[70px]">{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
};
