// Rows and bars of the home page's fleet timeline. Pure, so it is easy to test.
import type { Booking } from '@/types/booking';
import type { Machine } from '@/types/machine';

export interface TimelineBar {
  id: string;
  label: string;
  status: string;
  /** Day index in the window where the bar starts / ends (clipped to the window). */
  from: number;
  to: number;
  /** The hire started before / ends after the window. */
  clippedStart: boolean;
  clippedEnd: boolean;
  dueBack: boolean;
}
export interface TimelineRow { machineId: string; name: string; sub: string; status: string; bars: TimelineBar[] }

const DAY = 86_400_000;
const toDay = (iso: string) => Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / DAY);
export const addDaysIso = (iso: string, n: number) => new Date((toDay(iso) + n) * DAY).toISOString().slice(0, 10);

const LIVE = new Set(['Reserved', 'Approved', 'Allocated', 'On Hire', 'Pending Approval']);

/**
 * One row per machine, busiest first, then free machines (they are what sales want to see).
 * Bars are the live bookings that touch the window [start, start + days).
 */
export function fleetTimeline({ start, days, today, bookings, machines, limit = 12 }: {
  start: string; days: number; today: string; bookings: Booking[]; machines: Machine[]; limit?: number;
}): { rows: TimelineRow[]; total: number } {
  const s = toDay(start);
  const e = s + days - 1;
  const t = toDay(today);
  const byMachine = new Map<string, TimelineBar[]>();
  for (const b of bookings) {
    if (!LIVE.has(b.status) || b.returnedAt || !b.startDate || !b.endDate) continue;
    const bs = toDay(b.startDate);
    const be = toDay(b.endDate);
    if (be < s || bs > e) continue;
    const bar: TimelineBar = {
      id: b.id, label: b.customerName || b.reference, status: b.status,
      from: Math.max(bs, s) - s, to: Math.min(be, e) - s, clippedStart: bs < s, clippedEnd: be > e,
      dueBack: b.status === 'On Hire' && be >= t && be <= t + 7,
    };
    byMachine.set(b.machineId, [...(byMachine.get(b.machineId) ?? []), bar]);
  }
  const rows: TimelineRow[] = machines.map((m) => ({
    machineId: m.id, name: m.fleetNo || m.assetNumber, sub: `${m.make} ${m.model}`.trim(), status: String(m.status),
    bars: (byMachine.get(m.id) ?? []).sort((a, b) => a.from - b.from),
  }));
  rows.sort((a, b) => b.bars.length - a.bars.length || a.name.localeCompare(b.name));
  return { rows: rows.slice(0, limit), total: rows.length };
}
