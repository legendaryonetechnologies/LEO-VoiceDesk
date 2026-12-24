import { useMemo, useState } from 'react';
import {
  Archive,
  CalendarPlus,
  Columns3,
  Eye,
  List,
  Plus,
  RotateCcw,
  Search,
  Users,
} from 'lucide-react';
import { useVoiceDeskStore } from '../store/useVoiceDeskStore';
import { SERVICE_CATEGORIES } from '../data/seed';
import { findDuplicateEnquiryByPhone } from '../lib/selectors';
import { hasPermission } from '../lib/permissions';
import { cn, formatDate, formatPhoneDisplay, toLocalDateInput, toLocalDateTimeInput } from '../lib/utils';
import type { Enquiry, EnquiryStage, PriorityLevel, ServiceCategory } from '../types/models';
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  inputClass,
  statusVariant,
} from '../components/shared/UiPrimitives';

const STAGES: EnquiryStage[] = ['new', 'contacted', 'qualified', 'converted', 'unqualified'];

export function EnquiriesPage() {
  const {
    enquiries,
    branches,
    staff,
    services,
    appointments,
    settings,
    activeBranchId,
    activeRole,
    addEnquiry,
    updateEnquiry,
    archiveEnquiry,
    bookAppointment,
    pushToast,
  } = useVoiceDeskStore();

  const canCreate = hasPermission(activeRole, 'enquiries', 'create');
  const canEdit = hasPermission(activeRole, 'enquiries', 'edit');
  const canArchive = hasPermission(activeRole, 'enquiries', 'archive');

  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [detail, setDetail] = useState<Enquiry | null>(null);

  // Create form
  const [caller, setCaller] = useState('');
  const [contact, setContact] = useState('');
  const [email, setEmail] = useState('');
  const [intent, setIntent] = useState('');
  const [category, setCategory] = useState<ServiceCategory>('General Consultation');
  const [branchId, setBranchId] = useState(branches[0]?.id ?? 'br-chn');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [assignedStaffId, setAssignedStaffId] = useState(staff[3]?.id ?? staff[0]?.id ?? '');
  const [followUpDate, setFollowUpDate] = useState(toLocalDateInput());
  const [allowDup, setAllowDup] = useState(false);
  const [err, setErr] = useState('');

  // Convert to Appointment modal
  const [convertEnq, setConvertEnq] = useState<Enquiry | null>(null);
  const [convServiceId, setConvServiceId] = useState(services[0]?.id ?? '');
  const [convStaffId, setConvStaffId] = useState(staff[2]?.id ?? staff[0]?.id ?? '');
  const [convDateTime, setConvDateTime] = useState(toLocalDateTimeInput('2026-12-26T10:00:00'));
  const [convErr, setConvErr] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enquiries.filter((e) => {
      if (e.archived !== showArchived) return false;
      if (activeBranchId !== 'all' && e.branchId !== activeBranchId) return false;
      if (stageFilter !== 'all' && e.stage !== stageFilter) return false;
      if (q && !`${e.refId} ${e.caller} ${e.contact} ${e.intent} ${e.notes}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [enquiries, showArchived, activeBranchId, stageFilter, search]);

  const dupMatches = useMemo(() => findDuplicateEnquiryByPhone(enquiries, contact), [enquiries, contact]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addEnquiry({
      caller,
      contact,
      email,
      intent,
      category,
      branchId,
      notes,
      priority,
      assignedStaffId,
      followUpDate,
      allowDuplicate: allowDup,
    });
    if (!res.ok || !res.data) {
      setErr(res.error || 'Could not create enquiry.');
      return;
    }
    setCreateOpen(false);
    setCaller('');
    setContact('');
    setEmail('');
    setIntent('');
    setNotes('');
    setAllowDup(false);
    setErr('');
    pushToast({ title: `Enquiry ${res.data.refId} created`, variant: 'success' });
  };

  const handleConvert = (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertEnq) return;
    const res = bookAppointment({
      serviceId: convServiceId,
      contactName: convertEnq.caller,
      contactPhone: convertEnq.contact,
      assignedStaffId: convStaffId,
      branchId: convertEnq.branchId,
      startTime: new Date(convDateTime).toISOString(),
      enquiryId: convertEnq.id,
      sourceCallId: convertEnq.sourceCallId,
      notes: `Converted from ${convertEnq.refId}: ${convertEnq.intent}`,
    });
    if (!res.ok || !res.data) {
      setConvErr(res.error || 'Could not book slot.');
      return;
    }
    setConvertEnq(null);
    setConvErr('');
    pushToast({
      title: `Converted to ${res.data.refId}`,
      description: `${convertEnq.refId} marked as converted and linked.`,
      variant: 'success',
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Enquiries & Contacts"
        description="Capture callers, automatically deduplicate by phone number, and convert qualified leads into appointments."
        actions={
          <>
            <div className="inline-flex rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium',
                  viewMode === 'list' ? 'bg-navy-900 text-white dark:bg-aqua-500 dark:text-navy-950' : 'text-[var(--text-secondary)]',
                )}
              >
                <List className="h-3.5 w-3.5" /> List
              </button>
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium',
                  viewMode === 'kanban' ? 'bg-navy-900 text-white dark:bg-aqua-500 dark:text-navy-950' : 'text-[var(--text-secondary)]',
                )}
              >
                <Columns3 className="h-3.5 w-3.5" /> Pipeline
              </button>
            </div>
            {canCreate && (
              <Button variant="primary" onClick={() => { setErr(''); setCreateOpen(true); }}>
                <Plus className="h-4 w-4" /> New Enquiry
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
              placeholder="Search caller, phone, ref ID, or intent…"
              className={cn(inputClass, 'py-1.5 pl-9 text-xs')}
            />
          </div>
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            aria-label="Filter by stage"
            className={cn(inputClass, 'w-auto py-1.5 text-xs')}
          >
            <option value="all">All stages</option>
            {STAGES.map((st) => (
              <option key={st} value={st}>{st}</option>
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
          icon={Users}
          title="No enquiries match your filter"
          description="Capture an enquiry from Simulated Reception or create one directly."
        />
      ) : viewMode === 'list' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                <tr>
                  <th className="px-3.5 py-2.5">Ref ID</th>
                  <th className="px-3.5 py-2.5">Caller</th>
                  <th className="px-3.5 py-2.5">Contact</th>
                  <th className="px-3.5 py-2.5">Intent</th>
                  <th className="px-3.5 py-2.5">Priority</th>
                  <th className="px-3.5 py-2.5">Assigned Staff</th>
                  <th className="px-3.5 py-2.5">Stage</th>
                  <th className="px-3.5 py-2.5">Follow-up</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {filtered.map((enq) => (
                  <tr key={enq.id} className="hover:bg-[var(--bg-subtle)]/50">
                    <td className="px-3.5 py-2.5 font-semibold text-navy-800 dark:text-aqua-300 whitespace-nowrap">{enq.refId}</td>
                    <td className="px-3.5 py-2.5 font-medium whitespace-nowrap">{enq.caller}</td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap text-[var(--text-secondary)]">{formatPhoneDisplay(enq.contact)}</td>
                    <td className="max-w-[240px] truncate px-3.5 py-2.5">{enq.intent}</td>
                    <td className="px-3.5 py-2.5">
                      <Badge variant={statusVariant(enq.priority)}>{enq.priority}</Badge>
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      {staff.find((s) => s.id === enq.assignedStaffId)?.name ?? '—'}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <Badge variant={statusVariant(enq.stage)}>{enq.stage}</Badge>
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap text-[var(--text-muted)]">
                      {formatDate(enq.followUpDate, settings.dateFormat)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <Button size="sm" variant="ghost" onClick={() => setDetail(enq)} aria-label="View enquiry">
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      {canEdit && enq.stage !== 'converted' && !enq.archived && (
                        <Button
                          size="sm"
                          variant="ghost"
                          title="Convert to appointment"
                          onClick={() => {
                            setConvertEnq(enq);
                            setConvErr('');
                          }}
                        >
                          <CalendarPlus className="h-3.5 w-3.5 text-aqua-600 dark:text-aqua-400" />
                        </Button>
                      )}
                      {canArchive && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            archiveEnquiry(enq.id, !enq.archived);
                            pushToast({ title: enq.archived ? 'Restored enquiry' : 'Archived enquiry', variant: 'info' });
                          }}
                        >
                          {enq.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {STAGES.map((stage) => {
            const items = filtered.filter((e) => e.stage === stage);
            return (
              <Card key={stage} className="flex flex-col p-3">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-xs font-bold capitalize">{stage}</span>
                  <Badge variant={statusVariant(stage)}>{items.length}</Badge>
                </div>
                <div className="space-y-2">
                  {items.map((enq) => (
                    <div
                      key={enq.id}
                      onClick={() => setDetail(enq)}
                      className="cursor-pointer rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)]/40 p-2.5 text-xs hover:border-aqua-400"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-navy-800 dark:text-aqua-300">{enq.refId}</span>
                        <Badge variant={statusVariant(enq.priority)}>{enq.priority}</Badge>
                      </div>
                      <div className="mt-1 font-semibold">{enq.caller}</div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-muted)]">{enq.intent}</p>
                      <div className="mt-1.5 text-[10px] text-[var(--text-muted)]">{formatPhoneDisplay(enq.contact)}</div>
                    </div>
                  ))}
                  {items.length === 0 && (
                    <div className="rounded-lg border border-dashed border-[var(--border-color)] p-3 text-center text-[11px] text-[var(--text-muted)]">
                      Empty
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* New Enquiry Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Enquiry & Contact"
        subtitle="Automatically checks for duplicate Indian phone numbers."
      >
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Caller Name" required>
              <input value={caller} onChange={(e) => setCaller(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Phone Number" required>
              <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="+91 98401 55219" className={inputClass} />
            </Field>
          </div>
          {dupMatches.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
              <div className="font-semibold">
                Duplicate detected: {dupMatches[0].refId} ({dupMatches[0].caller})
              </div>
              <label className="mt-1 flex items-center gap-2">
                <input type="checkbox" checked={allowDup} onChange={(e) => setAllowDup(e.target.checked)} />
                Create separate enquiry anyway
              </label>
            </div>
          )}
          <Field label="Intent / Request" required>
            <input value={intent} onChange={(e) => setIntent(e.target.value)} className={inputClass} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Category">
              <select value={category} onChange={(e) => setCategory(e.target.value as ServiceCategory)} className={inputClass}>
                {SERVICE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Priority">
              <select value={priority} onChange={(e) => setPriority(e.target.value as PriorityLevel)} className={inputClass}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </Field>
            <Field label="Follow-up Date">
              <input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Branch">
              <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className={inputClass}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
            <Field label="Assigned Staff">
              <select value={assignedStaffId} onChange={(e) => setAssignedStaffId(e.target.value)} className={inputClass}>
                {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Notes">
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
          </Field>
          {err && <p className="text-xs font-medium text-rose-600">{err}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Save Enquiry</Button>
          </div>
        </form>
      </Modal>

      {/* Convert Enquiry to Appointment Modal */}
      <Modal
        open={!!convertEnq}
        onClose={() => setConvertEnq(null)}
        title={convertEnq ? `Convert ${convertEnq.refId} to Appointment` : ''}
        subtitle="Runs real staff overlap validation before confirming."
      >
        <form onSubmit={handleConvert} className="space-y-3">
          <Field label="Service">
            <select value={convServiceId} onChange={(e) => setConvServiceId(e.target.value)} className={inputClass}>
              {services.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.defaultDurationMin}m)</option>)}
            </select>
          </Field>
          <Field label="Assigned Staff">
            <select value={convStaffId} onChange={(e) => setConvStaffId(e.target.value)} className={inputClass}>
              {staff.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <Field label="Date & Time">
            <input type="datetime-local" value={convDateTime} onChange={(e) => setConvDateTime(e.target.value)} className={inputClass} />
          </Field>
          {convErr && <p className="text-xs font-medium text-rose-600">{convErr}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setConvertEnq(null)}>Cancel</Button>
            <Button variant="primary" type="submit">Book Appointment</Button>
          </div>
        </form>
      </Modal>

      {/* Detail Drawer */}
      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? `${detail.refId} · ${detail.caller}` : ''}
        subtitle={detail ? formatPhoneDisplay(detail.contact) : ''}
      >
        {detail && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap gap-2">
              <Badge variant={statusVariant(detail.stage)}>{detail.stage}</Badge>
              <Badge variant={statusVariant(detail.priority)}>{detail.priority} priority</Badge>
            </div>
            <div>
              <div className="text-[11px] text-[var(--text-muted)]">Intent</div>
              <div className="mt-0.5 font-semibold">{detail.intent}</div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--text-muted)]">Notes</div>
              <div className="mt-0.5 rounded-lg bg-[var(--bg-subtle)] p-2.5">{detail.notes || '—'}</div>
            </div>
            {canEdit && (
              <Field label="Update Stage">
                <select
                  value={detail.stage}
                  onChange={(e) => {
                    const nextStage = e.target.value as EnquiryStage;
                    updateEnquiry(detail.id, { stage: nextStage });
                    setDetail({ ...detail, stage: nextStage });
                    pushToast({ title: `${detail.refId} → ${nextStage}`, variant: 'info' });
                  }}
                  className={inputClass}
                >
                  {STAGES.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
              </Field>
            )}
            <div className="border-t border-[var(--border-color)] pt-3">
              <div className="mb-2 font-semibold text-[var(--text-secondary)]">
                Linked Appointments ({detail.linkedAppointmentIds.length})
              </div>
              {detail.linkedAppointmentIds.length === 0 ? (
                <p className="text-[var(--text-muted)]">No appointment linked yet.</p>
              ) : (
                <div className="space-y-2">
                  {appointments
                    .filter((a) => detail.linkedAppointmentIds.includes(a.id))
                    .map((a) => (
                      <div key={a.id} className="rounded-lg border border-[var(--border-color)] p-2.5">
                        <div className="font-semibold">{a.refId} · {a.serviceNameSnapshot}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">{formatDate(a.startTime, settings.dateFormat)} · {a.status}</div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
