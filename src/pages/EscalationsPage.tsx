import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  Archive,
  BookPlus,
  Columns3,
  List,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useVoiceDeskStore } from '../store/useVoiceDeskStore';
import { hasPermission } from '../lib/permissions';
import { cn, formatDate } from '../lib/utils';
import type { Escalation, EscalationStatus } from '../types/models';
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

const ESC_STATUSES: EscalationStatus[] = ['open', 'in_review', 'resolved', 'closed'];

export function EscalationsPage() {
  const {
    escalations,
    calls,
    staff,
    settings,
    activeBranchId,
    activeRole,
    updateEscalationStatus,
    promoteEscalationToKnowledge,
    archiveEscalation,
    pushToast,
  } = useVoiceDeskStore();

  const canEdit = hasPermission(activeRole, 'escalations', 'edit');
  const canArchive = hasPermission(activeRole, 'escalations', 'archive');
  const canPromote = hasPermission(activeRole, 'knowledge', 'create');

  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  // Resolve modal
  const [activeEsc, setActiveEsc] = useState<Escalation | null>(null);
  const [nextStatus, setNextStatus] = useState<EscalationStatus>('resolved');
  const [resNote, setResNote] = useState('');
  const [resErr, setResErr] = useState('');

  // Promote to KB modal
  const [promoteEsc, setPromoteEsc] = useState<Escalation | null>(null);
  const [kbQ, setKbQ] = useState('');
  const [kbA, setKbA] = useState('');
  const [kbKw, setKbKw] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return escalations.filter((e) => {
      if (e.archived !== showArchived) return false;
      if (activeBranchId !== 'all' && e.branchId !== activeBranchId) return false;
      if (q && !`${e.refId} ${e.issue} ${e.category} ${e.resolutionNote}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [escalations, showArchived, activeBranchId, search]);

  const openResolve = (esc: Escalation, status: EscalationStatus) => {
    setActiveEsc(esc);
    setNextStatus(status);
    setResNote(esc.resolutionNote || '');
    setResErr('');
  };

  const handleStatusSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEsc) return;
    const res = updateEscalationStatus(activeEsc.id, nextStatus, resNote);
    if (!res.ok) {
      setResErr(res.error || 'Resolution note required.');
      return;
    }
    setActiveEsc(null);
    pushToast({ title: `${activeEsc.refId} → ${nextStatus.replace('_', ' ')}`, variant: 'success' });
  };

  const handlePromote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoteEsc || !kbQ.trim() || !kbA.trim()) return;
    const res = promoteEscalationToKnowledge(
      promoteEsc.id,
      kbQ.trim(),
      kbA.trim(),
      kbKw.split(',').map((k) => k.trim().toLowerCase()).filter(Boolean),
    );
    if (!res.ok || !res.data) {
      pushToast({ title: 'Could not promote', description: res.error, variant: 'error' });
      return;
    }
    setPromoteEsc(null);
    pushToast({
      title: `Promoted to ${res.data.refId}`,
      description: 'New FAQ is now live in Business Knowledge local matching.',
      variant: 'success',
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Escalations & Tasks"
        description="Route unanswered or complex intents to human review, close with outcome, and optionally promote answers into Business Knowledge."
        actions={
          <div className="inline-flex rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium',
                viewMode === 'kanban' ? 'bg-navy-900 text-white dark:bg-aqua-500 dark:text-navy-950' : 'text-[var(--text-secondary)]',
              )}
            >
              <Columns3 className="h-3.5 w-3.5" /> Board
            </button>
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
          </div>
        }
      />

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ref ID, issue, or resolution note…"
              className={cn(inputClass, 'py-1.5 pl-9 text-xs')}
            />
          </div>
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
          icon={AlertOctagon}
          title="No escalations in queue"
          description="Unmatched or complex calls escalated from Simulated Reception will appear here."
        />
      ) : viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {ESC_STATUSES.map((status) => {
            const items = filtered.filter((e) => e.status === status);
            return (
              <Card key={status} className="flex flex-col p-3">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-bold capitalize">{status.replace('_', ' ')}</span>
                  <Badge variant={statusVariant(status)}>{items.length}</Badge>
                </div>
                <div className="space-y-2.5">
                  {items.map((esc) => {
                    const owner = staff.find((s) => s.id === esc.ownerStaffId);
                    const call = calls.find((c) => c.id === esc.conversationId);
                    return (
                      <div key={esc.id} className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)]/40 p-3 text-xs space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-navy-800 dark:text-aqua-300">{esc.refId}</span>
                          <Badge variant={statusVariant(esc.priority)}>{esc.priority}</Badge>
                        </div>
                        <p className="font-medium leading-snug text-[var(--text-primary)]">{esc.issue}</p>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          <div>Owner: {owner?.name ?? '—'}</div>
                          <div>Call: {call?.refId ?? esc.conversationId} • Due {formatDate(esc.dueDate, settings.dateFormat)}</div>
                        </div>
                        {esc.resolutionNote && (
                          <div className="rounded bg-[var(--bg-surface)] p-2 text-[11px] text-[var(--text-secondary)]">
                            {esc.resolutionNote}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {canEdit && status !== 'closed' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openResolve(esc, status === 'open' ? 'in_review' : 'resolved')}
                            >
                              {status === 'open' ? 'Start Review' : status === 'in_review' ? 'Resolve' : 'Close'}
                            </Button>
                          )}
                          {canPromote && (status === 'resolved' || status === 'closed') && !esc.promotedToKnowledgeId && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setPromoteEsc(esc);
                                setKbQ(esc.issue);
                                setKbA(esc.resolutionNote);
                                setKbKw(esc.category.toLowerCase());
                              }}
                            >
                              <BookPlus className="h-3.5 w-3.5 text-aqua-600 dark:text-aqua-300" /> To FAQ
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {items.length === 0 && (
                    <div className="rounded-lg border border-dashed border-[var(--border-color)] p-4 text-center text-[11px] text-[var(--text-muted)]">
                      No tasks
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                <tr>
                  <th className="px-3.5 py-2.5">Ref ID</th>
                  <th className="px-3.5 py-2.5">Call</th>
                  <th className="px-3.5 py-2.5">Issue</th>
                  <th className="px-3.5 py-2.5">Owner</th>
                  <th className="px-3.5 py-2.5">Due Date</th>
                  <th className="px-3.5 py-2.5">Priority</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {filtered.map((esc) => (
                  <tr key={esc.id} className="hover:bg-[var(--bg-subtle)]/50">
                    <td className="px-3.5 py-2.5 font-semibold text-navy-800 dark:text-aqua-300">{esc.refId}</td>
                    <td className="px-3.5 py-2.5">{calls.find((c) => c.id === esc.conversationId)?.refId ?? '—'}</td>
                    <td className="max-w-[280px] truncate px-3.5 py-2.5">{esc.issue}</td>
                    <td className="px-3.5 py-2.5">{staff.find((s) => s.id === esc.ownerStaffId)?.name ?? '—'}</td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">{formatDate(esc.dueDate, settings.dateFormat)}</td>
                    <td className="px-3.5 py-2.5"><Badge variant={statusVariant(esc.priority)}>{esc.priority}</Badge></td>
                    <td className="px-3.5 py-2.5"><Badge variant={statusVariant(esc.status)}>{esc.status.replace('_', ' ')}</Badge></td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      {canEdit && (
                        <Button size="sm" variant="ghost" onClick={() => openResolve(esc, 'resolved')}>Update</Button>
                      )}
                      {canArchive && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => archiveEscalation(esc.id, !esc.archived)}
                        >
                          {esc.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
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

      {/* Update Status Modal */}
      <Modal
        open={!!activeEsc}
        onClose={() => setActiveEsc(null)}
        title={activeEsc ? `Update ${activeEsc.refId}` : ''}
        subtitle="Resolution note is required before closing or resolving."
      >
        <form onSubmit={handleStatusSave} className="space-y-3">
          <Field label="Target Status">
            <select
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value as EscalationStatus)}
              className={inputClass}
            >
              {ESC_STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
            </select>
          </Field>
          <Field label="Resolution Note" required={nextStatus === 'resolved' || nextStatus === 'closed'}>
            <textarea rows={3} value={resNote} onChange={(e) => setResNote(e.target.value)} className={inputClass} />
          </Field>
          {resErr && <p className="text-xs font-medium text-rose-600">{resErr}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setActiveEsc(null)}>Cancel</Button>
            <Button variant="primary" type="submit">Save Status</Button>
          </div>
        </form>
      </Modal>

      {/* Promote to Knowledge Modal */}
      <Modal
        open={!!promoteEsc}
        onClose={() => setPromoteEsc(null)}
        title="Promote Resolution to Business Knowledge"
        subtitle="Creates a reusable FAQ so future simulated calls match locally."
      >
        <form onSubmit={handlePromote} className="space-y-3">
          <Field label="FAQ Question" required>
            <input value={kbQ} onChange={(e) => setKbQ(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Approved Answer" required>
            <textarea rows={3} value={kbA} onChange={(e) => setKbA(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Keywords (comma separated)">
            <input value={kbKw} onChange={(e) => setKbKw(e.target.value)} className={inputClass} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setPromoteEsc(null)}>Cancel</Button>
            <Button variant="primary" type="submit">Add to Knowledge Base</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
