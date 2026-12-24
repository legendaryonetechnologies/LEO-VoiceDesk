import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertOctagon,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Headphones,
  LayoutDashboard,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { useVoiceDeskStore } from '../../store/useVoiceDeskStore';
import { ROLE_META } from '../../lib/permissions';
import type { RoleKey } from '../../types/models';
import { BrandLogo } from '../shared/BrandLogo';
import { SimBadge, ToastContainer } from '../shared/UiPrimitives';

interface NavGroup {
  label: string;
  items: Array<{
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeKey?: 'escalations' | 'calls';
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Reception Desk',
    items: [
      { to: '/reception', label: 'Simulated Reception', icon: Headphones, badgeKey: 'calls' },
      { to: '/enquiries', label: 'Enquiries & Contacts', icon: Users },
      { to: '/appointments', label: 'Appointments', icon: CalendarClock },
      { to: '/escalations', label: 'Escalations & Tasks', icon: AlertOctagon, badgeKey: 'escalations' },
    ],
  },
  {
    label: 'Knowledge & Rules',
    items: [
      { to: '/knowledge', label: 'Business Knowledge', icon: BookOpen },
      { to: '/rules', label: 'Reception Rules', icon: GitBranch },
    ],
  },
  {
    label: 'Insights & Admin',
    items: [
      { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/knowledge': 'Business Knowledge',
  '/reception': 'Simulated Reception',
  '/enquiries': 'Enquiries & Contacts',
  '/appointments': 'Appointments',
  '/escalations': 'Escalations & Tasks',
  '/rules': 'Reception Rules & Analytics',
  '/reports': 'Reports & Analytics',
  '/settings': 'Settings',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();

  const {
    settings,
    branches,
    activeBranchId,
    activeRole,
    sidebarCollapsed,
    notifications,
    calls,
    enquiries,
    appointments,
    escalations,
    knowledge,
    setActiveBranchId,
    setActiveRole,
    setSidebarCollapsed,
    toggleTheme,
    markNotificationRead,
    markAllNotificationsRead,
  } = useVoiceDeskStore();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    Overview: true,
    'Reception Desk': true,
    'Knowledge & Rules': true,
    'Insights & Admin': true,
  });

  // Sync dark mode class
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Close mobile sidebar on route change
  useEffect(() => {
    setMobileOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const openEscCount = escalations.filter(
    (e) => !e.archived && (e.status === 'open' || e.status === 'in_review'),
  ).length;
  const draftCallCount = calls.filter((c) => !c.archived && c.outcome === 'draft').length;

  const globalResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ label: string; sub: string; route: string; type: string }> = [];

    calls
      .filter((c) => !c.archived && (`${c.refId} ${c.callerAlias} ${c.inputText}`).toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((c) =>
        results.push({ label: `${c.refId} · ${c.callerAlias}`, sub: c.inputText.slice(0, 60), route: '/reception', type: 'Call' }),
      );
    enquiries
      .filter((e) => !e.archived && (`${e.refId} ${e.caller} ${e.contact} ${e.intent}`).toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((e) =>
        results.push({ label: `${e.refId} · ${e.caller}`, sub: e.intent, route: '/enquiries', type: 'Enquiry' }),
      );
    appointments
      .filter((a) => !a.archived && (`${a.refId} ${a.contactName} ${a.serviceNameSnapshot}`).toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((a) =>
        results.push({ label: `${a.refId} · ${a.contactName}`, sub: a.serviceNameSnapshot, route: '/appointments', type: 'Appt' }),
      );
    knowledge
      .filter((k) => !k.archived && (`${k.refId} ${k.question}`).toLowerCase().includes(q))
      .slice(0, 2)
      .forEach((k) =>
        results.push({ label: `${k.refId} · FAQ`, sub: k.question, route: '/knowledge', type: 'KB' }),
      );
    escalations
      .filter((e) => !e.archived && (`${e.refId} ${e.issue}`).toLowerCase().includes(q))
      .slice(0, 2)
      .forEach((e) =>
        results.push({ label: `${e.refId} · Escalation`, sub: e.issue, route: '/escalations', type: 'Task' }),
      );
    return results.slice(0, 8);
  }, [searchQuery, calls, enquiries, appointments, knowledge, escalations]);

  const roleMeta = ROLE_META[activeRole];
  const currentTitle = ROUTE_TITLES[location.pathname] ?? 'LEO VoiceDesk';

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[var(--sidebar-bg)] text-[var(--sidebar-text)]">
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between border-b border-[var(--sidebar-border)] px-3.5">
        <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
          <BrandLogo compact onDark />
          {!sidebarCollapsed && (
            <div className="min-w-0 leading-tight">
              <div className="font-display truncate text-sm font-extrabold tracking-tight text-white">
                LEO VoiceDesk
              </div>
              <div className="truncate text-[10px] font-medium text-aqua-300">
                Virtual Receptionist Demo
              </div>
            </div>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden rounded-md p-1.5 text-[var(--sidebar-muted)] hover:bg-white/10 hover:text-white lg:inline-flex"
        >
          {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-md p-1.5 text-[var(--sidebar-muted)] hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-3" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => {
          const isOpen = openGroups[group.label] ?? true;
          return (
            <div key={group.label}>
              {!sidebarCollapsed && (
                <button
                  type="button"
                  onClick={() => setOpenGroups((g) => ({ ...g, [group.label]: !isOpen }))}
                  className="mb-1 flex w-full items-center justify-between px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--sidebar-muted)] hover:text-white"
                >
                  <span>{group.label}</span>
                  {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                </button>
              )}
              {(isOpen || sidebarCollapsed) && (
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const badgeNum =
                      item.badgeKey === 'escalations'
                        ? openEscCount
                        : item.badgeKey === 'calls'
                          ? draftCallCount
                          : 0;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === '/'}
                        title={sidebarCollapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          cn(
                            'group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors',
                            isActive
                              ? 'bg-aqua-500/20 text-aqua-300 ring-1 ring-aqua-400/30'
                              : 'text-[var(--sidebar-text)] hover:bg-white/8 hover:text-white',
                            sidebarCollapsed && 'justify-center px-2',
                          )
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {!sidebarCollapsed && (
                          <>
                            <span className="flex-1 truncate">{item.label}</span>
                            {badgeNum > 0 && (
                              <span
                                className={cn(
                                  'rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                                  item.badgeKey === 'escalations'
                                    ? 'bg-rose-500/90 text-white'
                                    : 'bg-aqua-500/25 text-aqua-200',
                                )}
                              >
                                {badgeNum}
                              </span>
                            )}
                          </>
                        )}
                      </NavLink>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Subtle Footer Attribution */}
      <div className="border-t border-[var(--sidebar-border)] px-3 py-3">
        {!sidebarCollapsed ? (
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-aqua-300/90">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>Local Demo Session</span>
            </div>
            <p className="text-[10px] text-[var(--sidebar-muted)]">
              Powered by{' '}
              <a
                href="https://www.legendaryone.in"
                target="_blank"
                rel="noreferrer"
                className="underline decoration-aqua-400/50 hover:text-white"
              >
                Legendary One
              </a>
            </p>
          </div>
        ) : (
          <div className="flex justify-center" title="Powered by Legendary One">
            <ShieldCheck className="h-4 w-4 text-aqua-400" />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'no-print hidden h-full shrink-0 transition-all duration-200 lg:block',
          sidebarCollapsed ? 'w-[68px]' : 'w-[244px]',
        )}
      >
        {SidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div className="fixed inset-0 bg-navy-950/60" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 h-full w-[256px] max-w-[85vw]">{SidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top App Header */}
        <header className="no-print flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-color)] bg-[var(--bg-surface)] px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <Link to="/" className="hover:text-aqua-600 dark:hover:text-aqua-300">
                  LEO VoiceDesk
                </Link>
                <span>/</span>
                <span className="truncate font-medium text-[var(--text-primary)]">{currentTitle}</span>
              </div>
              <div className="hidden items-center gap-2 sm:flex">
                <span className="truncate text-xs font-semibold text-[var(--text-secondary)]">
                  {settings.companyName}
                </span>
                <SimBadge className="hidden xl:inline-flex" />
              </div>
            </div>
          </div>

          {/* Global Search */}
          <div className="relative hidden max-w-md flex-1 md:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              placeholder="Search calls, enquiries, appointments, FAQs…"
              aria-label="Global search"
              className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] py-1.5 pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-aqua-500 focus:bg-[var(--bg-surface)] focus:outline-none"
            />
            {searchFocused && searchQuery.trim() && (
              <div className="absolute left-0 right-0 top-full z-40 mt-1.5 overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] shadow-xl">
                {globalResults.length === 0 ? (
                  <div className="px-3.5 py-3 text-xs text-[var(--text-muted)]">
                    No matching local records found.
                  </div>
                ) : (
                  globalResults.map((res, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onMouseDown={() => {
                        navigate(res.route);
                        setSearchQuery('');
                      }}
                      className="flex w-full items-center justify-between gap-2 border-b border-[var(--border-color)] px-3.5 py-2.5 text-left text-xs last:border-b-0 hover:bg-[var(--bg-subtle)]"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[var(--text-primary)]">{res.label}</div>
                        <div className="truncate text-[11px] text-[var(--text-muted)]">{res.sub}</div>
                      </div>
                      <span className="shrink-0 rounded bg-aqua-50 px-1.5 py-0.5 text-[10px] font-medium text-aqua-700 dark:bg-aqua-500/15 dark:text-aqua-300">
                        {res.type}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Branch Filter */}
            <div className="hidden items-center gap-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-1 xl:flex">
              <Building2 className="h-3.5 w-3.5 text-aqua-600 dark:text-aqua-400" />
              <select
                value={activeBranchId}
                onChange={(e) => setActiveBranchId(e.target.value)}
                aria-label="Active branch filter"
                className="bg-transparent text-xs font-medium text-[var(--text-primary)] focus:outline-none"
              >
                <option value="all" className="dark:bg-navy-900">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id} className="dark:bg-navy-900">
                    {b.city}
                  </option>
                ))}
              </select>
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${settings.theme === 'light' ? 'dark' : 'light'} theme`}
              className="rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              {settings.theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(!notifOpen);
                  setProfileOpen(false);
                }}
                aria-label="Open notifications"
                className="relative rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-[var(--bg-surface)]" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-80 overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] shadow-xl">
                  <div className="flex items-center justify-between border-b border-[var(--border-color)] px-3.5 py-2.5">
                    <span className="text-xs font-semibold">Notifications ({unreadCount} unread)</span>
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-[11px] font-medium text-aqua-600 hover:underline dark:text-aqua-300"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center text-xs text-[var(--text-muted)]">No notifications.</div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            markNotificationRead(n.id);
                            if (n.linkTo) navigate(n.linkTo);
                            setNotifOpen(false);
                          }}
                          className={cn(
                            'w-full border-b border-[var(--border-color)] px-3.5 py-2.5 text-left text-xs last:border-b-0 hover:bg-[var(--bg-subtle)]',
                            !n.read && 'bg-aqua-50/60 dark:bg-aqua-500/10',
                          )}
                        >
                          <div className="font-semibold text-[var(--text-primary)]">{n.title}</div>
                          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{n.message}</div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile & Demo Role Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(!profileOpen);
                  setNotifOpen(false);
                }}
                aria-label="Open role and profile menu"
                className="flex items-center gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-1 text-left hover:bg-[var(--bg-subtle)]"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-navy-900 text-[11px] font-bold text-aqua-300 dark:bg-aqua-500 dark:text-navy-950">
                  {roleMeta.personaName
                    .split(' ')
                    .map((s) => s[0])
                    .slice(0, 2)
                    .join('')}
                </div>
                <div className="hidden leading-tight sm:block">
                  <div className="text-[11px] font-semibold text-[var(--text-primary)]">
                    {roleMeta.personaName.split(' ')[0]}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">{roleMeta.label}</div>
                </div>
              </button>
              {profileOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-72 overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] shadow-xl">
                  <div className="border-b border-[var(--border-color)] px-3.5 py-2.5">
                    <div className="text-xs font-semibold">{roleMeta.personaName}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">{roleMeta.personaEmail}</div>
                    <div className="mt-1.5 text-[10px] text-amber-700 dark:text-amber-300">
                      Demo Role Switcher (frontend simulation only)
                    </div>
                  </div>
                  <div className="p-1.5">
                    {(Object.keys(ROLE_META) as RoleKey[]).map((key) => {
                      const m = ROLE_META[key];
                      const active = key === activeRole;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setActiveRole(key);
                            setProfileOpen(false);
                          }}
                          className={cn(
                            'flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors',
                            active
                              ? 'bg-aqua-50 text-aqua-800 dark:bg-aqua-500/15 dark:text-aqua-300'
                              : 'hover:bg-[var(--bg-subtle)] text-[var(--text-primary)]',
                          )}
                        >
                          <div>
                            <div className="font-semibold">{m.label}</div>
                            <div className="text-[10px] text-[var(--text-muted)]">{m.personaName}</div>
                          </div>
                          {active && <span className="text-[10px] font-bold">Active</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Scrollable Workspace */}
        <main className="flex-1 overflow-y-auto px-3 py-4 sm:px-5 sm:py-5">
          <div className="mx-auto w-full max-w-[1440px]">{children}</div>
        </main>
      </div>

      <ToastContainer />
    </div>
  );
}
