import type {
  Appointment,
  Enquiry,
  Escalation,
  SimulatedCall,
  StaffMember,
} from '../types/models';
import { normalizePhone } from './utils';

export interface OverlapCheckResult {
  hasConflict: boolean;
  conflictingAppointments: Appointment[];
}

/**
 * Checks if a candidate appointment overlaps with any active (non-cancelled, non-archived)
 * appointment for the same assigned staff member.
 */
export function checkAppointmentOverlap(
  appointments: Appointment[],
  staffId: string,
  startIso: string,
  endIso: string,
  excludeAppointmentId?: string,
): OverlapCheckResult {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
    return { hasConflict: false, conflictingAppointments: [] };
  }

  const conflicts = appointments.filter((appt) => {
    if (appt.archived) return false;
    if (appt.id === excludeAppointmentId) return false;
    if (appt.status === 'cancelled' || appt.status === 'no_show') return false;
    if (appt.assignedStaffId !== staffId) return false;

    const existingStart = new Date(appt.startTime).getTime();
    const existingEnd = new Date(appt.endTime).getTime();
    return start < existingEnd && end > existingStart;
  });

  return {
    hasConflict: conflicts.length > 0,
    conflictingAppointments: conflicts,
  };
}

/**
 * Finds duplicate enquiries sharing the same normalized 10-digit phone number.
 */
export function findDuplicateEnquiryByPhone(
  enquiries: Enquiry[],
  rawPhone: string,
  excludeId?: string,
): Enquiry[] {
  const norm = normalizePhone(rawPhone);
  if (norm.length < 10) return [];
  return enquiries.filter(
    (e) => !e.archived && e.id !== excludeId && normalizePhone(e.contact) === norm,
  );
}

/**
 * Suggests next available slots for a given staff member on a given YYYY-MM-DD date.
 */
export function suggestAvailableSlots(
  appointments: Appointment[],
  staffId: string,
  dateStr: string,
  durationMin = 30,
  openHour = 9,
  closeHour = 19,
): string[] {
  const slots: string[] = [];
  const stepMin = 30;
  for (let h = openHour; h < closeHour; h++) {
    for (let m = 0; m < 60; m += stepMin) {
      const start = new Date(`${dateStr}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`);
      const end = new Date(start.getTime() + durationMin * 60_000);
      if (end.getHours() > closeHour || (end.getHours() === closeHour && end.getMinutes() > 0)) {
        continue;
      }
      const overlap = checkAppointmentOverlap(
        appointments,
        staffId,
        start.toISOString(),
        end.toISOString(),
      );
      if (!overlap.hasConflict) {
        slots.push(start.toISOString());
      }
    }
  }
  return slots;
}

export interface DashboardKPIs {
  simulatedCalls: number;
  callsAnsweredLocal: number;
  enquiriesCount: number;
  qualifiedEnquiries: number;
  appointmentsCount: number;
  upcomingAppointments: number;
  completedAppointments: number;
  unresolvedRequests: number;
  urgentEscalations: number;
  avgResponseTimeSec: number;
  localResolutionRatePct: number;
  conversionRatePct: number;
  scheduledRevenueInr: number;
}

export function computeDashboardKPIs(
  calls: SimulatedCall[],
  enquiries: Enquiry[],
  appointments: Appointment[],
  escalations: Escalation[],
): DashboardKPIs {
  const activeCalls = calls.filter((c) => !c.archived);
  const activeEnquiries = enquiries.filter((e) => !e.archived);
  const activeAppointments = appointments.filter((a) => !a.archived);
  const activeEscalations = escalations.filter((e) => !e.archived);

  const callsAnsweredLocal = activeCalls.filter(
    (c) => c.outcome === 'answered_local' || c.outcome === 'appointment_booked' || c.outcome === 'enquiry_captured',
  ).length;

  const qualifiedEnquiries = activeEnquiries.filter(
    (e) => e.stage === 'qualified' || e.stage === 'converted',
  ).length;

  const now = Date.now();
  const upcomingAppointments = activeAppointments.filter(
    (a) =>
      (a.status === 'scheduled' || a.status === 'confirmed' || a.status === 'rescheduled') &&
      new Date(a.startTime).getTime() >= now - 3600_000,
  ).length;

  const completedAppointments = activeAppointments.filter((a) => a.status === 'completed').length;

  const unresolvedRequests = activeEscalations.filter(
    (e) => e.status === 'open' || e.status === 'in_review',
  ).length;

  const urgentEscalations = activeEscalations.filter(
    (e) => (e.status === 'open' || e.status === 'in_review') && (e.priority === 'urgent' || e.priority === 'high'),
  ).length;

  const avgResponseTimeSec =
    activeCalls.length > 0
      ? Math.round(
          activeCalls.reduce((sum, c) => sum + c.responseTimeEstimateSec, 0) / activeCalls.length,
        )
      : 0;

  const localResolutionRatePct =
    activeCalls.length > 0
      ? Math.round(
          (activeCalls.filter((c) => c.confidenceLabel === 'High' || c.confidenceLabel === 'Medium').length /
            activeCalls.length) *
            100,
        )
      : 0;

  const convertedCount = activeEnquiries.filter((e) => e.stage === 'converted').length;
  const conversionRatePct =
    activeEnquiries.length > 0
      ? Math.round((convertedCount / activeEnquiries.length) * 100)
      : 0;

  const scheduledRevenueInr = activeAppointments
    .filter((a) => a.status !== 'cancelled' && a.status !== 'no_show')
    .reduce((sum, a) => sum + a.feeSnapshotInr * (1 + a.taxPctSnapshot / 100), 0);

  return {
    simulatedCalls: activeCalls.length,
    callsAnsweredLocal,
    enquiriesCount: activeEnquiries.length,
    qualifiedEnquiries,
    appointmentsCount: activeAppointments.filter((a) => a.status !== 'cancelled').length,
    upcomingAppointments,
    completedAppointments,
    unresolvedRequests,
    urgentEscalations,
    avgResponseTimeSec,
    localResolutionRatePct,
    conversionRatePct,
    scheduledRevenueInr: Math.round(scheduledRevenueInr),
  };
}

export function computeStaffUtilization(
  staff: StaffMember[],
  appointments: Appointment[],
): Array<{ staffId: string; name: string; roleTitle: string; booked: number; capacity: number; pct: number }> {
  return staff
    .filter((s) => s.active)
    .map((s) => {
      const booked = appointments.filter(
        (a) => !a.archived && a.assignedStaffId === s.id && a.status !== 'cancelled' && a.status !== 'no_show',
      ).length;
      const capacity = Math.max(1, s.dailyCapacitySlots);
      return {
        staffId: s.id,
        name: s.name,
        roleTitle: s.roleTitle,
        booked,
        capacity,
        pct: Math.min(100, Math.round((booked / capacity) * 100)),
      };
    });
}
