import { useMemo, useState } from 'react';
import {
  Archive,
  BookOpen,
  Copy,
  Edit3,
  Eye,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useVoiceDeskStore } from '../store/useVoiceDeskStore';
import { SERVICE_CATEGORIES } from '../data/seed';
import { hasPermission } from '../lib/permissions';
import { cn, formatDate } from '../lib/utils';
import type { KnowledgeItem, ServiceCategory } from '../types/models';
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  SimBadge,
  inputClass,
} from '../components/shared/UiPrimitives';

export function KnowledgePage() {
  const {
    knowledge,
    branches,
    calls,
    settings,
    activeBranchId,
    activeRole,
    addKnowledge,
    updateKnowledge,
    archiveKnowledge,
    duplicateKnowledge,
    pushToast,
  } = useVoiceDeskStore();

  const canCreate = hasPermission(activeRole, 'knowledge', 'create');
  const canEdit = hasPermission(activeRole, 'knowledge', 'edit');
  const canArchive = hasPermission(activeRole, 'knowledge', 'archive');

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<KnowledgeItem | null>(null);
  const [detail, setDetail] = useState<KnowledgeItem | null>(null);

  // Form state
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [keywordsStr, setKeywordsStr] = useState('');
  const [serviceCategory, setServiceCategory] = useState<ServiceCategory>('General Consultation');
  const [hours, setHours] = useState('12');
  const [policy, setPolicy] = useState('');
  const [locationId, setLocationId] = useState('all');
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return knowledge.filter((k) => {
      if (k.archived !== showArchived) return false;
      if (activeBranchId !== 'all' && k.locationId !== 'all' && k.locationId !== activeBranchId) return false;
      if (categoryFilter !== 'all' && k.serviceCategory !== categoryFilter) return false;
      if (q && !`${k.refId} ${k.question} ${k.answer} ${k.keywords.join(' ')} ${k.policy}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [knowledge, showArchived, activeBranchId, categoryFilter, search]);

  const openCreate = () => {
    setEditing(null);
    setQuestion('');
    setAnswer('');
    setKeywordsStr('');
    setServiceCategory('General Consultation');
    setHours('12');
    setPolicy('');
    setLocationId('all');
    setActive(true);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (item: KnowledgeItem) => {
    setEditing(item);
    setQuestion(item.question);
    setAnswer(item.answer);
    setKeywordsStr(item.keywords.join(', '));
    setServiceCategory(item.serviceCategory);
    setHours(String(item.hours));
    setPolicy(item.policy);
    setLocationId(item.locationId);
    setActive(item.active);
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedHours = Number(hours);
    if (!question.trim() || !answer.trim()) {
      setFormError('Question and answer are required.');
      return;
    }
    if (Number.isNaN(parsedHours) || parsedHours < 0) {
      setFormError('Hours must be a nonnegative number.');
      return;
    }
    const keywords = keywordsStr
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (editing) {
      const res = updateKnowledge(editing.id, {
        question: question.trim(),
        answer: answer.trim(),
        keywords,
        serviceCategory,
        hours: parsedHours,
        policy: policy.trim(),
        locationId,
        active,
      });
      if (!res.ok) {
        setFormError(res.error || 'Could not update record.');
        return;
      }
      pushToast({ title: `Updated ${editing.refId}`, variant: 'success' });
    } else {
      const res = addKnowledge({
        question: question.trim(),
        answer: answer.trim(),
        keywords,
        serviceCategory,
        hours: parsedHours,
        policy: policy.trim(),
        locationId,
        active,
      });
      if (!res.ok || !res.data) {
        setFormError(res.error || 'Could not create record.');
        return;
      }
      pushToast({ title: `Created ${res.data.refId}`, variant: 'success' });
    }
    setModalOpen(false);
  };

  const linkedCalls = detail
    ? calls.filter((c) => c.matchedKnowledgeId === detail.id)
    : [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Business Knowledge"
        description="Editable FAQ and business-hours repository powering deterministic local keyword matching."
        badge={<SimBadge label="Local FAQ Index" />}
        actions={
          canCreate ? (
            <Button variant="primary" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add Knowledge FAQ
            </Button>
          ) : undefined
        }
      />

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ref ID, question, answer, or keywords…"
              className={cn(inputClass, 'py-1.5 pl-9 text-xs')}
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className={cn(inputClass, 'w-auto py-1.5 text-xs')}
          >
            <option value="all">All categories</option>
            {SERVICE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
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
          icon={BookOpen}
          title="No knowledge records found"
          description="Try clearing your filters or add a new FAQ entry for local matching."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                <tr>
                  <th className="px-3.5 py-2.5">Ref ID</th>
                  <th className="px-3.5 py-2.5">Question</th>
                  <th className="px-3.5 py-2.5">Category</th>
                  <th className="px-3.5 py-2.5">Hours Window</th>
                  <th className="px-3.5 py-2.5">Location</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5">Hits</th>
                  <th className="px-3.5 py-2.5">Updated</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[var(--bg-subtle)]/50">
                    <td className="px-3.5 py-2.5 font-semibold text-navy-800 dark:text-aqua-300 whitespace-nowrap">
                      {item.refId}
                    </td>
                    <td className="max-w-[300px] px-3.5 py-2.5">
                      <div className="font-medium text-[var(--text-primary)] line-clamp-1">{item.question}</div>
                      <div className="text-[11px] text-[var(--text-muted)] line-clamp-1">{item.answer}</div>
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">{item.serviceCategory}</td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">{item.hours}h</td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      {item.locationId === 'all'
                        ? 'All Branches'
                        : branches.find((b) => b.id === item.locationId)?.city ?? '—'}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <Badge variant={item.active ? 'success' : 'neutral'}>
                        {item.active ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="px-3.5 py-2.5 font-medium">{item.usageCount}</td>
                    <td className="px-3.5 py-2.5 text-[var(--text-muted)] whitespace-nowrap">
                      {formatDate(item.updatedAt, settings.dateFormat)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <Button size="sm" variant="ghost" onClick={() => setDetail(item)} aria-label="View details">
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      {canEdit && (
                        <Button size="sm" variant="ghost" onClick={() => openEdit(item)} aria-label="Edit FAQ">
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canCreate && !item.archived && (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label="Duplicate FAQ"
                          onClick={() => {
                            const res = duplicateKnowledge(item.id);
                            if (res.ok && res.data) {
                              pushToast({ title: `Duplicated as ${res.data.refId}`, variant: 'info' });
                            }
                          }}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canArchive && (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={item.archived ? 'Restore FAQ' : 'Archive FAQ'}
                          onClick={() => {
                            archiveKnowledge(item.id, !item.archived);
                            pushToast({ title: item.archived ? 'Restored FAQ' : 'Archived FAQ', variant: 'info' });
                          }}
                        >
                          {item.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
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

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.refId}` : 'Add Business Knowledge FAQ'}
        subtitle="Changes immediately take effect in the local rule matcher."
      >
        <form onSubmit={handleSave} className="space-y-3">
          <Field label="Question" required>
            <input value={question} onChange={(e) => setQuestion(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Answer" required>
            <textarea rows={3} value={answer} onChange={(e) => setAnswer(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Local Match Keywords (comma separated)" hint="e.g. dental, cleaning, scaling, fee">
            <input value={keywordsStr} onChange={(e) => setKeywordsStr(e.target.value)} className={inputClass} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Service Category">
              <select
                value={serviceCategory}
                onChange={(e) => setServiceCategory(e.target.value as ServiceCategory)}
                className={inputClass}
              >
                {SERVICE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="SLA / Hours Window" required>
              <input type="number" min={0} value={hours} onChange={(e) => setHours(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Location">
              <select value={locationId} onChange={(e) => setLocationId(e.target.value)} className={inputClass}>
                <option value="all">All Branches</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.city}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Policy / Note">
            <input value={policy} onChange={(e) => setPolicy(e.target.value)} className={inputClass} />
          </Field>
          <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            Active for deterministic local matching
          </label>
          {formError && <p className="text-xs font-medium text-rose-600">{formError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">{editing ? 'Save Changes' : 'Create FAQ'}</Button>
          </div>
        </form>
      </Modal>

      {/* Detail Drawer */}
      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? `${detail.refId} · Knowledge Detail` : ''}
        subtitle={detail?.serviceCategory}
      >
        {detail && (
          <div className="space-y-4 text-xs">
            <div>
              <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">Question</div>
              <p className="mt-1 text-sm font-semibold">{detail.question}</p>
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">Approved Local Answer</div>
              <p className="mt-1 rounded-lg bg-[var(--bg-subtle)] p-3 leading-relaxed text-[var(--text-secondary)]">
                {detail.answer}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] text-[var(--text-muted)]">SLA / Hours</div>
                <div className="font-semibold">{detail.hours} hours</div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--text-muted)]">Match Usage</div>
                <div className="font-semibold">{detail.usageCount} local matches</div>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--text-muted)]">Policy</div>
              <div className="mt-0.5 font-medium">{detail.policy || '—'}</div>
            </div>
            <div>
              <div className="mb-1 text-[11px] text-[var(--text-muted)]">Keywords</div>
              <div className="flex flex-wrap gap-1.5">
                {detail.keywords.map((kw) => (
                  <Badge key={kw} variant="aqua">#{kw}</Badge>
                ))}
              </div>
            </div>
            <div className="border-t border-[var(--border-color)] pt-3">
              <div className="mb-2 font-semibold text-[var(--text-secondary)]">
                Linked Simulated Calls ({linkedCalls.length})
              </div>
              {linkedCalls.length === 0 ? (
                <p className="text-[var(--text-muted)]">No simulated calls linked yet.</p>
              ) : (
                <div className="space-y-2">
                  {linkedCalls.map((c) => (
                    <div key={c.id} className="rounded-lg border border-[var(--border-color)] p-2.5">
                      <div className="flex justify-between font-semibold">
                        <span>{c.refId} · {c.callerAlias}</span>
                        <span>{c.confidenceScore}/100</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)] line-clamp-2">{c.inputText}</p>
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
