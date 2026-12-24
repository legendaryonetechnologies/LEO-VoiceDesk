import { useMemo, useState } from 'react';
import {
  Archive,
  CalendarClock,
  CalendarDays,
  List,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useVoiceDeskStore } from '../store/useVoiceDeskStore';
import { hasPermission } from '../lib/permissions';
import {
  cn,
  formatCurrencyINR,
  formatDate,
  formatDateTime,
  formatPhoneDisplay,
  formatTimeOnly,
  toLocalDateTimeInput,
} from '../lib/utils';
import type { Appointment, AppointmentStatus } from '../types/models';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  inputClass,
  statusVariant,
} from '../components/shared/UiPrimitives';

const APPT_STATUSES: AppointmentStatus[] = [
  'scheduled',
  'confirmed',
  'checked_in',
  'completed',
  'rescheduled',
  'cancelled',
  'no_show',
];

export function AppointmentsPage() {
  const {
    appointments,
    services,
    staff,
    branches,
    settings,
    activeBranchId,
    activeRole,
    bookAppointment,
    rescheduleAppointment,
    updateAppointmentStatus,
    archiveAppointment,
    pushToast,
  } = useVoiceDeskStore();

  const canCreate = hasPermission(activeRole, 'appointments', 'create');
  const canEdit = hasPermission(activeRole, 'appointments', 'edit');
  const canArchive = hasPermission(activeRole, 'appointments', 'archive');

  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);

  // Book modal
  const [bookOpen, setBookOpen] = useState(false);
  const [serviceId, setServiceId] = useState(services[0]?.id ?? '');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [assignedStaffId, setAssignedStaffId] = useState(staff[1]?.id ?? staff[0]?.id ?? '');
  const [branchId, setBranchId] = useState(branches[0]?.id ?? 'br-chn');
  const [dateTime, setDateTime] = useState(toLocalDateTimeInput('2026-12-25T11:30:00'));
  const [durationMin, setDurationMin] = useState('30');
  const [notes, setNotes] = useState('');
  const [bookErr, setBookErr] = useState('');

  // Reschedule modal
  const [reschedTarget, setReschedTarget] = useState<Appointment | null>(null);
  const [reschedTime, setReschedTime] = useState('');
  const [reschedStaff, setReschedStaff] = useState('');
  const [reschedErr, setReschedErr] = useState('');

  // Cancel modal
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelErr, setCancelErr] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appointments
      .filter((a) => {
        if (a.archived !== showArchived) return false;
        if (activeBranchId !== 'all' && a.branchId !== activeBranchId) return false;
        if (statusFilter !== 'all' && a.status !== statusFilter) return false;
        if (q && !`${a.refId} ${a.contactName} ${a.serviceNameSnapshot} ${a.contactPhone}`.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [appointments, showArchived, activeBranchId, statusFilter, search]);

  // Group by YYYY-MM-DD for calendar agenda view
  const groupedByDate = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    filtered.forEach((a) => {
      const key = a.startTime.slice(0, 10);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(a);
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filtered]);

  const handleBook = (e: React.FormEvent) => {
    e.preventDefault();
    const res = bookAppointment({
      serviceId,
      contactName,
      contactPhone,
      assignedStaffId,
      branchId,
      startTime: new Date(dateTime).toISOString(),
      durationMin: Number(durationMin) || undefined,
      notes,
    });
    if (!res.ok || !res.data) {
      setBookErr(res.error || 'Booking failed.');
      return;
    }
    setBookOpen(false);
    setContactName('');
    setContactPhone('');
    setNotes('');
    setBookErr('');
    pushToast({ title: `Booked ${res.data.refId}`, variant: 'success' });
  };

  const handleReschedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reschedTarget) return;
    const res = rescheduleAppointment(
      reschedTarget.id,
      new Date(reschedTime).toISOString(),
      reschedTarget.durationMin,
      reschedStaff,
    );
    if (!res.ok) {
      setReschedErr(res.error || 'Overlap detected.');
      return;
    }
    setReschedTarget(null);
    setReschedErr('');
    pushToast({ title: `Rescheduled ${reschedTarget.refId}`, variant: 'success' });
  };

  const handleCancel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    const res = updateAppointmentStatus(cancelTarget.id, 'cancelled', cancelReason);
    if (!res.ok) {
      setCancelErr(res.error || 'Cancellation reason required.');
      return;
    }
    setCancelTarget(null);
    setCancelReason('');
    setCancelErr('');
    pushToast({ title: `Cancelled ${cancelTarget.refId}`, description: 'Reason logged in audit history.', variant: 'warning' });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Appointments"
        description="Availability agenda with real staff overlap protection, rescheduling, and audited cancellation."
        actions={
          <>
            <div className="inline-flex rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium',
                  viewMode === 'calendar' ? 'bg-navy-900 text-white dark:bg-aqua-500 dark:text-navy-950' : 'text-[var(--text-secondary)]',
                )}
              >
                <CalendarDays className="h-3.5 w-3.5" /> Agenda Calendar
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium',
                  viewMode === 'list' ? 'bg-navy-900 text-white dark:bg-aqua-500 dark:text-navy-950' : 'text-[var(--text-secondary)]',
                )}
              >
                <List className="h-3.5 w-3.5" /> List View
              </button>
            </div>
            {canCreate && (
              <Button variant="primary" onClick={() => { setBookErr(''); setBookOpen(true); }}>
                <Plus className="h-4 w-4" /> Book Appointment
              </Button>
            )}
          </>
        }
      />

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ref ID, patient/contact, service…"
              className={cn(inputClass, 'py-1.5 pl-9 text-xs')}
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className={cn(inputClass, 'w-auto py-1.5 text-xs')}
          >
            <option value="all">All statuses</option>
            {APPT_STATUSES.map((s) => (
              <option key={s} value={s}>{s.replace('_', ' ')}</option>
            ))}
          </select>
          <Button
            size="sm"
            variant={showArchived ? 'navy' : 'secondary'}
            onClick={() => setShowArchived(!showArchived)}
          >
            <Archive className="h-3.5 w-3.5" />
            {showArchived ? 'Showing Archived' : 'Archived'}
          </Button>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No appointments found"
          description="Book a new appointment or adjust the active branch/status filters."
        />
      ) : viewMode === 'calendar' ? (
        <div className="space-y-4">
          {groupedByDate.map(([dateKey, items]) => (
            <Card key={dateKey} className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--border-color)] bg-navy-900 px-4 py-2 text-xs font-semibold text-white">
                <span>{formatDate(dateKey, 'DD MMM YYYY')}</span>
                <span className="text-aqua-300">{items.length} appointment{items.length > 1 ? 's' : ''}</span>
              </div>
              <div className="divide-y divide-[var(--border-color)]">
                {items.map((a) => {
                  const st = staff.find((s) => s.id === a.assignedStaffId);
                  const br = branches.find((b) => b.id === a.branchId);
                  return (
                    <div key={a.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-start gap-3">
                        <div className="w-24 shrink-0 rounded-lg bg-aqua-50 px-2 py-1.5 text-center text-[11px] font-bold text-aqua-800 dark:bg-aqua-500/15 dark:text-aqua-300">
                          {formatTimeOnly(a.startTime)}
                          <div className="text-[10px] font-normal opacity-80">{a.durationMin} min</div>
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold">{a.contactName}</span>
                            <Badge variant="navy">{a.refId}</Badge>
                            <Badge variant={statusVariant(a.status)}>{a.status.replace('_', ' ')}</Badge>
                          </div>
                          <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                            {a.serviceNameSnapshot} • {formatCurrencyINR(a.feeSnapshotInr, settings.currencySymbol)}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                            {st?.name ?? 'Staff'} • {br?.city ?? 'Branch'} • {formatPhoneDisplay(a.contactPhone)}
                          </div>
                          {a.cancellationReason && (
                            <div className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                              Cancelled: {a.cancellationReason}
                            </div>
                          )}
                        </div>
                      </div>
                      {canEdit && !a.archived && a.status !== 'cancelled' && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            value={a.status}
                            aria-label={`Change status for ${a.refId}`}
                            onChange={(e) => {
                              const next = e.target.value as AppointmentStatus;
                              if (next === 'cancelled') {
                                setCancelTarget(a);
                                setCancelErr('');
                                return;
                              }
                              const res = updateAppointmentStatus(a.id, next);
                              if (res.ok) pushToast({ title: `${a.refId} → ${next.replace('_', ' ')}`, variant: 'info' });
                            }}
                            className={cn(inputClass, 'w-auto py-1 text-xs')}
                          >
                            {APPT_STATUSES.map((s) => (
                              <option key={s} value={s}>{s.replace('_', ' ')}</option>
                            ))}
                          </select>
                          {a.status !== 'completed' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setReschedTarget(a);
                                setReschedTime(toLocalDateTimeInput(a.startTime));
                                setReschedStaff(a.assignedStaffId);
                                setReschedErr('');
                              }}
                            >
                              Reschedule
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                <tr>
                  <th className="px-3.5 py-2.5">Ref ID</th>
                  <th className="px-3.5 py-2.5">Service</th>
                  <th className="px-3.5 py-2.5">Contact</th>
                  <th className="px-3.5 py-2.5">Staff</th>
                  <th className="px-3.5 py-2.5">Date / Time</th>
                  <th className="px-3.5 py-2.5">Duration</th>
                  <th className="px-3.5 py-2.5">Fee Snapshot</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {filtered.map((a) => (
                  <tr key={a.id} className="hover:bg-[var(--bg-subtle)]/50">
                    <td className="px-3.5 py-2.5 font-semibold text-navy-800 dark:text-aqua-300">{a.refId}</td>
                    <td className="px-3.5 py-2.5 font-medium">{a.serviceNameSnapshot}</td>
                    <td className="px-3.5 py-2.5">
                      <div>{a.contactName}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{formatPhoneDisplay(a.contactPhone)}</div>
                    </td>
                    <td className="px-3.5 py-2.5">{staff.find((s) => s.id === a.assignedStaffId)?.name ?? '—'}</td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">{formatDateTime(a.startTime, settings.dateFormat)}</td>
                    <td className="px-3.5 py-2.5">{a.durationMin}m</td>
                    <td className="px-3.5 py-2.5">{formatCurrencyINR(a.feeSnapshotInr, settings.currencySymbol)}</td>
                    <td className="px-3.5 py-2.5">
                      <Badge variant={statusVariant(a.status)}>{a.status.replace('_', ' ')}</Badge>
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      {canArchive && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            const res = archiveAppointment(a.id, !a.archived);
                            if (!res.ok) {
                              pushToast({ title: 'Action blocked', description: res.error, variant: 'error' });
                            } else {
                              pushToast({ title: a.archived ? 'Restored' : 'Archived', variant: 'info' });
                            }
                          }}
                        >
                          {a.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Book Appointment Modal */}
      <Modal
        open={bookOpen}
        onClose={() => setBookOpen(false)}
        title="Book New Appointment"
        subtitle="Automatically checks for overlapping slots for the selected staff member."
      >
        <form onSubmit={handleBook} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Contact Name" required>
              <input value={contactName} onChange={(e) => setContactName(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Phone Number" required>
              <input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="+91 98401 00000" className={inputClass} />
            </Field>
          </div>
          <Field label="Service" required>
            <select
              value={serviceId}
              onChange={(e) => {
                setServiceId(e.target.value);
                const sv = services.find((s) => s.id === e.target.value);
                if (sv) setDurationMin(String(sv.defaultDurationMin));
              }}
              className={inputClass}
            >
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — {formatCurrencyINR(s.feeInr)} ({s.defaultDurationMin}m)
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Branch">
              <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className={inputClass}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
            <Field label="Assigned Staff">
              <select value={assignedStaffId} onChange={(e) => setAssignedStaffId(e.target.value)} className={inputClass}>
                {staff.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Start Date & Time" required>
              <input type="datetime-local" value={dateTime} onChange={(e) => setDateTime(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Duration (minutes)" required>
              <input type="number" min={10} step={5} value={durationMin} onChange={(e) => setDurationMin(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <Field label="Notes">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
          </Field>
          {bookErr && <p className="text-xs font-medium text-rose-600">{bookErr}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setBookOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Confirm Booking</Button>
          </div>
        </form>
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        open={!!reschedTarget}
        onClose={() => setReschedTarget(null)}
        title={reschedTarget ? `Reschedule ${reschedTarget.refId}` : ''}
      >
        <form onSubmit={handleReschedule} className="space-y-3">
          <Field label="New Date & Time" required>
            <input type="datetime-local" value={reschedTime} onChange={(e) => setReschedTime(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Assigned Staff">
            <select value={reschedStaff} onChange={(e) => setReschedStaff(e.target.value)} className={inputClass}>
              {staff.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          {reschedErr && <p className="text-xs font-medium text-rose-600">{reschedErr}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setReschedTarget(null)}>Cancel</Button>
            <Button variant="primary" type="submit">Save New Slot</Button>
          </div>
        </form>
      </Modal>

      {/* Cancel Modal */}
      <Modal
        open={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        title={cancelTarget ? `Cancel ${cancelTarget.refId}` : ''}
        subtitle="Cancelled appointments remain in the ledger for audit history."
      >
        <form onSubmit={handleCancel} className="space-y-3">
          <Field label="Cancellation Reason" required>
            <textarea rows={2} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} className={inputClass} />
          </Field>
          {cancelErr && <p className="text-xs font-medium text-rose-600">{cancelErr}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCancelTarget(null)}>Keep Booking</Button>
            <Button variant="danger" type="submit">Confirm Cancel</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
