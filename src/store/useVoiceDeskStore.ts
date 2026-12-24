import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  ActivityLogEntry,
  Appointment,
  AppointmentStatus,
  BusinessSettings,
  CallOutcome,
  Enquiry,
  EnquiryStage,
  Escalation,
  EscalationStatus,
  KnowledgeItem,
  ModuleKey,
  PriorityLevel,
  ReceptionRule,
  RoleKey,
  ServiceCategory,
  SimulatedCall,
  VoiceDeskDatabase,
} from '../types/models';
import { getInitialSeed, SCHEMA_VERSION } from '../data/seed';
import { runLocalMatcher } from '../lib/matcher';
import { checkAppointmentOverlap, findDuplicateEnquiryByPhone } from '../lib/selectors';
import { ROLE_META } from '../lib/permissions';
import { generateId, nextRefId } from '../lib/utils';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'info' | 'warning';
}

interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
  warning?: string;
}

interface VoiceDeskStore extends VoiceDeskDatabase {
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Global UI / Context
  setActiveRole: (role: RoleKey) => void;
  setActiveBranchId: (branchId: string) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleTheme: () => void;
  updateSettings: (partial: Partial<BusinessSettings>) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  // Knowledge CRUD
  addKnowledge: (input: Omit<KnowledgeItem, 'id' | 'refId' | 'createdAt' | 'updatedAt' | 'archived' | 'usageCount'>) => ActionResult<KnowledgeItem>;
  updateKnowledge: (id: string, patch: Partial<KnowledgeItem>) => ActionResult;
  archiveKnowledge: (id: string, archived: boolean) => ActionResult;
  duplicateKnowledge: (id: string) => ActionResult<KnowledgeItem>;

  // Reception Rules CRUD
  addRule: (input: Omit<ReceptionRule, 'id' | 'refId' | 'createdAt' | 'updatedAt' | 'archived' | 'eventLogCount'>) => ActionResult<ReceptionRule>;
  updateRule: (id: string, patch: Partial<ReceptionRule>) => ActionResult;
  reorderRulePriority: (id: string, direction: 'up' | 'down') => void;
  archiveRule: (id: string, archived: boolean) => ActionResult;
  logRuleSandboxTest: (inputText: string, branchId: string) => ReturnType<typeof runLocalMatcher>;

  // Simulated Reception
  createSimulatedCall: (input: {
    scenarioId: string;
    callerAlias: string;
    callerPhone?: string;
    branchId: string;
    inputText: string;
    handledByStaffId: string;
  }) => ActionResult<SimulatedCall>;
  updateCallDraft: (id: string, draftReply: string, outcome?: CallOutcome) => ActionResult;
  appendCallStaffReply: (id: string, text: string) => ActionResult;
  archiveCall: (id: string, archived: boolean) => ActionResult;

  // Enquiries & Contacts
  addEnquiry: (input: {
    caller: string;
    contact: string;
    email?: string;
    intent: string;
    category: ServiceCategory;
    branchId: string;
    notes: string;
    priority: PriorityLevel;
    assignedStaffId: string;
    followUpDate: string;
    stage?: EnquiryStage;
    sourceCallId?: string;
    allowDuplicate?: boolean;
  }) => ActionResult<Enquiry>;
  updateEnquiry: (id: string, patch: Partial<Enquiry>) => ActionResult;
  archiveEnquiry: (id: string, archived: boolean) => ActionResult;

  // Appointments (with real overlap validation)
  bookAppointment: (input: {
    serviceId: string;
    contactName: string;
    contactPhone: string;
    assignedStaffId: string;
    branchId: string;
    startTime: string;
    durationMin?: number;
    notes?: string;
    enquiryId?: string;
    sourceCallId?: string;
    status?: AppointmentStatus;
  }) => ActionResult<Appointment>;
  rescheduleAppointment: (id: string, newStartTime: string, newDurationMin?: number, newStaffId?: string) => ActionResult;
  updateAppointmentStatus: (id: string, status: AppointmentStatus, cancellationReason?: string) => ActionResult;
  archiveAppointment: (id: string, archived: boolean) => ActionResult;

