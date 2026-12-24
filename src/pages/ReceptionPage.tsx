import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  Archive,
  CalendarClock,
  CheckCircle2,
  Clock,
  Headphones,
  List,
  MessageSquare,
  Plus,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { useVoiceDeskStore } from '../store/useVoiceDeskStore';
import { DEMO_SCENARIOS, SERVICE_CATEGORIES } from '../data/seed';
import { findDuplicateEnquiryByPhone, suggestAvailableSlots } from '../lib/selectors';
import { hasPermission } from '../lib/permissions';
import {
  cn,
  formatCurrencyINR,
  formatDateTime,
  formatDurationSeconds,
  formatTimeOnly,
  toLocalDateInput,
} from '../lib/utils';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  SimBadge,
  inputClass,
  statusVariant,
} from '../components/shared/UiPrimitives';

export function ReceptionPage() {
  const {
    calls,
    branches,
    staff,
    services,
    enquiries,
    appointments,
    settings,
    activeBranchId,
    activeRole,
    createSimulatedCall,
    updateCallDraft,
    appendCallStaffReply,
    archiveCall,
    addEnquiry,
    bookAppointment,
    createEscalation,
    pushToast,
  } = useVoiceDeskStore();

  const canCreate = hasPermission(activeRole, 'reception', 'create');
  const canEdit = hasPermission(activeRole, 'reception', 'edit');
  const canArchive = hasPermission(activeRole, 'reception', 'archive');

  const [viewMode, setViewMode] = useState<'workspace' | 'table'>('workspace');
  const [selectedCallId, setSelectedCallId] = useState<string>(calls[0]?.id ?? '');
  const [search, setSearch] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);

  // New simulated call modal
  const [newCallOpen, setNewCallOpen] = useState(false);
  const [scenarioId, setScenarioId] = useState(DEMO_SCENARIOS[0].id);
  const [callerAlias, setCallerAlias] = useState(DEMO_SCENARIOS[0].callerAlias);
  const [callerPhone, setCallerPhone] = useState(DEMO_SCENARIOS[0].callerPhone);
  const [callBranchId, setCallBranchId] = useState(DEMO_SCENARIOS[0].branchId);
  const [inputText, setInputText] = useState(DEMO_SCENARIOS[0].inputText);
  const [newCallErr, setNewCallErr] = useState('');

  // Inline reply state
  const [draftText, setDraftText] = useState('');
  const [replyNote, setReplyNote] = useState('');

  // Scheduling side panel state
  const [slotServiceId, setSlotServiceId] = useState(services[0]?.id ?? '');
  const [slotStaffId, setSlotStaffId] = useState(staff[2]?.id ?? staff[0]?.id ?? '');
  const [slotDate, setSlotDate] = useState('2026-12-25');
  const [selectedSlotIso, setSelectedSlotIso] = useState('');

  // Capture contact modal
  const [captureOpen, setCaptureOpen] = useState(false);
  const [capName, setCapName] = useState('');
  const [capPhone, setCapPhone] = useState('');
  const [capIntent, setCapIntent] = useState('');
  const [capCategory, setCapCategory] = useState<(typeof SERVICE_CATEGORIES)[number]>('General Consultation');
  const [capPriority, setCapPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [capAllowDup, setCapAllowDup] = useState(false);
  const [capErr, setCapErr] = useState('');

  // Escalate modal
  const [escOpen, setEscOpen] = useState(false);
  const [escIssue, setEscIssue] = useState('');
  const [escOwner, setEscOwner] = useState(staff[0]?.id ?? '');
  const [escPriority, setEscPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('high');
  const [escDue, setEscDue] = useState(toLocalDateInput());

  const filteredCalls = useMemo(() => {
    const q = search.trim().toLowerCase();
    return calls.filter((c) => {
      if (c.archived !== showArchived) return false;
      if (activeBranchId !== 'all' && c.branchId !== activeBranchId) return false;
      if (outcomeFilter !== 'all' && c.outcome !== outcomeFilter) return false;
      if (q && !`${c.refId} ${c.callerAlias} ${c.inputText} ${c.category} ${c.confidenceLabel}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [calls, showArchived, activeBranchId, outcomeFilter, search]);

  const activeCall = calls.find((c) => c.id === selectedCallId) ?? filteredCalls[0];

  const selectedService = services.find((s) => s.id === slotServiceId) ?? services[0];
  const availableSlots = useMemo(() => {
    if (!slotStaffId || !slotDate || !selectedService) return [];
    return suggestAvailableSlots(
      appointments,
      slotStaffId,
      slotDate,
      selectedService.defaultDurationMin,
      9,
      19,
    ).slice(0, 12);
  }, [appointments, slotStaffId, slotDate, selectedService]);

  const dupEnquiries = useMemo(
    () => findDuplicateEnquiryByPhone(enquiries, capPhone),
    [enquiries, capPhone],
  );

  const loadScenario = (id: string) => {
    setScenarioId(id);
    const sc = DEMO_SCENARIOS.find((s) => s.id === id);
    if (sc) {
      setCallerAlias(sc.callerAlias);
      setCallerPhone(sc.callerPhone);
      setCallBranchId(sc.branchId);
      setInputText(sc.inputText);
    }
  };

  const handleRunSimulation = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createSimulatedCall({
      scenarioId,
      callerAlias,
      callerPhone,
      branchId: callBranchId,
      inputText,
      handledByStaffId: staff[3]?.id ?? staff[0]?.id ?? '',
    });
    if (!res.ok || !res.data) {
      setNewCallErr(res.error || 'Could not simulate call.');
      return;
    }
    setNewCallErr('');
    setNewCallOpen(false);
    setSelectedCallId(res.data.id);
    setDraftText(res.data.draftReply);
    pushToast({
      title: `Simulated ${res.data.refId}`,
      description: `Local rule score: ${res.data.confidenceScore}/100 (${res.data.confidenceLabel})`,
      variant: 'success',
    });
  };

  const openCaptureModal = () => {
    if (!activeCall) return;
    setCapName(activeCall.callerAlias);
    setCapPhone(activeCall.callerPhone ?? '');
    setCapIntent(activeCall.inputText.slice(0, 90));
    setCapCategory(activeCall.category);
    setCapPriority(activeCall.confidenceLabel === 'Unmatched' ? 'high' : 'medium');
    setCapAllowDup(false);
    setCapErr('');
    setCaptureOpen(true);
  };

  const handleCaptureEnquiry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCall) return;
    const res = addEnquiry({
      caller: capName,
      contact: capPhone,
      intent: capIntent,
      category: capCategory,
      branchId: activeCall.branchId,
      notes: `Captured from simulated call ${activeCall.refId}.`,
      priority: capPriority,
      assignedStaffId: activeCall.handledByStaffId,
      followUpDate: toLocalDateInput(),
      sourceCallId: activeCall.id,
      allowDuplicate: capAllowDup,
    });
    if (!res.ok || !res.data) {
      setCapErr(res.error || 'Validation failed.');
      return;
    }
    setCaptureOpen(false);
    pushToast({
      title: `Enquiry ${res.data.refId} captured`,
      description: res.warning ?? `Linked to ${activeCall.refId}.`,
      variant: res.warning ? 'warning' : 'success',
    });
  };

  const handleQuickBook = () => {
    if (!activeCall || !selectedSlotIso || !selectedService) {
      pushToast({ title: 'Select an available slot first', variant: 'warning' });
      return;
    }
    const phone = activeCall.callerPhone || '+91 98400 00000';
    const res = bookAppointment({
      serviceId: selectedService.id,
      contactName: activeCall.callerAlias,
      contactPhone: phone,
      assignedStaffId: slotStaffId,
      branchId: activeCall.branchId,
      startTime: selectedSlotIso,
      durationMin: selectedService.defaultDurationMin,
      notes: `Booked from Simulated Reception (${activeCall.refId}).`,
      enquiryId: activeCall.linkedEnquiryId,
      sourceCallId: activeCall.id,
    });
    if (!res.ok || !res.data) {
      pushToast({ title: 'Booking blocked', description: res.error, variant: 'error' });
      return;
    }
    setSelectedSlotIso('');
    pushToast({
      title: `Booked ${res.data.refId}`,
      description: `${activeCall.callerAlias} scheduled for ${selectedService.name}.`,
      variant: 'success',
    });
  };

  const handleEscalate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCall) return;
    const res = createEscalation({
      conversationId: activeCall.id,
      issue: escIssue || activeCall.inputText.slice(0, 120),
      category: activeCall.category,
      branchId: activeCall.branchId,
      ownerStaffId: escOwner,
      dueDate: escDue,
      priority: escPriority,
    });
    if (!res.ok || !res.data) {
      pushToast({ title: 'Could not escalate', description: res.error, variant: 'error' });
      return;
    }
    setEscOpen(false);
    pushToast({
      title: `Escalated as ${res.data.refId}`,
      description: 'Routed to human review queue.',
      variant: 'warning',
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Simulated Reception"
        description="Text-based call inbox powered by transparent local keyword rules — no real calls or speech recognition."
        badge={<SimBadge />}
        actions={
          <>
            <div className="inline-flex rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('workspace')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium',
                  viewMode === 'workspace' ? 'bg-navy-900 text-white dark:bg-aqua-500 dark:text-navy-950' : 'text-[var(--text-secondary)]',
                )}
              >
                <MessageSquare className="h-3.5 w-3.5" /> Workspace
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium',
                  viewMode === 'table' ? 'bg-navy-900 text-white dark:bg-aqua-500 dark:text-navy-950' : 'text-[var(--text-secondary)]',
                )}
              >
                <List className="h-3.5 w-3.5" /> Inbox Table
              </button>
            </div>
            {canCreate && (
              <Button variant="primary" onClick={() => setNewCallOpen(true)}>
                <Plus className="h-4 w-4" /> Simulate New Call
              </Button>
            )}
          </>
        }
      />

      {/* Filter Bar */}
      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[210px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search caller, reference ID, or transcript…"
              className={cn(inputClass, 'py-1.5 pl-9 text-xs')}
            />
          </div>
          <select
            value={outcomeFilter}
            onChange={(e) => setOutcomeFilter(e.target.value)}
            aria-label="Filter by outcome"
            className={cn(inputClass, 'w-auto py-1.5 text-xs')}
          >
            <option value="all">All outcomes</option>
            <option value="draft">Draft</option>
            <option value="answered_local">Answered Local</option>
            <option value="enquiry_captured">Enquiry Captured</option>
            <option value="appointment_booked">Appointment Booked</option>
            <option value="escalated">Escalated</option>
          </select>
          <Button
            variant={showArchived ? 'navy' : 'secondary'}
            size="sm"
            onClick={() => setShowArchived(!showArchived)}
          >
            <Archive className="h-3.5 w-3.5" />
            {showArchived ? 'Showing Archived' : 'Archived'}
          </Button>
        </div>
      </Card>

      {viewMode === 'workspace' ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Left: Simulated Call Queue */}
          <Card className="flex max-h-[680px] flex-col overflow-hidden xl:col-span-3">
            <div className="border-b border-[var(--border-color)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-secondary)]">
              Call Queue ({filteredCalls.length})
            </div>
            <div className="flex-1 divide-y divide-[var(--border-color)] overflow-y-auto">
              {filteredCalls.length === 0 ? (
                <div className="p-4 text-center text-xs text-[var(--text-muted)]">No matching calls.</div>
              ) : (
                filteredCalls.map((call) => {
                  const selected = activeCall?.id === call.id;
                  return (
                    <button
                      key={call.id}
                      type="button"
                      onClick={() => {
                        setSelectedCallId(call.id);
                        setDraftText(call.draftReply);
                        setSlotDate('2026-12-25');
                        setSelectedSlotIso('');
                      }}
                      className={cn(
                        'w-full px-3.5 py-3 text-left transition-colors',
                        selected
                          ? 'bg-aqua-50/90 ring-l-2 ring-aqua-600 dark:bg-aqua-500/15'
                          : 'hover:bg-[var(--bg-subtle)]',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-navy-800 dark:text-aqua-300">
                          {call.refId}
                        </span>
                        <Badge variant={statusVariant(call.confidenceLabel)}>
                          {call.confidenceLabel} · {call.confidenceScore}
                        </Badge>
                      </div>
                      <div className="mt-1 truncate text-xs font-semibold text-[var(--text-primary)]">
                        {call.callerAlias}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-muted)]">
                        {call.inputText}
                      </p>
                      <div className="mt-1.5 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                        <span className="capitalize">{call.outcome.replace('_', ' ')}</span>
                        <span>{formatDurationSeconds(call.responseTimeEstimateSec)} est.</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </Card>

          {/* Center: Conversation Workspace */}
          <Card className="flex flex-col overflow-hidden xl:col-span-6">
            {!activeCall ? (
              <div className="p-6">
                <EmptyState
                  icon={Headphones}
                  title="Select or simulate a call"
                  description="Choose a conversation from the queue or run a new local rule simulation."
                  action={
                    canCreate ? (
                      <Button variant="primary" onClick={() => setNewCallOpen(true)}>
                        Simulate New Call
                      </Button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <>
                {/* Conversation Header */}
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-color)] bg-[var(--bg-subtle)]/50 px-4 py-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-bold">{activeCall.callerAlias}</span>
                      <Badge variant="navy">{activeCall.refId}</Badge>
                      <Badge variant={statusVariant(activeCall.outcome)}>
                        {activeCall.outcome.replace('_', ' ')}
                      </Badge>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {activeCall.callerPhone || 'No phone captured'} •{' '}
                      {branches.find((b) => b.id === activeCall.branchId)?.name ?? 'Branch'} •{' '}
                      {formatDateTime(activeCall.createdAt, settings.dateFormat)}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canEdit && (
                      <Button size="sm" variant="secondary" onClick={openCaptureModal}>
                        <UserPlus className="h-3.5 w-3.5" /> Capture Contact
                      </Button>
                    )}
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEscIssue(activeCall.inputText.slice(0, 120));
                          setEscOpen(true);
                        }}
                      >
                        <AlertOctagon className="h-3.5 w-3.5 text-rose-500" /> Escalate
                      </Button>
                    )}
                  </div>
                </div>

                {/* Transcript Thread */}
                <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
                  {activeCall.transcript.map((msg, i) => (
                    <div
                      key={i}
                      className={cn(
                        'max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed',
                        msg.speaker === 'caller'
                          ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)] rounded-tl-sm'
                          : msg.speaker === 'voicedesk_sim'
                            ? 'ml-auto border border-aqua-500/25 bg-aqua-50 text-navy-900 rounded-tr-sm dark:bg-aqua-500/15 dark:text-aqua-50'
                            : 'ml-auto bg-navy-900 text-white rounded-tr-sm',
                      )}
                    >
                      <div className="mb-1 flex items-center justify-between gap-4 text-[10px] font-semibold opacity-75">
                        <span>
                          {msg.speaker === 'caller'
                            ? activeCall.callerAlias
                            : msg.speaker === 'voicedesk_sim'
                              ? 'LEO VoiceDesk (Simulated Local Rule)'
                              : 'Staff Reply (Local Note)'}
                        </span>
                        <span>{formatTimeOnly(msg.timestamp)}</span>
                      </div>
                      <p>{msg.text}</p>
                    </div>
                  ))}

                  {/* Transparent Rule Match Explanation Box */}
                  <div className="rounded-xl border border-aqua-500/30 bg-navy-50/70 p-3 text-xs dark:bg-navy-900/70">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-semibold text-navy-900 dark:text-aqua-300">
                        <Sparkles className="h-3.5 w-3.5 text-aqua-600 dark:text-aqua-400" />
                        Deterministic Rule Breakdown
                      </div>
                      <Badge variant={statusVariant(activeCall.confidenceLabel)}>
                        {activeCall.confidenceLabel}: {activeCall.confidenceScore}/100
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                      {activeCall.matchExplanation.formulaSummary}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {activeCall.matchExplanation.matchedKeywords.length > 0 ? (
                        activeCall.matchExplanation.matchedKeywords.map((kw) => (
                          <span
                            key={kw}
                            className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-aqua-700 ring-1 ring-aqua-200 dark:bg-navy-800 dark:text-aqua-300 dark:ring-aqua-500/30"
                          >
                            #{kw}
                          </span>
                        ))
                      ) : (
                        <span className="text-[10px] italic text-[var(--text-muted)]">No rule keywords matched</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Editable Draft & Staff Note */}
                <div className="space-y-2 border-t border-[var(--border-color)] bg-[var(--bg-subtle)]/35 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      Editable Simulated Reply Draft
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)]">Saved locally only — not sent externally</span>
                  </div>
                  <textarea
                    rows={2}
                    value={draftText || activeCall.draftReply}
                    onChange={(e) => setDraftText(e.target.value)}
                    disabled={!canEdit}
                    className={cn(inputClass, 'text-xs')}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-1 gap-1.5">
                      <input
                        value={replyNote}
                        onChange={(e) => setReplyNote(e.target.value)}
                        placeholder="Add staff note to transcript…"
                        disabled={!canEdit}
                        className={cn(inputClass, 'py-1.5 text-xs')}
                      />
                      {canEdit && (
                        <Button
                          size="sm"
                          variant="navy"
                          onClick={() => {
                            if (!replyNote.trim()) return;
                            appendCallStaffReply(activeCall.id, replyNote);
                            setReplyNote('');
                            pushToast({ title: 'Staff note appended locally', variant: 'info' });
                          }}
                        >
                          <Send className="h-3.5 w-3.5" /> Log
                        </Button>
                      )}
                    </div>
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          updateCallDraft(activeCall.id, draftText || activeCall.draftReply, 'answered_local');
                          pushToast({ title: 'Draft saved locally', variant: 'success' });
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Save Draft
                      </Button>
                    )}
                  </div>
                </div>
              </>
            )}
          </Card>

          {/* Right: Scheduling Side Panel */}
          <Card className="flex flex-col overflow-hidden xl:col-span-3">
            <div className="flex items-center gap-2 border-b border-[var(--border-color)] bg-navy-900 px-3.5 py-2.5 text-xs font-semibold text-white">
              <CalendarClock className="h-4 w-4 text-aqua-300" />
              Scheduling Side Panel
            </div>
            <div className="space-y-3 p-3.5">
              <p className="text-[11px] text-[var(--text-muted)]">
                Check real staff availability and book directly from the active call.
              </p>
              <Field label="Service">
                <select
                  value={slotServiceId}
                  onChange={(e) => {
                    setSlotServiceId(e.target.value);
                    setSelectedSlotIso('');
                  }}
                  className={cn(inputClass, 'py-1.5 text-xs')}
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.defaultDurationMin}m · {formatCurrencyINR(s.feeInr)})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Assigned Staff">
                <select
                  value={slotStaffId}
                  onChange={(e) => {
                    setSlotStaffId(e.target.value);
                    setSelectedSlotIso('');
                  }}
                  className={cn(inputClass, 'py-1.5 text-xs')}
                >
                  {staff.filter((s) => s.active).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Preferred Date">
                <input
                  type="date"
                  value={slotDate}
                  onChange={(e) => {
                    setSlotDate(e.target.value);
                    setSelectedSlotIso('');
                  }}
                  className={cn(inputClass, 'py-1.5 text-xs')}
                />
              </Field>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
                  <span>Available Slots</span>
                  <span className="text-aqua-600 dark:text-aqua-300">{availableSlots.length} open</span>
                </div>
                {availableSlots.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[var(--border-color)] p-3 text-center text-[11px] text-[var(--text-muted)]">
                    No open slots on this date.
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5">
                    {availableSlots.map((iso) => {
                      const active = selectedSlotIso === iso;
                      return (
                        <button
                          key={iso}
                          type="button"
                          onClick={() => setSelectedSlotIso(iso)}
                          className={cn(
                            'rounded-lg border px-1.5 py-1.5 text-[11px] font-medium transition-colors',
                            active
                              ? 'border-aqua-600 bg-aqua-600 text-white dark:border-aqua-400 dark:bg-aqua-500 dark:text-navy-950'
                              : 'border-[var(--border-color)] hover:border-aqua-400 hover:bg-aqua-50 dark:hover:bg-aqua-500/10',
                          )}
                        >
                          {formatTimeOnly(iso)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <Button
                variant="primary"
                className="w-full"
                disabled={!activeCall || !selectedSlotIso || !canEdit}
                onClick={handleQuickBook}
              >
                <Clock className="h-3.5 w-3.5" />
                {selectedSlotIso
                  ? `Book ${formatTimeOnly(selectedSlotIso)}`
                  : 'Select a Slot to Book'}
              </Button>

              {activeCall && (
                <div className="space-y-1.5 border-t border-[var(--border-color)] pt-3 text-[11px]">
                  <div className="font-semibold text-[var(--text-secondary)]">Linked Records</div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Enquiry</span>
                    <span className="font-medium">{activeCall.linkedEnquiryId ? 'Captured' : 'Not yet'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Appointment</span>
                    <span className="font-medium">{activeCall.linkedAppointmentId ? 'Booked' : 'None'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Escalation</span>
                    <span className="font-medium">{activeCall.linkedEscalationId ? 'Routed' : 'None'}</span>
                  </div>
                </div>
              )}
            </div>
          </Card>
        </div>
      ) : (
        /* Table View */
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                <tr>
                  <th className="px-3.5 py-2.5">Ref ID</th>
                  <th className="px-3.5 py-2.5">Scenario</th>
                  <th className="px-3.5 py-2.5">Caller Alias</th>
                  <th className="px-3.5 py-2.5">Input Text</th>
                  <th className="px-3.5 py-2.5">Category</th>
                  <th className="px-3.5 py-2.5">Confidence</th>
                  <th className="px-3.5 py-2.5">Outcome</th>
                  <th className="px-3.5 py-2.5">Updated</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {filteredCalls.map((c) => (
                  <tr key={c.id} className="hover:bg-[var(--bg-subtle)]/50">
                    <td className="px-3.5 py-2.5 font-semibold text-navy-800 dark:text-aqua-300">{c.refId}</td>
                    <td className="px-3.5 py-2.5 text-[var(--text-muted)]">{c.scenarioId}</td>
                    <td className="px-3.5 py-2.5 font-medium">{c.callerAlias}</td>
                    <td className="max-w-[260px] truncate px-3.5 py-2.5 text-[var(--text-secondary)]">{c.inputText}</td>
                    <td className="px-3.5 py-2.5">{c.category}</td>
                    <td className="px-3.5 py-2.5">
                      <Badge variant={statusVariant(c.confidenceLabel)}>
                        {c.confidenceLabel} ({c.confidenceScore})
                      </Badge>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <Badge variant={statusVariant(c.outcome)}>{c.outcome.replace('_', ' ')}</Badge>
                    </td>
                    <td className="px-3.5 py-2.5 text-[var(--text-muted)]">
                      {formatDateTime(c.updatedAt, settings.dateFormat)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setSelectedCallId(c.id);
                          setViewMode('workspace');
                        }}
                      >
                        Open
                      </Button>
                      {canArchive && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            archiveCall(c.id, !c.archived);
                            pushToast({ title: c.archived ? 'Call restored' : 'Call archived', variant: 'info' });
                          }}
                        >
                          {c.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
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

      {/* Simulate New Call Modal */}
      <Modal
        open={newCallOpen}
        onClose={() => setNewCallOpen(false)}
        title="Simulate New Reception Call"
        subtitle="Runs local deterministic keyword rules — zero external AI or telephony."
      >
        <form onSubmit={handleRunSimulation} className="space-y-3">
          <Field label="Load Sample Scenario">
            <select
              value={scenarioId}
              onChange={(e) => loadScenario(e.target.value)}
              className={inputClass}
            >
              {DEMO_SCENARIOS.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.id}: {sc.title}
                </option>
              ))}
              <option value="CUSTOM">Custom caller message</option>
            </select>
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Caller Alias" required>
              <input value={callerAlias} onChange={(e) => setCallerAlias(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Caller Phone (Optional)">
              <input value={callerPhone} onChange={(e) => setCallerPhone(e.target.value)} className={inputClass} placeholder="+91 98401 00000" />
            </Field>
          </div>
          <Field label="Branch">
            <select value={callBranchId} onChange={(e) => setCallBranchId(e.target.value)} className={inputClass}>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Simulated Caller Message" required>
            <textarea rows={3} value={inputText} onChange={(e) => setInputText(e.target.value)} className={inputClass} />
          </Field>
          {newCallErr && <p className="text-xs font-medium text-rose-600">{newCallErr}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setNewCallOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">
              <Sparkles className="h-3.5 w-3.5" /> Run Local Rule Match
            </Button>
          </div>
        </form>
      </Modal>

      {/* Capture Contact Modal */}
      <Modal
        open={captureOpen}
        onClose={() => setCaptureOpen(false)}
        title="Capture Contact as Enquiry"
        subtitle="Automatically checks for duplicate phone numbers before saving."
      >
        <form onSubmit={handleCaptureEnquiry} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Caller Name" required>
              <input value={capName} onChange={(e) => setCapName(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Phone Contact" required>
              <input value={capPhone} onChange={(e) => setCapPhone(e.target.value)} className={inputClass} placeholder="+91 98401 55219" />
            </Field>
          </div>
          {dupEnquiries.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
              <div className="font-semibold">
                Duplicate phone match: {dupEnquiries[0].refId} ({dupEnquiries[0].caller})
              </div>
              <label className="mt-1.5 flex items-center gap-2">
                <input type="checkbox" checked={capAllowDup} onChange={(e) => setCapAllowDup(e.target.checked)} />
                Save as a separate follow-up enquiry anyway
              </label>
            </div>
          )}
          <Field label="Intent" required>
            <input value={capIntent} onChange={(e) => setCapIntent(e.target.value)} className={inputClass} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Category">
              <select value={capCategory} onChange={(e) => setCapCategory(e.target.value as (typeof SERVICE_CATEGORIES)[number])} className={inputClass}>
                {SERVICE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Priority">
              <select value={capPriority} onChange={(e) => setCapPriority(e.target.value as typeof capPriority)} className={inputClass}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </Field>
          </div>
          {capErr && <p className="text-xs font-medium text-rose-600">{capErr}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCaptureOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Save Enquiry</Button>
          </div>
        </form>
      </Modal>

      {/* Escalate Modal */}
      <Modal
        open={escOpen}
        onClose={() => setEscOpen(false)}
        title="Escalate to Human Review"
        subtitle="Creates a tracked task in Escalations & Tasks linked to this call."
      >
        <form onSubmit={handleEscalate} className="space-y-3">
          <Field label="Issue Summary" required>
            <textarea rows={2} value={escIssue} onChange={(e) => setEscIssue(e.target.value)} className={inputClass} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Owner">
              <select value={escOwner} onChange={(e) => setEscOwner(e.target.value)} className={inputClass}>
                {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="Priority">
              <select value={escPriority} onChange={(e) => setEscPriority(e.target.value as typeof escPriority)} className={inputClass}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </Field>
            <Field label="Due Date">
              <input type="date" value={escDue} onChange={(e) => setEscDue(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEscOpen(false)}>Cancel</Button>
            <Button variant="danger" type="submit">Create Escalation</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
