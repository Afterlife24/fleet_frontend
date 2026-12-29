import type { InspectionDto } from '@/services/api/gate';
import type { MqdRecord } from '@/types/collection';

/** Whether the hire's MQD (On Hire half before the machine left, Off Hire half after it came back) is complete. */
export type MqdState = 'complete' | 'waiting' | 'none';
export interface MqdInfo {
  state: MqdState;
  /** Number of the MQD the state refers to (absent when there is none). */
  number?: string;
}

export const MQD_LABELS: Record<MqdState, string> = {
  complete: 'Complete',
  waiting: 'Waiting for Off Hire',
  none: 'No MQD',
};

/**
 * Same rule as the server: the hire's HIRE-phase MQD must be completed. When the hire has no HIRE MQD,
 * any completed MQD of the booking counts.
 */
export function mqdForBooking(bookingId: string | null | undefined, mqds: readonly MqdRecord[]): MqdInfo {
  if (!bookingId) return { state: 'none' };
  const forBooking = mqds.filter((m) => m.bookingId === bookingId);
  if (forBooking.length === 0) return { state: 'none' };
  const hire = forBooking.filter((m) => m.phase === 'HIRE');
  const pool = hire.length > 0 ? hire : forBooking;
  const done = pool.find((m) => m.completed);
  if (done) return { state: 'complete', number: done.number };
  return { state: 'waiting', number: pool[0].number };
}

/** The inspection team finished it (the server stores 'Passed'). */
export const isInspectionDone = (i: Pick<InspectionDto, 'status'>) => i.status === 'Passed';

/** What users read: Pending until the machine QR is scanned, then Done. */
export function inspectionStatusLabel(status: InspectionDto['status']): string {
  if (status === 'Pending' || status === 'In Progress') return 'Pending';
  if (status === 'Passed') return 'Done';
  return status;
}