  // Escalations
  createEscalation: (input: {
    conversationId: string;
    issue: string;
    category: ServiceCategory;
    branchId: string;
    ownerStaffId: string;
    dueDate: string;
    priority: PriorityLevel;
  }) => ActionResult<Escalation>;
  updateEscalation: (id: string, patch: Partial<Escalation>) => ActionResult;
  updateEscalationStatus: (id: string, status: EscalationStatus, resolutionNote?: string) => ActionResult;
  promoteEscalationToKnowledge: (escalationId: string, question: string, answer: string, keywords: string[]) => ActionResult<KnowledgeItem>;
  archiveEscalation: (id: string, archived: boolean) => ActionResult;

  // Backup / Restore / Reset
  exportDatabaseJson: () => string;
  importDatabaseJson: (raw: string) => ActionResult;
  resetDemoData: () => void;
}

function makeActivity(
  state: VoiceDeskDatabase,
  module: ModuleKey,
  entityRef: string,
  action: string,
  detail: string,
): ActivityLogEntry {
  const roleMeta = ROLE_META[state.activeRole];
  return {
    id: generateId('act'),
    timestamp: new Date().toISOString(),
    actorName: roleMeta.personaName,
    actorRole: state.activeRole,
    module,
    entityRef,
    action,
    detail,
  };
}

