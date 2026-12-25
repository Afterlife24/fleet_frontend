import { describe, expect, it } from 'vitest';
import { localToday, todaySummary } from './todaySummary';

const T = '2026-12-24';
const q = (phase: string, amount: number) => ({ phase, amount }) as never;
const dn = (id: string, noteDate: string, confirmedAt: string | null = null) =>
  ({ id, number: `DN-${id}`, noteDate, confirmedAt, customerName: 'ABC', fleetNo: 'XYZ-1', qtNumber: 'QT-1' }) as never;
const cn = (id: string, status: string, scheduledCollectionAt: string | null) =>
  ({ id, number: `CN-${id}`, status, scheduledCollectionAt, date: '2026-12-01', customerName: 'DEF', fleetNo: 'XYZ-2' }) as never;

describe('todaySummary', () => {
  it('counts open quotations and their value (Awaiting and Tender only)', () => {
    const s = todaySummary({ today: T, quotations: [q('Awaiting', 1000), q('Tender', 500), q('Won', 9000), q('Lost', 50)] });
    expect([s.quotationsOpen, s.quotationsOpenValue]).toEqual([2, 1500]);
  });
  it('counts deliveries still to confirm and those due today or late', () => {
    const s = todaySummary({ today: T, deliveryNotes: [dn('1', '2026-12-20'), dn('2', T), dn('3', '2026-12-30'), dn('4', '2026-12-01', '2026-12-01T09:00:00Z')] });
    expect([s.deliveriesPending, s.deliveriesDueNow]).toEqual([3, 2]);
  });
  it('counts open collections by their scheduled day', () => {
    const s = todaySummary({ today: T, collections: [cn('1', 'Scheduled', '2026-12-24T06:00:00Z'), cn('2', 'Draft', '2027-01-05T06:00:00Z'), cn('3', 'Collected', null)] });
    expect([s.collectionsOpen, s.collectionsDueNow]).toEqual([2, 1]);
  });
  it('splits TPC certificates into expired and expiring within 30 days', () => {
    const machines = ['2026-12-01', '2027-01-10', '2027-06-01', undefined].map((tpcExpiryDate) => ({ tpcExpiryDate })) as never;
    const s = todaySummary({ today: T, machines });
    expect([s.tpcExpired, s.tpcExpiringSoon]).toEqual([1, 1]);
  });
  it('totals unpaid invoices and counts overdue ones', () => {
    const invoices = [
      { status: 'Sent', amountDue: '1000.00', dueDate: '2027-01-10' }, { status: 'Sent', amountDue: '250.50', dueDate: '2026-12-01' },
      { status: 'Overdue', amountDue: '100', dueDate: '2026-11-01' }, { status: 'Paid', amountDue: '0', dueDate: '2026-11-01' },
    ] as never;
    const s = todaySummary({ today: T, invoices });
    expect([s.invoicesUnpaid, s.invoicesUnpaidAmount, s.invoicesOverdue]).toEqual([3, 1350.5, 2]);
  });
  it('lists the next deliveries and collections, oldest first, marking late ones', () => {
    const s = todaySummary({ today: T, deliveryNotes: [dn('1', '2026-12-26'), dn('2', '2026-12-20')], collections: [cn('9', 'Scheduled', '2026-12-24T06:00:00Z')] });
    expect(s.upcoming.map((u) => [u.kind, u.date, u.overdue])).toEqual([
      ['delivery', '2026-12-20', true], ['collection', '2026-12-24', false], ['delivery', '2026-12-26', false],
    ]);
  });
  it('treats missing data (an app that is off) as zero', () => {
    expect(todaySummary({ today: T })).toMatchObject({ quotationsOpen: 0, deliveriesPending: 0, invoicesUnpaid: 0, upcoming: [] });
  });
  it('uses the local calendar day', () => {
    expect(localToday(new Date(2026, 11, 5, 23, 30))).toBe('2026-12-05');
  });
});
