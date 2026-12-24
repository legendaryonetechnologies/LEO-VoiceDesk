export type RoleKey = 'owner' | 'receptionist' | 'operations_manager' | 'supervisor';

export type PermissionAction = 'view' | 'create' | 'edit' | 'approve' | 'archive' | 'export';

export type ModuleKey =
  | 'dashboard'
  | 'knowledge'
  | 'reception'
  | 'enquiries'
  | 'appointments'
  | 'escalations'
  | 'rules'
  | 'reports'
  | 'settings';

export type ServiceCategory =
  | 'General Consultation'
  | 'Dental Care'
  | 'Diagnostics & Lab'
  | 'Physiotherapy'
  | 'Billing & Insurance'
  | 'Clinic Hours & Location'
  | 'Pharmacy & Refill'
  | 'Follow-up & Reports';

export type PriorityLevel = 'low' | 'medium' | 'high' | 'urgent';

export type CallOutcome =
  | 'draft'
  | 'answered_local'
  | 'enquiry_captured'
  | 'appointment_booked'
  | 'escalated'
  | 'closed';

export type EnquiryStage =
  | 'new'
  | 'contacted'
  | 'qualified'
  | 'converted'
  | 'unqualified';

export type AppointmentStatus =
  | 'scheduled'
  | 'confirmed'
  | 'checked_in'
  | 'completed'
  | 'rescheduled'
  | 'cancelled'
  | 'no_show';

export type EscalationStatus = 'open' | 'in_review' | 'resolved' | 'closed';

export type RuleActionType =
  | 'auto_draft'
  | 'offer_booking'
  | 'escalate_human'
  | 'request_contact'
  | 'share_hours';

export type ConfidenceTier = 'High' | 'Medium' | 'Low' | 'Unmatched';

export interface BaseEntity {
  id: string;
  refId: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
  archived: boolean;
}

export interface Branch {
  id: string;
  code: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  openTime: string; // "08:30"
  closeTime: string; // "20:00"
  workingDays: string;
}

export interface StaffMember {
  id: string;
  name: string;
  roleTitle: string;
  roleKey: RoleKey;
  branchId: string;
  specialties: ServiceCategory[];
  phone: string;
  email: string;
  active: boolean;
  dailyCapacitySlots: number;
}

export interface ServiceOffering {
  id: string;
  code: string;
  name: string;
  category: ServiceCategory;
  defaultDurationMin: number;
  feeInr: number;
  branchIds: string[];
  active: boolean;
}

export interface KnowledgeItem extends BaseEntity {
  question: string;
  answer: string;
  keywords: string[];
  serviceCategory: ServiceCategory;
  hours: number; // Operating hours window count / response SLA hours (nonnegative)
  policy: string;
  locationId: string; // Branch ID or 'all'
  active: boolean;
  usageCount: number;
}

export interface ReceptionRule extends BaseEntity {
  ruleName: string;
  keywords: string[]; // comma-separated in form
  category: ServiceCategory;
  priority: number; // lower number = higher priority (1 = highest)
  suggestedAnswer: string;
  linkedKnowledgeId?: string;
  action: RuleActionType;
  availability: string; // e.g. "Mon–Sat 08:30–20:00" or "24×7 Local Rule"
  eventLogCount: number;
  lastMatchedAt?: string;
  active: boolean;
}

export interface MatchExplanation {
  score: number; // 0 to 100
  label: ConfidenceTier;
  matchedRuleId?: string;
  matchedRuleName?: string;
  matchedKnowledgeId?: string;
  matchedKnowledgeQuestion?: string;
  matchedKeywords: string[];
  exactPhraseBonus: number;
  priorityBonus: number;
  keywordCoveragePct: number;
  formulaSummary: string;
  recommendedAction: RuleActionType;
  detectedCategory: ServiceCategory | 'General';
  simulatedResponseSec: number;
}

