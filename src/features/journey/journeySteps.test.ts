import { describe, expect, it } from 'vitest';
import { hireJourney, nextStep } from './journeySteps';
import type { Quotation } from '@/types/quotation';

const q = (over: Partial<Quotation> = {}): Quotation => ({
  id: 'q1', number: 'QT-1', phase: 'Awaiting', customerName: 'ABC', customerId: 'c1', amount: 100, currency: 'AED',
  hireAgreementNo: 'HA-1', orgId: 'o', history: [], createdAt: '', updatedAt: '', ...over,
} as Quotation);

describe('hireJourney', () => {
  it('makes the quotation the current step while it is open', () => {
    const steps = hireJourney({ quotation: q() });
    expect(steps.map((s) => s.state)).toEqual(['current', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo']);
    expect(nextStep(steps)?.key).toBe('quotation');
  });
  it('moves on as documents appear', () => {
    const steps = hireJourney({
      quotation: q({ phase: 'Won' }),
      agreements: [{ id: 'a1', quotationId: 'q1', agreementNo: 'HA-1', status: 'Active' } as never],
      lpos: [{ id: 'l1', quotationId: 'q1', lpoNo: 'LPO-9' } as never],
      deliveryNotes: [{ id: 'd1', number: 'DN-1', qtNumber: 'QT-1', bookingId: 'b1', confirmedAt: '2026-01-02T10:00:00Z' } as never],
    });
    expect(steps.slice(0, 4).every((s) => s.state === 'done')).toBe(true);
    expect(steps[3].detail).toContain('delivered 2026-01-02');
    expect(nextStep(steps)?.key).toBe('return'); // delivered means on hire
  });
  it('stops at a lost quotation', () => {
    const steps = hireJourney({ quotation: q({ phase: 'Lost', lostReason: 'Price too high' }) });
    expect(steps[0].state).toBe('stopped');
    expect(steps[0].detail).toContain('Price too high');
    expect(nextStep(steps)).toBeNull();
  });
  it('ignores cancelled agreements and invoices of other quotations', () => {
    const steps = hireJourney({
      quotation: q({ phase: 'Won' }),
      agreements: [{ id: 'a1', quotationId: 'q1', agreementNo: 'HA-1', status: 'Cancelled' } as never],
      invoices: [{ id: 'i1', quotationNo: 'QT-2', status: 'Paid' } as never],
    });
    expect(steps[1].state).toBe('current');
    expect(steps[6].detail).toBe('Not invoiced yet');
  });
});
