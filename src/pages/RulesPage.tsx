import { useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Edit3,
  FlaskConical,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useVoiceDeskStore } from '../store/useVoiceDeskStore';
import { SERVICE_CATEGORIES } from '../data/seed';
import { hasPermission } from '../lib/permissions';
import { cn, formatDateTime } from '../lib/utils';
import type { ReceptionRule, RuleActionType, ServiceCategory } from '../types/models';
import type { MatchResult } from '../lib/matcher';
import {
  Badge,
  Button,
  Card,
  Field,
  Modal,
  PageHeader,
  SimBadge,
  inputClass,
  statusVariant,
} from '../components/shared/UiPrimitives';

const RULE_ACTIONS: Array<{ value: RuleActionType; label: string }> = [
  { value: 'auto_draft', label: 'Auto Draft Reply' },
  { value: 'offer_booking', label: 'Offer Booking Slot' },
  { value: 'share_hours', label: 'Share Operating Hours' },
  { value: 'request_contact', label: 'Request Contact Info' },
  { value: 'escalate_human', label: 'Escalate to Human' },
];

export function RulesPage() {
  const {
    rules,
    ruleEvents,
    knowledge,
    settings,
    activeRole,
    addRule,
    updateRule,
    reorderRulePriority,
    archiveRule,
    logRuleSandboxTest,
    pushToast,
  } = useVoiceDeskStore();

  const canCreate = hasPermission(activeRole, 'rules', 'create');
  const canEdit = hasPermission(activeRole, 'rules', 'edit');
  const canArchive = hasPermission(activeRole, 'rules', 'archive');

  // Sandbox tester
  const [testInput, setTestInput] = useState(
    'Hi, what are your opening hours on Sunday and can I book a dental cleaning?',
  );
  const [testResult, setTestResult] = useState<MatchResult | null>(null);

  // Modal state
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ReceptionRule | null>(null);
  const [ruleName, setRuleName] = useState('');
  const [keywordsStr, setKeywordsStr] = useState('');
  const [category, setCategory] = useState<ServiceCategory>('General Consultation');
  const [priority, setPriority] = useState('1');
  const [suggestedAnswer, setSuggestedAnswer] = useState('');
  const [linkedKnowledgeId, setLinkedKnowledgeId] = useState('');
  const [action, setAction] = useState<RuleActionType>('auto_draft');
  const [availability, setAvailability] = useState('24×7 Local Rule');
  const [active, setActive] = useState(true);
  const [err, setErr] = useState('');

  const sortedRules = useMemo(
    () =>
      rules
        .filter((r) => r.archived === showArchived)
        .sort((a, b) => a.priority - b.priority),
    [rules, showArchived],
  );

  const openCreate = () => {
    setEditing(null);
    setRuleName('');
    setKeywordsStr('');
    setCategory('General Consultation');
    setPriority(String(rules.length + 1));
    setSuggestedAnswer('');
    setLinkedKnowledgeId('');
    setAction('auto_draft');
    setAvailability('24×7 Local Rule');
    setActive(true);
    setErr('');
    setModalOpen(true);
  };

  const openEdit = (r: ReceptionRule) => {
    setEditing(r);
    setRuleName(r.ruleName);
    setKeywordsStr(r.keywords.join(', '));
    setCategory(r.category);
    setPriority(String(r.priority));
    setSuggestedAnswer(r.suggestedAnswer);
    setLinkedKnowledgeId(r.linkedKnowledgeId ?? '');
    setAction(r.action);
    setAvailability(r.availability);
    setActive(r.active);
    setErr('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const kws = keywordsStr
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (!ruleName.trim() || kws.length === 0) {
      setErr('Rule name and at least one keyword are required.');
      return;
    }
    const payload = {
      ruleName: ruleName.trim(),
      keywords: kws,
      category,
      priority: Math.max(1, Number(priority) || 1),
      suggestedAnswer: suggestedAnswer.trim(),
      linkedKnowledgeId: linkedKnowledgeId || undefined,
      action,
      availability: availability.trim() || '24×7 Local Rule',
      active,
    };
    if (editing) {
      updateRule(editing.id, payload);
      pushToast({ title: `Updated ${editing.refId}`, variant: 'success' });
    } else {
      const res = addRule(payload);
      if (res.ok && res.data) pushToast({ title: `Created ${res.data.refId}`, variant: 'success' });
    }
    setModalOpen(false);
  };

  const runSandbox = () => {
    if (!testInput.trim()) return;
    const res = logRuleSandboxTest(testInput, 'all');
    setTestResult(res);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Reception Rules & Analytics"
        description="Configure deterministic keyword rules, tune priority order, and test matches in the local sandbox."
        badge={<SimBadge label="Deterministic Engine" />}
        actions={
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={showArchived ? 'navy' : 'secondary'}
              onClick={() => setShowArchived(!showArchived)}
            >
              <Archive className="h-3.5 w-3.5" />
              {showArchived ? 'Showing Archived' : 'Archived'}
            </Button>
            {canCreate && (
              <Button variant="primary" onClick={openCreate}>
                <Plus className="h-4 w-4" /> New Rule
              </Button>
            )}
          </div>
        }
      />

      {/* Interactive Test Sandbox */}
      <Card className="border-aqua-500/35 bg-gradient-to-br from-navy-50 to-white p-4 dark:from-navy-900 dark:to-navy-950">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-display text-sm font-bold text-navy-900 dark:text-aqua-300">
            <FlaskConical className="h-4 w-4 text-aqua-600 dark:text-aqua-400" />
            Local Rule Matching Test Sandbox
          </div>
          <SimBadge label="No external model" />
        </div>
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <input
            value={testInput}
            onChange={(e) => setTestInput(e.target.value)}
            placeholder="Type any sample caller sentence to test priority & score…"
            className={cn(inputClass, 'flex-1')}
          />
          <Button variant="primary" onClick={runSandbox}>
            <Sparkles className="h-4 w-4" /> Test Match
          </Button>
        </div>
        {testResult && (
          <div className="mt-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3.5 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold">
                Winner:{' '}
                <span className="text-aqua-700 dark:text-aqua-300">
                  {testResult.matchedRule?.ruleName ?? 'Fallback (No rule matched)'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={statusVariant(testResult.explanation.label)}>
                  {testResult.explanation.label} · {testResult.explanation.score}/100
                </Badge>
                <Badge variant="navy">
                  Action: {testResult.explanation.recommendedAction.replace('_', ' ')}
                </Badge>
              </div>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {testResult.explanation.formulaSummary}
            </p>
            <div className="rounded-lg bg-[var(--bg-subtle)] p-2.5 text-[11px]">
              <span className="font-semibold">Suggested draft: </span>
              {testResult.suggestedAnswer}
            </div>
          </div>
        )}
      </Card>

      {/* Rules Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
              <tr>
                <th className="px-3.5 py-2.5">Priority</th>
                <th className="px-3.5 py-2.5">Ref ID</th>
                <th className="px-3.5 py-2.5">Rule Name</th>
                <th className="px-3.5 py-2.5">Keywords</th>
                <th className="px-3.5 py-2.5">Action</th>
                <th className="px-3.5 py-2.5">Availability</th>
                <th className="px-3.5 py-2.5">Matches</th>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {sortedRules.map((r, idx) => (
                <tr key={r.id} className="hover:bg-[var(--bg-subtle)]/50">
                  <td className="px-3.5 py-2.5 whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      <span className="w-5 font-bold">#{r.priority}</span>
                      {canEdit && !showArchived && (
                        <>
                          <button
                            type="button"
                            disabled={idx === 0}
                            aria-label="Move priority up"
                            onClick={() => reorderRulePriority(r.id, 'up')}
                            className="rounded p-0.5 hover:bg-[var(--bg-subtle)] disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === sortedRules.length - 1}
                            aria-label="Move priority down"
                            onClick={() => reorderRulePriority(r.id, 'down')}
                            className="rounded p-0.5 hover:bg-[var(--bg-subtle)] disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5 font-semibold text-navy-800 dark:text-aqua-300">{r.refId}</td>
                  <td className="px-3.5 py-2.5 font-medium">{r.ruleName}</td>
                  <td className="max-w-[220px] px-3.5 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {r.keywords.slice(0, 4).map((kw) => (
                        <span key={kw} className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px]">{kw}</span>
                      ))}
                      {r.keywords.length > 4 && (
                        <span className="text-[10px] text-[var(--text-muted)]">+{r.keywords.length - 4}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5 capitalize whitespace-nowrap">{r.action.replace('_', ' ')}</td>
                  <td className="px-3.5 py-2.5 whitespace-nowrap text-[var(--text-muted)]">{r.availability}</td>
                  <td className="px-3.5 py-2.5 font-semibold">{r.eventLogCount}</td>
                  <td className="px-3.5 py-2.5">
                    <Badge variant={r.active ? 'success' : 'neutral'}>{r.active ? 'Active' : 'Paused'}</Badge>
                  </td>
                  <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    {canEdit && (
                      <Button size="sm" variant="ghost" onClick={() => openEdit(r)} aria-label="Edit rule">
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {canArchive && (
                      <Button size="sm" variant="ghost" onClick={() => archiveRule(r.id, !r.archived)}>
                        {r.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Rule Event Log */}
      <Card className="overflow-hidden">
        <div className="border-b border-[var(--border-color)] px-4 py-2.5 text-xs font-semibold text-[var(--text-secondary)]">
          Recent Simulated Rule Event Log ({ruleEvents.length})
        </div>
        <div className="max-h-64 overflow-y-auto divide-y divide-[var(--border-color)] text-xs">
          {ruleEvents.slice(0, 15).map((ev) => (
            <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
              <div className="min-w-0">
                <span className="font-semibold text-navy-800 dark:text-aqua-300">{ev.ruleName}</span>
                <p className="truncate text-[11px] text-[var(--text-muted)]">“{ev.inputPreview}”</p>
              </div>
              <div className="flex items-center gap-2 whitespace-nowrap">
                <Badge variant={statusVariant(ev.label)}>{ev.label} · {ev.score}</Badge>
                <span className="text-[10px] text-[var(--text-muted)]">{formatDateTime(ev.timestamp, settings.dateFormat)}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Create / Edit Rule Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.refId}` : 'Create Reception Rule'}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Field label="Rule Name" required>
                <input value={ruleName} onChange={(e) => setRuleName(e.target.value)} className={inputClass} />
              </Field>
            </div>
            <Field label="Priority (1 = highest)">
              <input type="number" min={1} value={priority} onChange={(e) => setPriority(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <Field label="Keywords (comma separated)" required hint="Supports single words and exact multi-word phrases.">
            <input value={keywordsStr} onChange={(e) => setKeywordsStr(e.target.value)} className={inputClass} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Category">
              <select value={category} onChange={(e) => setCategory(e.target.value as ServiceCategory)} className={inputClass}>
                {SERVICE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Recommended Action">
              <select value={action} onChange={(e) => setAction(e.target.value as RuleActionType)} className={inputClass}>
                {RULE_ACTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Link to Knowledge FAQ">
              <select value={linkedKnowledgeId} onChange={(e) => setLinkedKnowledgeId(e.target.value)} className={inputClass}>
                <option value="">None</option>
                {knowledge.filter((k) => !k.archived).map((k) => (
                  <option key={k.id} value={k.id}>{k.refId}: {k.question.slice(0, 42)}</option>
                ))}
              </select>
            </Field>
            <Field label="Availability Window">
              <input value={availability} onChange={(e) => setAvailability(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <Field label="Suggested Local Answer">
            <textarea rows={3} value={suggestedAnswer} onChange={(e) => setSuggestedAnswer(e.target.value)} className={inputClass} />
          </Field>
          <label className="flex items-center gap-2 text-xs font-medium">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            Rule active
          </label>
          {err && <p className="text-xs font-medium text-rose-600">{err}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">{editing ? 'Save Rule' : 'Create Rule'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
