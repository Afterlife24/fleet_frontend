import { describe, expect, it } from 'vitest';
import { addDaysIso, fleetTimeline } from './timelineRows';

const m = (id: string, fleetNo: string) => ({ id, fleetNo, assetNumber: fleetNo, make: 'JLG', model: '660SJ', status: 'Available' }) as never;
const b = (id: string, machineId: string, startDate: string, endDate: string, status = 'On Hire') =>
  ({ id, machineId, startDate, endDate, status, customerName: 'ABC', reference: id }) as never;

describe('fleetTimeline', () => {
  it('clips bars to the window and marks hires due back within a week', () => {
    const { rows } = fleetTimeline({
      start: '2026-01-01', days: 14, today: '2026-01-03',
      machines: [m('m1', 'A-1'), m('m2', 'A-2')],
      bookings: [b('b1', 'm2', '2025-12-20', '2026-01-05'), b('b2', 'm2', '2026-01-10', '2026-02-10', 'Reserved')],
    });
    expect(rows[0].name).toBe('A-2'); // busy machines first
    expect(rows[0].bars[0]).toMatchObject({ from: 0, to: 4, clippedStart: true, clippedEnd: false, dueBack: true });
    expect(rows[0].bars[1]).toMatchObject({ from: 9, to: 13, clippedEnd: true, dueBack: false });
    expect(rows[1].bars).toEqual([]);
  });
  it('leaves out returned, cancelled and out-of-window bookings', () => {
    const { rows } = fleetTimeline({
      start: '2026-01-01', days: 7, today: '2026-01-01', machines: [m('m1', 'A-1')],
      bookings: [b('x', 'm1', '2026-01-02', '2026-01-03', 'Cancelled'), b('y', 'm1', '2026-02-01', '2026-02-03'),
        { ...(b('z', 'm1', '2026-01-02', '2026-01-03') as object), returnedAt: '2026-01-03' } as never],
    });
    expect(rows[0].bars).toEqual([]);
  });
  it('adds days', () => { expect(addDaysIso('2026-01-30', 3)).toBe('2026-02-02'); });
});
