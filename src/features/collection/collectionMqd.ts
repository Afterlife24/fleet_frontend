// The MQD shown for a collection note: the On Hire MQD saved for the same quotation (its booking). At collection its
// Off Hire photos and details are added and it is completed (MQD screen, step 2).
import type { CollectionNote, MqdRecord } from '@/types/collection';

export interface CollectionMqd {
  id: string;
  number: string;
  completed: boolean;
  /** Completed, or Incomplete with what is left: the On Hire step (not saved yet) or the Off Hire step. */
  status: 'Completed' | 'Incomplete';
  detail: string;
}

export function collectionMqdFor(note: Pick<CollectionNote, 'bookingId'>, mqds: readonly MqdRecord[]): CollectionMqd | null {
  const m = mqds.find((x) => x.bookingId === note.bookingId && (x.phase ?? 'HIRE') === 'HIRE');
  if (!m) return null;
  if (m.completed) return { id: m.id, number: m.number, completed: true, status: 'Completed', detail: 'On Hire and Off Hire done' };
  const onHireSaved = m.fields?.onHireSaved === 'true';
  return {
    id: m.id, number: m.number, completed: false, status: 'Incomplete',
    detail: onHireSaved ? 'Off Hire photos and details to add' : 'On Hire not saved yet',
  };
}

/** Link to the MQD screen with this MQD open. */
export const mqdLink = (id: string): string => `/mqd?id=${encodeURIComponent(id)}`;
