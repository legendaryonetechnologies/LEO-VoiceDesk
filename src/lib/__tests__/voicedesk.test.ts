import { describe, expect, it } from 'vitest';
import { getInitialSeed } from '../../data/seed';
import { runLocalMatcher } from '../matcher';
import {
  checkAppointmentOverlap,
  computeDashboardKPIs,
  findDuplicateEnquiryByPhone,
} from '../selectors';
import { calculateTaxInclusiveTotal, normalizePhone } from '../utils';

describe('LEO VoiceDesk deterministic logic', () => {
  it('matches dental cleaning inquiry with High confidence and transparent formula', () => {
    const seed = getInitialSeed();
    const res = runLocalMatcher(
      'I want to book a dental cleaning appointment tomorrow morning.',
      seed.rules,
      seed.knowledge,
      'br-chn',
    );
    expect(res.matchedRule?.refId).toBe('RL-1002');
    expect(res.explanation.label).toBe('High');
    expect(res.explanation.score).toBeGreaterThanOrEqual(70);
    expect(res.explanation.formulaSummary).toContain('Simulated / local');
  });

  it('returns Unmatched fallback and recommends human escalation for unknown requests', () => {
    const seed = getInitialSeed();
    const res = runLocalMatcher(
      'Need a helicopter charter to Kodaikanal peak at midnight',
      seed.rules,
      seed.knowledge,
    );
    expect(res.explanation.label).toBe('Unmatched');
    expect(res.explanation.recommendedAction).toBe('escalate_human');
  });

  it('normalizes Indian phone numbers and detects duplicate enquiries', () => {
    const seed = getInitialSeed();
    expect(normalizePhone('+91 98401 55219')).toBe('9840155219');
    const dups = findDuplicateEnquiryByPhone(seed.enquiries, '9840155219');
    expect(dups.length).toBe(1);
    expect(dups[0].refId).toBe('ENQ-1001');
  });

  it('blocks overlapping appointments for the same staff member', () => {
    const seed = getInitialSeed();
    // APT-1001 is Dr. Pradeepan (st-03) on 2026-12-25 10:00–10:45
    const conflict = checkAppointmentOverlap(
      seed.appointments,
      'st-03',
      '2026-12-25T10:15:00',
      '2026-12-25T11:00:00',
    );
    expect(conflict.hasConflict).toBe(true);
    expect(conflict.conflictingAppointments[0].refId).toBe('APT-1001');

    // Different staff at same time should NOT conflict
    const noConflict = checkAppointmentOverlap(
      seed.appointments,
      'st-02',
      '2026-12-25T10:15:00',
      '2026-12-25T11:00:00',
    );
    expect(noConflict.hasConflict).toBe(false);
  });

  it('computes currency-safe INR totals and dashboard KPIs from seed records', () => {
    const calc = calculateTaxInclusiveTotal(1200, 18, 200);
    expect(calc.subtotal).toBe(1200);
    expect(calc.taxable).toBe(1000);
    expect(calc.taxAmount).toBe(180);
    expect(calc.total).toBe(1180);

    const seed = getInitialSeed();
    const kpis = computeDashboardKPIs(seed.calls, seed.enquiries, seed.appointments, seed.escalations);
    expect(kpis.simulatedCalls).toBe(seed.calls.length);
    expect(kpis.enquiriesCount).toBe(seed.enquiries.length);
    expect(kpis.unresolvedRequests).toBe(3);
  });
});
