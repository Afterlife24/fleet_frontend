// What needs doing today, worked out from the data the screens already load. Pure, so it is easy to test.
import type { Quotation } from '@/types/quotation';
import type { DeliveryNoteDto } from '@/services/api/documents';
import type { CollectionNote, MqdRecord } from '@/types/collection';
import type { InvoiceDto } from '@/services/api/invoices';
import type { Booking } from '@/types/booking';
import type { Machine } from '@/types/machine';

export interface TodayInputs {
  today: string; // YYYY-MM-DD
  quotations?: Quotation[];
  deliveryNotes?: DeliveryNoteDto[];
  bookings?: Booking[];
  collections?: CollectionNote[];
  mqds?: MqdRecord[];
  machines?: Machine[];
  invoices?: InvoiceDto[];
}

export interface UpcomingItem {
  id: string;
  kind: 'delivery' | 'collection';
  date: string;
  title: string;
  subtitle: string;
  overdue: boolean;
  to: string;
}

export interface TodaySummary {
  quotationsOpen: number;
  quotationsOpenValue: number;
  deliveriesPending: number;
  deliveriesDueNow: number;
  onHire: number;
  /** On-hire bookings ending within the next 7 days. */
  dueBackThisWeek: number;
  machinesAvailable: number;
  collectionsOpen: number;
  collectionsDueNow: number;
  mqdsIncomplete: number;
  tpcExpired: number;
  tpcExpiringSoon: number;
  invoicesUnpaid: number;
  invoicesUnpaidAmount: number;
  invoicesOverdue: number;
  upcoming: UpcomingItem[];
}

const addDays = (iso: string, days: number): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const dayOf = (iso: string | null | undefined): string => (iso ? iso.slice(0, 10) : '');

/** Local calendar day, YYYY-MM-DD. */
export function localToday(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function todaySummary(i: TodayInputs): TodaySummary {
  const soon = addDays(i.today, 30);
  const open = (i.quotations ?? []).filter((q) => q.phase === 'Awaiting' || q.phase === 'Tender');
  const pendingDn = (i.deliveryNotes ?? []).filter((d) => !d.confirmedAt);
  const openCn = (i.collections ?? []).filter((c) => ['Draft', 'Scheduled', 'Picked Up'].includes(c.status));
  const cnDate = (c: CollectionNote) => dayOf(c.scheduledCollectionAt) || c.date;
  const tpc = (i.machines ?? []).map((m) => m.tpcExpiryDate).filter((d): d is string => !!d);
  const unpaid = (i.invoices ?? []).filter((v) => v.status === 'Sent' || v.status === 'Overdue');

  const upcoming: UpcomingItem[] = [
    ...pendingDn.map((d): UpcomingItem => ({
      id: d.id, kind: 'delivery', date: d.noteDate, title: `${d.customerName} · ${d.fleetNo}`,
      subtitle: `Delivery ${d.number}${d.qtNumber ? ` · ${d.qtNumber}` : ''}`, overdue: d.noteDate < i.today,
      to: `/docs/delivery-note`,
    })),
    ...openCn.map((c): UpcomingItem => ({
      id: c.id, kind: 'collection', date: cnDate(c), title: `${c.customerName || 'Customer'} · ${c.fleetNo}`,
      subtitle: `Collection ${c.number} · ${c.status}`, overdue: cnDate(c) < i.today, to: `/docs/collection-note?id=${encodeURIComponent(c.id)}`,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);

  return {
    quotationsOpen: open.length,
    quotationsOpenValue: open.reduce((s, q) => s + (Number(q.amount) || 0), 0),
    deliveriesPending: pendingDn.length,
    deliveriesDueNow: pendingDn.filter((d) => d.noteDate <= i.today).length,
    onHire: (i.bookings ?? []).filter((b) => b.status === 'On Hire').length,
    dueBackThisWeek: (i.bookings ?? []).filter((b) => b.status === 'On Hire' && !b.returnedAt && dayOf(b.endDate) >= i.today && dayOf(b.endDate) <= addDays(i.today, 7)).length,
    machinesAvailable: (i.machines ?? []).filter((m) => m.status === 'Available').length,
    collectionsOpen: openCn.length,
    collectionsDueNow: openCn.filter((c) => cnDate(c) <= i.today).length,
    mqdsIncomplete: (i.mqds ?? []).filter((m) => !m.completed).length,
    tpcExpired: tpc.filter((d) => d < i.today).length,
    tpcExpiringSoon: tpc.filter((d) => d >= i.today && d <= soon).length,
    invoicesUnpaid: unpaid.length,
    invoicesUnpaidAmount: unpaid.reduce((s, v) => s + (Number(v.amountDue) || 0), 0),
    invoicesOverdue: unpaid.filter((v) => v.status === 'Overdue' || (!!v.dueDate && v.dueDate < i.today)).length,
    upcoming,
  };
}
