import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useVoiceDeskStore } from '../store/useVoiceDeskStore';
import { computeDashboardKPIs, computeStaffUtilization } from '../lib/selectors';
import { exportToCSV, exportToExcel, exportToPDF } from '../lib/exports';
import { hasPermission } from '../lib/permissions';
import { cn, formatCurrencyINR, formatDate, formatDurationSeconds } from '../lib/utils';
import {
  Badge,
  Button,
  Card,
  PageHeader,
  SimBadge,
  inputClass,
  statusVariant,
} from '../components/shared/UiPrimitives';

export function ReportsPage() {
  const {
    calls,
    enquiries,
    appointments,
    escalations,
    staff,
    branches,
    settings,
    activeRole,
    pushToast,
  } = useVoiceDeskStore();

  const canExport = hasPermission(activeRole, 'reports', 'export');

  const [branchFilter, setBranchFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('2026-12-01');
  const [dateTo, setDateTo] = useState('2026-12-31');

  const inRange = (iso: string) => {
    const d = iso.slice(0, 10);
    return (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo);
  };

  const fCalls = useMemo(
    () => calls.filter((c) => !c.archived && (branchFilter === 'all' || c.branchId === branchFilter) && inRange(c.createdAt)),
    [calls, branchFilter, dateFrom, dateTo],
  );
  const fEnq = useMemo(
    () => enquiries.filter((e) => !e.archived && (branchFilter === 'all' || e.branchId === branchFilter) && inRange(e.createdAt)),
    [enquiries, branchFilter, dateFrom, dateTo],
  );
  const fAppt = useMemo(
    () => appointments.filter((a) => !a.archived && (branchFilter === 'all' || a.branchId === branchFilter) && inRange(a.startTime)),
    [appointments, branchFilter, dateFrom, dateTo],
  );
  const fEsc = useMemo(
    () => escalations.filter((e) => !e.archived && (branchFilter === 'all' || e.branchId === branchFilter) && inRange(e.createdAt)),
    [escalations, branchFilter, dateFrom, dateTo],
  );

  const kpis = useMemo(() => computeDashboardKPIs(fCalls, fEnq, fAppt, fEsc), [fCalls, fEnq, fAppt, fEsc]);
  const staffUtil = useMemo(() => computeStaffUtilization(staff, fAppt), [staff, fAppt]);

  const callExportColumns = [
    { header: 'Ref ID', accessor: (c: (typeof fCalls)[number]) => c.refId },
    { header: 'Date', accessor: (c: (typeof fCalls)[number]) => formatDate(c.createdAt, settings.dateFormat) },
    { header: 'Caller', accessor: (c: (typeof fCalls)[number]) => c.callerAlias },
    { header: 'Category', accessor: (c: (typeof fCalls)[number]) => c.category },
    { header: 'Confidence', accessor: (c: (typeof fCalls)[number]) => `${c.confidenceLabel} (${c.confidenceScore})` },
    { header: 'Outcome', accessor: (c: (typeof fCalls)[number]) => c.outcome },
    { header: 'Est. Response (s)', accessor: (c: (typeof fCalls)[number]) => c.responseTimeEstimateSec },
  ];

  const handleCSV = () => {
    exportToCSV(`leo-voicedesk-report-${dateFrom}-to-${dateTo}.csv`, fCalls, callExportColumns);
    pushToast({ title: 'CSV exported', description: `${fCalls.length} filtered rows included.`, variant: 'success' });
  };

  const handleExcel = () => {
    exportToExcel(`leo-voicedesk-report-${dateFrom}-to-${dateTo}.xlsx`, 'Simulated Calls', fCalls, callExportColumns);
    pushToast({ title: 'Excel workbook exported', variant: 'success' });
  };

  const handlePDF = () => {
    exportToPDF(
      `leo-voicedesk-report-${dateFrom}-to-${dateTo}.pdf`,
      'Simulated Reception Summary Report',
      `Range: ${dateFrom} to ${dateTo} | Branch: ${branchFilter === 'all' ? 'All Branches' : branches.find((b) => b.id === branchFilter)?.name ?? ''}`,
      fCalls,
      callExportColumns,
      settings,
    );
    pushToast({ title: 'PDF exported', variant: 'success' });
  };

  const branchSummary = useMemo(
    () =>
      branches.map((b) => ({
        name: b.city,
        calls: fCalls.filter((c) => c.branchId === b.id).length,
        enquiries: fEnq.filter((e) => e.branchId === b.id).length,
        appointments: fAppt.filter((a) => a.branchId === b.id && a.status !== 'cancelled').length,
      })),
    [branches, fCalls, fEnq, fAppt],
  );

  return (
    <div className="print-container space-y-5">
      <PageHeader
        title="Reports & Analytics"
        description="Operational metrics computed strictly from filtered local demo records. All exports match active filters."
        badge={<SimBadge />}
        actions={
          canExport ? (
            <div className="no-print flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={handleCSV}>
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
              <Button size="sm" variant="secondary" onClick={handleExcel}>
                <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
              </Button>
              <Button size="sm" variant="primary" onClick={handlePDF}>
                <FileText className="h-3.5 w-3.5" /> PDF
              </Button>
              <Button size="sm" variant="navy" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" /> Print
              </Button>
            </div>
          ) : undefined
        }
      />

      {/* Filter Bar */}
      <Card className="no-print p-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            aria-label="Filter report by branch"
            className={cn(inputClass, 'w-auto py-1.5 text-xs')}
          >
            <option value="all">All Branches</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-[var(--text-muted)]">From</span>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className={cn(inputClass, 'w-auto py-1.5 text-xs')} />
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-[var(--text-muted)]">To</span>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className={cn(inputClass, 'w-auto py-1.5 text-xs')} />
          </div>
        </div>
      </Card>

      {/* Summary Totals */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Card className="p-3.5">
          <div className="text-[11px] text-[var(--text-muted)]">Simulated Calls</div>
          <div className="mt-1 font-display text-2xl font-bold">{kpis.simulatedCalls}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-[var(--text-muted)]">Enquiries</div>
          <div className="mt-1 font-display text-2xl font-bold">{kpis.enquiriesCount}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-[var(--text-muted)]">Active Appointments</div>
          <div className="mt-1 font-display text-2xl font-bold">{kpis.appointmentsCount}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-[var(--text-muted)]">Unresolved Escalations</div>
          <div className="mt-1 font-display text-2xl font-bold">{kpis.unresolvedRequests}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-[var(--text-muted)]">Avg Response Est.</div>
          <div className="mt-1 font-display text-2xl font-bold">{formatDurationSeconds(kpis.avgResponseTimeSec)}</div>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-3 font-display text-sm font-bold">Branch Performance Comparison</h2>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branchSummary}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="calls" name="Calls" fill="#0891b2" radius={[4, 4, 0, 0]} />
                <Bar dataKey="enquiries" name="Enquiries" fill="#0b1f3a" radius={[4, 4, 0, 0]} />
                <Bar dataKey="appointments" name="Appointments" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4">
          <h2 className="mb-3 font-display text-sm font-bold">Staff Appointment Utilisation</h2>
          <div className="space-y-2.5 text-xs">
            {staffUtil.map((u) => (
              <div key={u.staffId}>
                <div className="mb-1 flex justify-between">
                  <span className="font-medium">{u.name} <span className="text-[var(--text-muted)]">({u.roleTitle})</span></span>
                  <span className="font-semibold">{u.booked} / {u.capacity} ({u.pct}%)</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div className="h-full rounded-full bg-navy-800 dark:bg-aqua-400" style={{ width: `${u.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-lg bg-[var(--bg-subtle)] p-2.5 text-xs flex justify-between">
            <span className="text-[var(--text-muted)]">Scheduled Appointment Value (INR snapshot)</span>
            <span className="font-bold">{formatCurrencyINR(kpis.scheduledRevenueInr, settings.currencySymbol)}</span>
          </div>
        </Card>
      </div>

      {/* Filtered Detail Table */}
      <Card className="overflow-hidden">
        <div className="border-b border-[var(--border-color)] px-4 py-2.5 text-xs font-semibold">
          Filtered Simulated Call Log ({fCalls.length} records)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)] text-[11px] uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-3.5 py-2">Ref ID</th>
                <th className="px-3.5 py-2">Date</th>
                <th className="px-3.5 py-2">Caller</th>
                <th className="px-3.5 py-2">Category</th>
                <th className="px-3.5 py-2">Confidence</th>
                <th className="px-3.5 py-2">Outcome</th>
                <th className="px-3.5 py-2">Resp. Est</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {fCalls.map((c) => (
                <tr key={c.id}>
                  <td className="px-3.5 py-2 font-semibold">{c.refId}</td>
                  <td className="px-3.5 py-2">{formatDate(c.createdAt, settings.dateFormat)}</td>
                  <td className="px-3.5 py-2">{c.callerAlias}</td>
                  <td className="px-3.5 py-2">{c.category}</td>
                  <td className="px-3.5 py-2"><Badge variant={statusVariant(c.confidenceLabel)}>{c.confidenceLabel} ({c.confidenceScore})</Badge></td>
                  <td className="px-3.5 py-2 capitalize">{c.outcome.replace('_', ' ')}</td>
                  <td className="px-3.5 py-2">{c.responseTimeEstimateSec}s</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