export interface SimulatedCall extends BaseEntity {
  scenarioId: string;
  callerAlias: string;
  callerPhone?: string;
  inputText: string;
  category: ServiceCategory;
  branchId: string;
  matchedAnswer: string;
  draftReply: string;
  matchedRuleId?: string;
  matchedKnowledgeId?: string;
  confidenceLabel: ConfidenceTier;
  confidenceScore: number;
  matchExplanation: MatchExplanation;
  outcome: CallOutcome;
  responseTimeEstimateSec: number;
  linkedEnquiryId?: string;
  linkedAppointmentId?: string;
  linkedEscalationId?: string;
  handledByStaffId: string;
  transcript: Array<{
    speaker: 'caller' | 'voicedesk_sim' | 'staff';
    text: string;
    timestamp: string;
  }>;
}

export interface Enquiry extends BaseEntity {
  caller: string;
  contact: string; // phone number (normalized for deduplication)
  email?: string;
  intent: string;
  category: ServiceCategory;
  branchId: string;
  notes: string;
  priority: PriorityLevel;
  assignedStaffId: string;
  followUpDate: string; // YYYY-MM-DD
  stage: EnquiryStage;
  sourceCallId?: string;
  linkedAppointmentIds: string[];
}

export interface Appointment extends BaseEntity {
  serviceId: string;
  serviceNameSnapshot: string;
  feeSnapshotInr: number;
  taxPctSnapshot: number;
  contactName: string;
  contactPhone: string;
  enquiryId?: string;
  sourceCallId?: string;
  assignedStaffId: string;
  branchId: string;
  startTime: string; // ISO datetime
  endTime: string; // ISO datetime
  durationMin: number;
  status: AppointmentStatus;
  notes?: string;
  cancellationReason?: string;
}

export interface Escalation extends BaseEntity {
  conversationId: string; // SimulatedCall id
  issue: string;
  category: ServiceCategory;
  branchId: string;
  ownerStaffId: string;
  dueDate: string; // YYYY-MM-DD
  priority: PriorityLevel;
  status: EscalationStatus;
  resolutionNote: string;
  promotedToKnowledgeId?: string;
}

export interface RuleEventLog {
  id: string;
  timestamp: string;
  ruleId?: string;
  ruleName: string;
  callId?: string;
  inputPreview: string;
  score: number;
  label: ConfidenceTier;
  action: RuleActionType;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: RoleKey;
  module: ModuleKey;
  entityRef: string;
  action: string;
  detail: string;
}

export interface AppNotification {
  id: string;
  timestamp: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'success' | 'urgent';
  read: boolean;
  linkTo?: string;
}

export interface ReferenceFormats {
  knowledgePrefix: string;
  callPrefix: string;
  enquiryPrefix: string;
  appointmentPrefix: string;
  escalationPrefix: string;
  rulePrefix: string;
}

export interface BusinessSettings {
  companyName: string;
  productName: string;
  tagline: string;
  website: string;
  gstNumber: string;
  address: string;
  phone: string;
  email: string;
  defaultTaxPct: number;
  defaultSlotMinutes: number;
  currencySymbol: string;
  locale: string;
  language: 'en-IN' | 'ta-IN-draft';
  theme: 'light' | 'dark';
  dateFormat: 'DD/MM/YYYY' | 'DD MMM YYYY' | 'YYYY-MM-DD';
  enableNotifications: boolean;
  holidays: Array<{ date: string; name: string }>;
  operatingHoursNote: string;
  referenceFormats: ReferenceFormats;
  autoEscalationThreshold: number; // score below which escalation is suggested
}

export interface VoiceDeskDatabase {
  schemaVersion: number;
  branches: Branch[];
  staff: StaffMember[];
  services: ServiceOffering[];
  knowledge: KnowledgeItem[];
  rules: ReceptionRule[];
  calls: SimulatedCall[];
  enquiries: Enquiry[];
  appointments: Appointment[];
  escalations: Escalation[];
  ruleEvents: RuleEventLog[];
  activityLog: ActivityLogEntry[];
  notifications: AppNotification[];
  settings: BusinessSettings;
  activeRole: RoleKey;
  activeBranchId: string; // 'all' or branch.id
  sidebarCollapsed: boolean;
}
