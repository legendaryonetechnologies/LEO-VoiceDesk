import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  ArrowRight,
  CalendarClock,
  Clock,
  Headphones,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useVoiceDeskStore } from '../store/useVoiceDeskStore';
import { computeDashboardKPIs, computeStaffUtilization } from '../lib/selectors';
import { formatCurrencyINR, formatDateTime, formatDurationSeconds, formatTimeOnly } from '../lib/utils';
import {
  Badge,
  Button,
  Card,
  PageHeader,
  SimBadge,
  statusVariant,
} from '../components/shared/UiPrimitives';

const PIE_COLORS = ['#0891b2', '#0b1f3a', '#f59e0b', '#e11d48', '#10b981'];

export function DashboardPage() {
  const {
    calls,
    enquiries,
    appointments,
    escalations,
    staff,
    activityLog,
    settings,
    activeBranchId,
  } = useVoiceDeskStore();

  const bCalls = useMemo(
    () => calls.filter((c) => !c.archived && (activeBranchId === 'all' || c.branchId === activeBranchId)),
    [calls, activeBranchId],
  );
  const bEnq = useMemo(
    () => enquiries.filter((e) => !e.archived && (activeBranchId === 'all' || e.branchId === activeBranchId)),
    [enquiries, activeBranchId],
  );
  const bAppt = useMemo(
    () => appointments.filter((a) => !a.archived && (activeBranchId === 'all' || a.branchId === activeBranchId)),
    [appointments, activeBranchId],
  );
  const bEsc = useMemo(
    () => escalations.filter((e) => !e.archived && (activeBranchId === 'all' || e.branchId === activeBranchId)),
    [escalations, activeBranchId],
  );

  const kpis = useMemo(
    () => computeDashboardKPIs(bCalls, bEnq, bAppt, bEsc),
    [bCalls, bEnq, bAppt, bEsc],
  );

  const categoryChart = useMemo(() => {
    const counts = new Map<string, number>();
    bCalls.forEach((c) => counts.set(c.category, (counts.get(c.category) ?? 0) + 1));
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name: name.split(' ')[0], fullName: name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [bCalls]);

  const outcomePie = useMemo(() => {
    const counts = new Map<string, number>();
    bCalls.forEach((c) => counts.set(c.outcome, (counts.get(c.outcome) ?? 0) + 1));
    return Array.from(counts.entries()).map(([name, value]) => ({
      name: name.replace('_', ' '),
      value,
    }));
  }, [bCalls]);

  const utilization = useMemo(
    () => computeStaffUtilization(staff, bAppt),
    [staff, bAppt],
  );

  const upcomingAppts = useMemo(
    () =>
      bAppt
        .filter((a) => a.status !== 'cancelled' && a.status !== 'completed')
        .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime())
        .slice(0, 5),
    [bAppt],
  );

  const openEscalations = useMemo(
    () => bEsc.filter((e) => e.status === 'open' || e.status === 'in_review').slice(0, 4),
    [bEsc],
  );

  const kpiCards = [
    {
      label: 'Simulated Calls',
      value: kpis.simulatedCalls,
      sub: `${kpis.localResolutionRatePct}% matched High/Med`,
      icon: Headphones,
      to: '/reception',
      accent: 'text-aqua-600 bg-aqua-50 dark:bg-aqua-500/15 dark:text-aqua-300',
    },
    {
      label: 'Enquiries',
      value: kpis.enquiriesCount,
      sub: `${kpis.conversionRatePct}% converted to booking`,
      icon: Users,
      to: '/enquiries',
      accent: 'text-navy-800 bg-navy-100 dark:bg-navy-700/60 dark:text-navy-100',
    },
    {
      label: 'Appointments',
      value: kpis.appointmentsCount,
      sub: `${formatCurrencyINR(kpis.scheduledRevenueInr, settings.currencySymbol)} scheduled value`,
      icon: CalendarClock,
      to: '/appointments',
      accent: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
    {
      label: 'Unresolved Requests',
      value: kpis.unresolvedRequests,
      sub: `${kpis.urgentEscalations} high/urgent priority`,
      icon: AlertOctagon,
      to: '/escalations',
      accent: 'text-rose-700 bg-rose-50 dark:bg-rose-500/15 dark:text-rose-300',
    },
    {
      label: 'Avg. Response Est.',
      value: formatDurationSeconds(kpis.avgResponseTimeSec),
      sub: 'Local rule estimate',
      icon: Clock,
      to: '/reports',
      accent: 'text-amber-700 bg-amber-50 dark:bg-amber-500/15 dark:text-amber-300',
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="VoiceDesk Operations Dashboard"
        description="Live metrics computed from stored simulated calls, enquiries, appointments, and escalations."
        badge={<SimBadge />}
        actions={
          <>
            <Link to="/reception">
              <Button variant="primary">
                <Plus className="h-4 w-4" /> Simulate Call
              </Button>
            </Link>
            <Link to="/appointments">
              <Button variant="navy">
                <CalendarClock className="h-4 w-4" /> Book Slot
              </Button>
            </Link>
          </>
        }
      />

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {kpiCards.map((k) => {
          const Icon = k.icon;
          return (
            <Link key={k.label} to={k.to} className="group">
              <Card className="h-full p-4 transition-all hover:border-aqua-400 hover:shadow-md">
                <div className="flex items-start justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    {k.label}
                  </span>
                  <div className={`rounded-lg p-1.5 ${k.accent}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2 font-display text-2xl font-extrabold text-[var(--text-primary)]">
                  {k.value}
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span>{k.sub}</span>
                  <ArrowRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100 text-aqua-600" />
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-bold">Simulated Calls by Service Category</h2>
              <p className="text-[11px] text-[var(--text-muted)]">Computed dynamically from local reception records</p>
            </div>
            <Link to="/reports" className="text-xs font-medium text-aqua-600 hover:underline dark:text-aqua-300">
              Full Report
            </Link>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryChart} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0891b2" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4 lg:col-span-5">
          <div className="mb-3">
            <h2 className="font-display text-sm font-bold">Call Outcomes Distribution</h2>
            <p className="text-[11px] text-[var(--text-muted)]">Local resolution vs booking vs escalation</p>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={outcomePie}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={3}
                >
                  {outcomePie.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 flex flex-wrap justify-center gap-3 text-[11px]">
            {outcomePie.map((entry, i) => (
              <span key={entry.name} className="inline-flex items-center gap-1.5 capitalize">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                {entry.name} ({entry.value})
              </span>
            ))}
          </div>
        </Card>
      </div>

      {/* Operational Lists Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Upcoming Appointments */}
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-color)] px-4 py-3">
            <h2 className="font-display text-sm font-bold">Upcoming Appointments</h2>
            <Link to="/appointments" className="text-xs font-medium text-aqua-600 hover:underline dark:text-aqua-300">
              View All
            </Link>
          </div>
          <div className="divide-y divide-[var(--border-color)] text-xs">
            {upcomingAppts.length === 0 ? (
              <div className="p-4 text-center text-[var(--text-muted)]">No upcoming appointments.</div>
            ) : (
              upcomingAppts.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{a.contactName}</div>
                    <div className="truncate text-[11px] text-[var(--text-muted)]">
                      {a.serviceNameSnapshot} · {formatTimeOnly(a.startTime)}
                    </div>
                  </div>
                  <Badge variant={statusVariant(a.status)}>{a.status.replace('_', ' ')}</Badge>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Pending Escalations */}
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-color)] px-4 py-3">
            <h2 className="font-display text-sm font-bold">Pending Escalations</h2>
            <Link to="/escalations" className="text-xs font-medium text-aqua-600 hover:underline dark:text-aqua-300">
              Queue
            </Link>
          </div>
          <div className="divide-y divide-[var(--border-color)] text-xs">
            {openEscalations.length === 0 ? (
              <div className="p-4 text-center text-[var(--text-muted)]">All escalations resolved!</div>
            ) : (
              openEscalations.map((e) => (
                <div key={e.id} className="px-4 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-navy-800 dark:text-aqua-300">{e.refId}</span>
                    <Badge variant={statusVariant(e.priority)}>{e.priority}</Badge>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--text-secondary)]">{e.issue}</p>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Staff Slot Utilization */}
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-color)] px-4 py-3">
            <h2 className="font-display text-sm font-bold">Staff Utilization</h2>
            <Sparkles className="h-4 w-4 text-aqua-500" />
          </div>
          <div className="space-y-3 p-4 text-xs">
            {utilization.slice(0, 5).map((u) => (
              <div key={u.staffId}>
                <div className="mb-1 flex justify-between">
                  <span className="font-medium truncate">{u.name}</span>
                  <span className="text-[var(--text-muted)]">{u.booked}/{u.capacity} ({u.pct}%)</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="h-full rounded-full bg-aqua-500 transition-all"
                    style={{ width: `${u.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Recent Activity */}
      <Card className="overflow-hidden">
        <div className="border-b border-[var(--border-color)] px-4 py-3">
          <h2 className="font-display text-sm font-bold">Recent Activity Ledger</h2>
        </div>
        <div className="divide-y divide-[var(--border-color)] text-xs">
          {activityLog.slice(0, 6).map((act) => (
            <div key={act.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
              <div>
                <span className="font-semibold text-navy-800 dark:text-aqua-300">{act.entityRef}</span>
                <span className="mx-1.5 text-[var(--text-muted)]">·</span>
                <span className="font-medium">{act.action}</span>
                <span className="ml-2 text-[var(--text-muted)]">{act.detail}</span>
              </div>
              <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                {act.actorName} • {formatDateTime(act.timestamp, settings.dateFormat)}
              </span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