export const useVoiceDeskStore = create<VoiceDeskStore>()(
  persist(
    (set, get) => ({
      ...getInitialSeed(),
      toasts: [],

      pushToast: (toast) => {
        const id = generateId('toast');
        set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
        setTimeout(() => {
          set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
        }, 4200);
      },

      dismissToast: (id) =>
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

      setActiveRole: (role) =>
        set((s) => ({
          activeRole: role,
          activityLog: [
            makeActivity(s, 'settings', role, 'Role Switched (Demo)', `Switched simulated view to ${ROLE_META[role].label}.`),
            ...s.activityLog,
          ].slice(0, 150),
        })),

      setActiveBranchId: (branchId) => set({ activeBranchId: branchId }),

      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),

      toggleTheme: () =>
        set((s) => ({
          settings: {
            ...s.settings,
            theme: s.settings.theme === 'light' ? 'dark' : 'light',
          },
        })),

      updateSettings: (partial) =>
        set((s) => ({
          settings: { ...s.settings, ...partial },
          activityLog: [
            makeActivity(s, 'settings', 'SETTINGS', 'Updated Settings', 'Updated business profile or workspace preferences.'),
            ...s.activityLog,
          ].slice(0, 150),
        })),

      markNotificationRead: (id) =>
        set((s) => ({
          notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
        })),

      markAllNotificationsRead: () =>
        set((s) => ({
          notifications: s.notifications.map((n) => ({ ...n, read: true })),
        })),

      // ─── Knowledge CRUD ─────────────────────────────────────────
      addKnowledge: (input) => {
        const state = get();
        if (!input.question.trim() || !input.answer.trim()) {
          return { ok: false, error: 'Question and answer are required.' };
        }
        if (input.hours < 0) {
          return { ok: false, error: 'Hours must be zero or positive.' };
        }
        const now = new Date().toISOString();
        const refId = nextRefId(
          state.settings.referenceFormats.knowledgePrefix,
          state.knowledge.map((k) => k.refId),
        );
        const item: KnowledgeItem = {
          ...input,
          id: generateId('kb'),
          refId,
          usageCount: 0,
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({
          knowledge: [item, ...s.knowledge],
          activityLog: [
            makeActivity(s, 'knowledge', refId, 'Created Knowledge', `Added FAQ: ${item.question}`),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true, data: item };
      },

      updateKnowledge: (id, patch) => {
        const existing = get().knowledge.find((k) => k.id === id);
        if (!existing) return { ok: false, error: 'Knowledge record not found.' };
        if (patch.hours !== undefined && patch.hours < 0) {
          return { ok: false, error: 'Hours must be nonnegative.' };
        }
        const now = new Date().toISOString();
        set((s) => ({
          knowledge: s.knowledge.map((k) => (k.id === id ? { ...k, ...patch, updatedAt: now } : k)),
          activityLog: [
            makeActivity(s, 'knowledge', existing.refId, 'Updated Knowledge', `Edited FAQ: ${patch.question ?? existing.question}`),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      archiveKnowledge: (id, archived) => {
        const existing = get().knowledge.find((k) => k.id === id);
        if (!existing) return { ok: false, error: 'Knowledge record not found.' };
        set((s) => ({
          knowledge: s.knowledge.map((k) =>
            k.id === id ? { ...k, archived, active: archived ? false : k.active, updatedAt: new Date().toISOString() } : k,
          ),
          activityLog: [
            makeActivity(s, 'knowledge', existing.refId, archived ? 'Archived' : 'Restored', `${archived ? 'Archived' : 'Restored'} FAQ entry.`),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      duplicateKnowledge: (id) => {
        const existing = get().knowledge.find((k) => k.id === id);
        if (!existing) return { ok: false, error: 'Knowledge record not found.' };
        return get().addKnowledge({
          question: `${existing.question} (Copy)`,
          answer: existing.answer,
          keywords: [...existing.keywords],
          serviceCategory: existing.serviceCategory,
          hours: existing.hours,
          policy: existing.policy,
          locationId: existing.locationId,
          active: false,
        });
      },

      // ─── Reception Rules CRUD ───────────────────────────────────
      addRule: (input) => {
        const state = get();
        if (!input.ruleName.trim() || input.keywords.length === 0) {
          return { ok: false, error: 'Rule name and at least one keyword are required.' };
        }
        const now = new Date().toISOString();
        const refId = nextRefId(
          state.settings.referenceFormats.rulePrefix,
          state.rules.map((r) => r.refId),
        );
        const rule: ReceptionRule = {
          ...input,
          id: generateId('rl'),
          refId,
          eventLogCount: 0,
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({
          rules: [...s.rules, rule].sort((a, b) => a.priority - b.priority),
          activityLog: [
            makeActivity(s, 'rules', refId, 'Created Rule', `Added deterministic rule: ${rule.ruleName}`),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true, data: rule };
      },

      updateRule: (id, patch) => {
        const existing = get().rules.find((r) => r.id === id);
        if (!existing) return { ok: false, error: 'Rule not found.' };
        set((s) => ({
          rules: s.rules
            .map((r) => (r.id === id ? { ...r, ...patch, updatedAt: new Date().toISOString() } : r))
            .sort((a, b) => a.priority - b.priority),
          activityLog: [
            makeActivity(s, 'rules', existing.refId, 'Updated Rule', `Updated rule: ${patch.ruleName ?? existing.ruleName}`),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      reorderRulePriority: (id, direction) => {
        set((s) => {
          const sorted = [...s.rules].sort((a, b) => a.priority - b.priority);
          const idx = sorted.findIndex((r) => r.id === id);
          if (idx === -1) return s;
          const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
          if (targetIdx < 0 || targetIdx >= sorted.length) return s;
          const current = sorted[idx];
          const swap = sorted[targetIdx];
          const updated = sorted.map((r) => {
            if (r.id === current.id) return { ...r, priority: swap.priority, updatedAt: new Date().toISOString() };
            if (r.id === swap.id) return { ...r, priority: current.priority, updatedAt: new Date().toISOString() };
            return r;
          });
          // Normalize sequential priorities 1..N
          const normalized = updated
            .sort((a, b) => a.priority - b.priority)
            .map((r, i) => ({ ...r, priority: i + 1 }));
          return {
            rules: normalized,
            activityLog: [
              makeActivity(s, 'rules', current.refId, 'Priority Changed', `Moved ${current.ruleName} ${direction}.`),
              ...s.activityLog,
            ].slice(0, 150),
          };
        });
      },

      archiveRule: (id, archived) => {
        const existing = get().rules.find((r) => r.id === id);
        if (!existing) return { ok: false, error: 'Rule not found.' };
        set((s) => ({
          rules: s.rules.map((r) =>
            r.id === id ? { ...r, archived, active: archived ? false : r.active, updatedAt: new Date().toISOString() } : r,
          ),
          activityLog: [
            makeActivity(s, 'rules', existing.refId, archived ? 'Archived Rule' : 'Restored Rule', existing.ruleName),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      logRuleSandboxTest: (inputText, branchId) => {
        const state = get();
        const result = runLocalMatcher(
          inputText,
          state.rules,
          state.knowledge,
          branchId,
          state.settings.autoEscalationThreshold,
        );
        const now = new Date().toISOString();
        set((s) => ({
          ruleEvents: [
            {
              id: generateId('rev'),
              timestamp: now,
              ruleId: result.matchedRule?.id,
              ruleName: result.matchedRule?.ruleName || 'Sandbox Fallback (No Rule)',
              inputPreview: inputText.slice(0, 80) + (inputText.length > 80 ? '…' : ''),
              score: result.explanation.score,
              label: result.explanation.label,
              action: result.explanation.recommendedAction,
            },
            ...s.ruleEvents,
          ].slice(0, 100),
          rules: result.matchedRule
            ? s.rules.map((r) =>
                r.id === result.matchedRule!.id
                  ? { ...r, eventLogCount: r.eventLogCount + 1, lastMatchedAt: now }
                  : r,
              )
            : s.rules,
        }));
        return result;
      },

      // ─── Simulated Reception ────────────────────────────────────
      createSimulatedCall: (input) => {
        const state = get();
        if (!input.callerAlias.trim() || !input.inputText.trim()) {
          return { ok: false, error: 'Caller alias and simulated input text are required.' };
        }
        const match = runLocalMatcher(
          input.inputText,
          state.rules,
          state.knowledge,
          input.branchId,
          state.settings.autoEscalationThreshold,
        );
        const now = new Date().toISOString();
        const refId = nextRefId(
          state.settings.referenceFormats.callPrefix,
          state.calls.map((c) => c.refId),
        );
        const call: SimulatedCall = {
          id: generateId('call'),
          refId,
          scenarioId: input.scenarioId || 'CUSTOM',
          callerAlias: input.callerAlias.trim(),
          callerPhone: input.callerPhone?.trim() || undefined,
          branchId: input.branchId,
          inputText: input.inputText.trim(),
          category:
            match.explanation.detectedCategory === 'General'
              ? 'General Consultation'
              : match.explanation.detectedCategory,
          matchedAnswer: match.suggestedAnswer,
          draftReply: match.suggestedAnswer,
          matchedRuleId: match.matchedRule?.id,
          matchedKnowledgeId: match.matchedKnowledge?.id,
          confidenceLabel: match.explanation.label,
          confidenceScore: match.explanation.score,
          matchExplanation: match.explanation,
          outcome:
            match.explanation.score >= state.settings.autoEscalationThreshold
              ? 'answered_local'
              : 'draft',
          responseTimeEstimateSec: match.explanation.simulatedResponseSec,
          handledByStaffId: input.handledByStaffId,
          transcript: [
            { speaker: 'caller', text: input.inputText.trim(), timestamp: now },
            { speaker: 'voicedesk_sim', text: match.suggestedAnswer, timestamp: now },
          ],
          archived: false,
          createdAt: now,
          updatedAt: now,
        };

        set((s) => ({
          calls: [call, ...s.calls],
          rules: match.matchedRule
            ? s.rules.map((r) =>
                r.id === match.matchedRule!.id
                  ? { ...r, eventLogCount: r.eventLogCount + 1, lastMatchedAt: now }
                  : r,
              )
            : s.rules,
          knowledge: match.matchedKnowledge
            ? s.knowledge.map((k) =>
                k.id === match.matchedKnowledge!.id
                  ? { ...k, usageCount: k.usageCount + 1 }
                  : k,
              )
            : s.knowledge,
          ruleEvents: [
            {
              id: generateId('rev'),
              timestamp: now,
              ruleId: match.matchedRule?.id,
              ruleName: match.matchedRule?.ruleName || 'Fallback (No Rule)',
              callId: call.id,
              inputPreview: call.inputText.slice(0, 80) + (call.inputText.length > 80 ? '…' : ''),
              score: call.confidenceScore,
              label: call.confidenceLabel,
              action: match.explanation.recommendedAction,
            },
            ...s.ruleEvents,
          ].slice(0, 100),
          activityLog: [
            makeActivity(
              s,
              'reception',
              refId,
              'Simulated Call Created',
              `${call.callerAlias} (${call.confidenceLabel} ${call.confidenceScore}/100, local rule match).`,
            ),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true, data: call };
      },

      updateCallDraft: (id, draftReply, outcome) => {
        const call = get().calls.find((c) => c.id === id);
        if (!call) return { ok: false, error: 'Simulated call not found.' };
        const now = new Date().toISOString();
        set((s) => ({
          calls: s.calls.map((c) =>
            c.id === id
              ? {
                  ...c,
                  draftReply,
                  outcome: outcome ?? c.outcome,
                  updatedAt: now,
                }
              : c,
          ),
          activityLog: [
            makeActivity(s, 'reception', call.refId, 'Draft Updated', 'Edited simulated receptionist reply draft locally.'),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      appendCallStaffReply: (id, text) => {
        const call = get().calls.find((c) => c.id === id);
        if (!call || !text.trim()) return { ok: false, error: 'Reply text is required.' };
        const now = new Date().toISOString();
        set((s) => ({
          calls: s.calls.map((c) =>
            c.id === id
              ? {
                  ...c,
                  draftReply: text.trim(),
                  transcript: [...c.transcript, { speaker: 'staff', text: text.trim(), timestamp: now }],
                  updatedAt: now,
                }
              : c,
          ),
          activityLog: [
            makeActivity(s, 'reception', call.refId, 'Staff Note Added', 'Added simulated staff reply to transcript.'),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      archiveCall: (id, archived) => {
        const call = get().calls.find((c) => c.id === id);
        if (!call) return { ok: false, error: 'Call not found.' };
        set((s) => ({
          calls: s.calls.map((c) => (c.id === id ? { ...c, archived, updatedAt: new Date().toISOString() } : c)),
          activityLog: [
            makeActivity(s, 'reception', call.refId, archived ? 'Archived Call' : 'Restored Call', call.callerAlias),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      // ─── Enquiries & Contacts ───────────────────────────────────
      addEnquiry: (input) => {
        const state = get();
        if (!input.caller.trim() || !input.contact.trim() || !input.intent.trim()) {
          return { ok: false, error: 'Caller name, phone contact, and intent are required.' };
        }
        const dups = findDuplicateEnquiryByPhone(state.enquiries, input.contact);
        if (dups.length > 0 && !input.allowDuplicate) {
          return {
            ok: false,
            error: `Duplicate phone detected: matches existing enquiry ${dups[0].refId} (${dups[0].caller}).`,
          };
        }
        const now = new Date().toISOString();
        const refId = nextRefId(
          state.settings.referenceFormats.enquiryPrefix,
          state.enquiries.map((e) => e.refId),
        );
        const enq: Enquiry = {
          id: generateId('enq'),
          refId,
          caller: input.caller.trim(),
          contact: input.contact.trim(),
          email: input.email?.trim() || undefined,
          intent: input.intent.trim(),
          category: input.category,
          branchId: input.branchId,
          notes: input.notes.trim(),
          priority: input.priority,
          assignedStaffId: input.assignedStaffId,
          followUpDate: input.followUpDate,
          stage: input.stage ?? 'new',
          sourceCallId: input.sourceCallId,
          linkedAppointmentIds: [],
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({
          enquiries: [enq, ...s.enquiries],
          calls: input.sourceCallId
            ? s.calls.map((c) =>
                c.id === input.sourceCallId
                  ? {
                      ...c,
                      linkedEnquiryId: enq.id,
                      callerPhone: enq.contact,
                      outcome: c.outcome === 'appointment_booked' ? c.outcome : 'enquiry_captured',
                      updatedAt: now,
                    }
                  : c,
              )
            : s.calls,
          activityLog: [
            makeActivity(s, 'enquiries', refId, 'Enquiry Captured', `${enq.caller} — ${enq.intent}`),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return {
          ok: true,
          data: enq,
          warning: dups.length > 0 ? `Saved alongside existing phone match ${dups[0].refId}.` : undefined,
        };
      },

      updateEnquiry: (id, patch) => {
        const existing = get().enquiries.find((e) => e.id === id);
        if (!existing) return { ok: false, error: 'Enquiry not found.' };
        set((s) => ({
          enquiries: s.enquiries.map((e) =>
            e.id === id ? { ...e, ...patch, updatedAt: new Date().toISOString() } : e,
          ),
          activityLog: [
            makeActivity(s, 'enquiries', existing.refId, 'Updated Enquiry', `Stage: ${patch.stage ?? existing.stage}`),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      archiveEnquiry: (id, archived) => {
        const existing = get().enquiries.find((e) => e.id === id);
        if (!existing) return { ok: false, error: 'Enquiry not found.' };
        set((s) => ({
          enquiries: s.enquiries.map((e) =>
            e.id === id ? { ...e, archived, updatedAt: new Date().toISOString() } : e,
          ),
          activityLog: [
            makeActivity(s, 'enquiries', existing.refId, archived ? 'Archived Enquiry' : 'Restored Enquiry', existing.caller),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      // ─── Appointments (Atomic + Overlap Protected) ──────────────
      bookAppointment: (input) => {
        const state = get();
        const service = state.services.find((sv) => sv.id === input.serviceId);
        if (!service) return { ok: false, error: 'Please select a valid service.' };
        if (!input.contactName.trim() || !input.contactPhone.trim()) {
          return { ok: false, error: 'Contact name and phone number are required.' };
        }
        const duration = input.durationMin ?? service.defaultDurationMin;
        if (duration <= 0) return { ok: false, error: 'Duration must be greater than 0 minutes.' };

        const startDate = new Date(input.startTime);
        if (Number.isNaN(startDate.getTime())) return { ok: false, error: 'Invalid appointment date/time.' };
        const endDate = new Date(startDate.getTime() + duration * 60_000);

        const overlap = checkAppointmentOverlap(
          state.appointments,
          input.assignedStaffId,
          startDate.toISOString(),
          endDate.toISOString(),
        );
        if (overlap.hasConflict) {
          const conflict = overlap.conflictingAppointments[0];
          return {
            ok: false,
            error: `Time slot overlaps with ${conflict.refId} (${conflict.contactName}) for the selected staff member. Please choose another slot.`,
          };
        }

        const now = new Date().toISOString();
        const refId = nextRefId(
          state.settings.referenceFormats.appointmentPrefix,
          state.appointments.map((a) => a.refId),
        );
        const appt: Appointment = {
          id: generateId('apt'),
          refId,
          serviceId: service.id,
          serviceNameSnapshot: service.name,
          feeSnapshotInr: service.feeInr,
          taxPctSnapshot: state.settings.defaultTaxPct,
          contactName: input.contactName.trim(),
          contactPhone: input.contactPhone.trim(),
          enquiryId: input.enquiryId,
          sourceCallId: input.sourceCallId,
          assignedStaffId: input.assignedStaffId,
          branchId: input.branchId,
          startTime: startDate.toISOString(),
          endTime: endDate.toISOString(),
          durationMin: duration,
          status: input.status ?? 'confirmed',
          notes: input.notes?.trim() || '',
          archived: false,
          createdAt: now,
          updatedAt: now,
        };

        set((s) => ({
          appointments: [appt, ...s.appointments],
          enquiries: input.enquiryId
            ? s.enquiries.map((e) =>
                e.id === input.enquiryId
                  ? {
                      ...e,
                      stage: 'converted',
                      linkedAppointmentIds: [...e.linkedAppointmentIds, appt.id],
                      updatedAt: now,
                    }
                  : e,
              )
            : s.enquiries,
          calls: input.sourceCallId
            ? s.calls.map((c) =>
                c.id === input.sourceCallId
                  ? {
                      ...c,
                      linkedAppointmentId: appt.id,
                      outcome: 'appointment_booked',
                      updatedAt: now,
                    }
                  : c,
              )
            : s.calls,
          notifications: [
            {
              id: generateId('ntf'),
              timestamp: now,
              title: 'Appointment Booked (Local Demo)',
              message: `${refId} booked for ${appt.contactName} — ${service.name}.`,
              severity: 'success' as const,
              read: false,
              linkTo: '/appointments',
            },
            ...s.notifications,
          ].slice(0, 30),
          activityLog: [
            makeActivity(s, 'appointments', refId, 'Booked Appointment', `${appt.contactName} — ${service.name} (${duration}m)`),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true, data: appt };
      },

      rescheduleAppointment: (id, newStartTime, newDurationMin, newStaffId) => {
        const state = get();
        const existing = state.appointments.find((a) => a.id === id);
        if (!existing) return { ok: false, error: 'Appointment not found.' };
        const duration = newDurationMin ?? existing.durationMin;
        const staffId = newStaffId ?? existing.assignedStaffId;
        const startDate = new Date(newStartTime);
        if (Number.isNaN(startDate.getTime())) return { ok: false, error: 'Invalid date/time.' };
        const endDate = new Date(startDate.getTime() + duration * 60_000);

        const overlap = checkAppointmentOverlap(
          state.appointments,
          staffId,
          startDate.toISOString(),
          endDate.toISOString(),
          id,
        );
        if (overlap.hasConflict) {
          const conflict = overlap.conflictingAppointments[0];
          return {
            ok: false,
            error: `Cannot reschedule: overlaps with ${conflict.refId} (${conflict.contactName}).`,
          };
        }

        const now = new Date().toISOString();
        set((s) => ({
          appointments: s.appointments.map((a) =>
            a.id === id
              ? {
                  ...a,
                  startTime: startDate.toISOString(),
                  endTime: endDate.toISOString(),
                  durationMin: duration,
                  assignedStaffId: staffId,
                  status: 'rescheduled',
                  updatedAt: now,
                }
              : a,
          ),
          activityLog: [
            makeActivity(s, 'appointments', existing.refId, 'Rescheduled', `Moved ${existing.contactName} to new slot (${duration}m).`),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      updateAppointmentStatus: (id, status, cancellationReason) => {
        const existing = get().appointments.find((a) => a.id === id);
        if (!existing) return { ok: false, error: 'Appointment not found.' };
        if (status === 'cancelled' && !cancellationReason?.trim()) {
          return { ok: false, error: 'Please provide a cancellation reason for the audit trail.' };
        }
        set((s) => ({
          appointments: s.appointments.map((a) =>
            a.id === id
              ? {
                  ...a,
                  status,
                  cancellationReason: status === 'cancelled' ? cancellationReason?.trim() : a.cancellationReason,
                  updatedAt: new Date().toISOString(),
                }
              : a,
          ),
          activityLog: [
            makeActivity(
              s,
              'appointments',
              existing.refId,
              'Status Changed',
              `${existing.contactName}: ${existing.status} → ${status}${cancellationReason ? ` (${cancellationReason})` : ''}`,
            ),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      archiveAppointment: (id, archived) => {
        const existing = get().appointments.find((a) => a.id === id);
        if (!existing) return { ok: false, error: 'Appointment not found.' };
        if (archived && existing.status === 'completed') {
          return { ok: false, error: 'Completed historical appointments cannot be archived directly. Retain for audit.' };
        }
        set((s) => ({
          appointments: s.appointments.map((a) =>
            a.id === id ? { ...a, archived, updatedAt: new Date().toISOString() } : a,
          ),
          activityLog: [
            makeActivity(s, 'appointments', existing.refId, archived ? 'Archived' : 'Restored', existing.contactName),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      // ─── Escalations ────────────────────────────────────────────
      createEscalation: (input) => {
        const state = get();
        if (!input.issue.trim()) return { ok: false, error: 'Issue description is required.' };
        const now = new Date().toISOString();
        const refId = nextRefId(
          state.settings.referenceFormats.escalationPrefix,
          state.escalations.map((e) => e.refId),
        );
        const esc: Escalation = {
          id: generateId('esc'),
          refId,
          conversationId: input.conversationId,
          issue: input.issue.trim(),
          category: input.category,
          branchId: input.branchId,
          ownerStaffId: input.ownerStaffId,
          dueDate: input.dueDate,
          priority: input.priority,
          status: 'open',
          resolutionNote: '',
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({
          escalations: [esc, ...s.escalations],
          calls: s.calls.map((c) =>
            c.id === input.conversationId
              ? { ...c, linkedEscalationId: esc.id, outcome: 'escalated', updatedAt: now }
              : c,
          ),
          notifications: [
            {
              id: generateId('ntf'),
              timestamp: now,
              title: 'New Escalation Created',
              message: `${refId} (${input.priority.toUpperCase()}): ${esc.issue.slice(0, 64)}`,
              severity: input.priority === 'urgent' ? ('urgent' as const) : ('warning' as const),
              read: false,
              linkTo: '/escalations',
            },
            ...s.notifications,
          ].slice(0, 30),
          activityLog: [
            makeActivity(s, 'escalations', refId, 'Escalated to Staff', esc.issue),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true, data: esc };
      },

      updateEscalation: (id, patch) => {
        const existing = get().escalations.find((e) => e.id === id);
        if (!existing) return { ok: false, error: 'Escalation not found.' };
        set((s) => ({
          escalations: s.escalations.map((e) =>
            e.id === id ? { ...e, ...patch, updatedAt: new Date().toISOString() } : e,
          ),
          activityLog: [
            makeActivity(s, 'escalations', existing.refId, 'Updated Escalation', existing.issue.slice(0, 60)),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      updateEscalationStatus: (id, status, resolutionNote) => {
        const existing = get().escalations.find((e) => e.id === id);
        if (!existing) return { ok: false, error: 'Escalation not found.' };
        if ((status === 'resolved' || status === 'closed') && !(resolutionNote ?? existing.resolutionNote).trim()) {
          return { ok: false, error: 'Please add a resolution note before marking Resolved or Closed.' };
        }
        set((s) => ({
          escalations: s.escalations.map((e) =>
            e.id === id
              ? {
                  ...e,
                  status,
                  resolutionNote: resolutionNote !== undefined ? resolutionNote : e.resolutionNote,
                  updatedAt: new Date().toISOString(),
                }
              : e,
          ),
          activityLog: [
            makeActivity(s, 'escalations', existing.refId, 'Status Changed', `${existing.status} → ${status}`),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      promoteEscalationToKnowledge: (escalationId, question, answer, keywords) => {
        const esc = get().escalations.find((e) => e.id === escalationId);
        if (!esc) return { ok: false, error: 'Escalation not found.' };
        const kbResult = get().addKnowledge({
          question,
          answer,
          keywords,
          serviceCategory: esc.category,
          hours: 12,
          policy: `Created from human escalation review (${esc.refId}).`,
          locationId: esc.branchId,
          active: true,
        });
        if (!kbResult.ok || !kbResult.data) return kbResult;
        set((s) => ({
          escalations: s.escalations.map((e) =>
            e.id === escalationId ? { ...e, promotedToKnowledgeId: kbResult.data!.id, updatedAt: new Date().toISOString() } : e,
          ),
        }));
        return kbResult;
      },

      archiveEscalation: (id, archived) => {
        const existing = get().escalations.find((e) => e.id === id);
        if (!existing) return { ok: false, error: 'Escalation not found.' };
        set((s) => ({
          escalations: s.escalations.map((e) =>
            e.id === id ? { ...e, archived, updatedAt: new Date().toISOString() } : e,
          ),
          activityLog: [
            makeActivity(s, 'escalations', existing.refId, archived ? 'Archived' : 'Restored', existing.issue.slice(0, 50)),
            ...s.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      // ─── Backup / Restore / Reset ───────────────────────────────
      exportDatabaseJson: () => {
        const s = get();
        const payload: VoiceDeskDatabase = {
          schemaVersion: SCHEMA_VERSION,
          branches: s.branches,
          staff: s.staff,
          services: s.services,
          knowledge: s.knowledge,
          rules: s.rules,
          calls: s.calls,
          enquiries: s.enquiries,
          appointments: s.appointments,
          escalations: s.escalations,
          ruleEvents: s.ruleEvents,
          activityLog: s.activityLog,
          notifications: s.notifications,
          settings: s.settings,
          activeRole: s.activeRole,
          activeBranchId: s.activeBranchId,
          sidebarCollapsed: s.sidebarCollapsed,
        };
        return JSON.stringify(payload, null, 2);
      },

      importDatabaseJson: (raw) => {
        try {
          const parsed = JSON.parse(raw) as Partial<VoiceDeskDatabase>;
          if (
            typeof parsed !== 'object' ||
            !parsed ||
            parsed.schemaVersion !== SCHEMA_VERSION ||
            !Array.isArray(parsed.knowledge) ||
            !Array.isArray(parsed.rules) ||
            !Array.isArray(parsed.calls) ||
            !Array.isArray(parsed.enquiries) ||
            !Array.isArray(parsed.appointments) ||
            !Array.isArray(parsed.escalations) ||
            !parsed.settings
          ) {
            return {
              ok: false,
              error: `Invalid backup file. Expected LEO VoiceDesk schema v${SCHEMA_VERSION} JSON export.`,
            };
          }
          set({
            ...getInitialSeed(),
            ...parsed,
            schemaVersion: SCHEMA_VERSION,
          });
          return { ok: true };
        } catch {
          return { ok: false, error: 'Could not parse JSON backup file.' };
        }
      },

      resetDemoData: () => {
        set({ ...getInitialSeed(), toasts: [] });
      },
    }),
    {
      name: 'leo-voicedesk-demo-v1',
      partialize: (state) => ({
        schemaVersion: state.schemaVersion,
        branches: state.branches,
        staff: state.staff,
        services: state.services,
        knowledge: state.knowledge,
        rules: state.rules,
        calls: state.calls,
        enquiries: state.enquiries,
        appointments: state.appointments,
        escalations: state.escalations,
        ruleEvents: state.ruleEvents,
        activityLog: state.activityLog,
        notifications: state.notifications,
        settings: state.settings,
        activeRole: state.activeRole,
        activeBranchId: state.activeBranchId,
        sidebarCollapsed: state.sidebarCollapsed,
      }),
    },
  ),
);
