// The chain of one hire, from quotation to invoice, worked out from data the screens already load. Pure, so it is easy to test.
import type { Quotation } from '@/types/quotation';
import type { HireAgreement } from '@/types/hireagreement';
import type { CustomerLpoDto } from '@/types/api';
import type { DeliveryNoteDto } from '@/services/api/documents';
import type { Booking } from '@/types/booking';
import type { CollectionNote, MqdRecord } from '@/types/collection';
import type { InvoiceDto } from '@/services/api/invoices';

export type StepState = 'done' | 'current' | 'todo' | 'stopped';

export interface JourneyStep {
  key: 'quotation' | 'agreement' | 'lpo' | 'delivery' | 'onhire' | 'return' | 'invoice';
  label: string;
  state: StepState;
  /** What exists for this step (numbers, dates), or what is still to do. */
  detail: string;
  /** Screen where the step's document is (or is created). */
  to: string;
}

export interface JourneyInputs {
  quotation: Quotation;
  agreements?: HireAgreement[];
  lpos?: CustomerLpoDto[];
  deliveryNotes?: DeliveryNoteDto[];
  bookings?: Booking[];
  collections?: CollectionNote[];
  mqds?: MqdRecord[];
  invoices?: InvoiceDto[];
}

const day = (iso?: string | null) => (iso ? iso.slice(0, 10) : '');

export function hireJourney(i: JourneyInputs): JourneyStep[] {
  const q = i.quotation;
  const lost = q.phase === 'Lost';
  const agreement = (i.agreements ?? []).find((a) => a.quotationId === q.id && a.status !== 'Cancelled');
  const lpos = (i.lpos ?? []).filter((l) => l.quotationId === q.id);
  const dns = (i.deliveryNotes ?? []).filter((d) => d.qtNumber === q.number);
  const delivered = dns.find((d) => !!d.confirmedAt);
  const bookingIds = new Set(dns.map((d) => d.bookingId));
  const booking = (i.bookings ?? []).find((b) => bookingIds.has(b.id) || (!!agreement && b.hireAgreementId === agreement.id));
  const cns = (i.collections ?? []).filter((c) => c.quotationId === q.id && c.status !== 'Cancelled');
  const collected = cns.find((c) => !!c.collectedAt || c.status === 'Collected' || c.status === 'Closed');
  const mqds = (i.mqds ?? []).filter((m) => m.quotationId === q.id);
  const invoices = (i.invoices ?? []).filter((v) => v.quotationNo === q.number && v.status !== 'Cancelled');
  const returned = !!booking?.returnedAt || !!collected;
  const onHire = !!delivered || booking?.status === 'On Hire' || !!booking?.onHireAt;

  const raw: (Omit<JourneyStep, 'state'> & { done: boolean })[] = [
    {
      key: 'quotation', label: 'Quotation', to: '/crm', done: q.phase === 'Won',
      detail: lost ? `Lost${q.lostReason ? ` · ${q.lostReason}` : ''}` : `${q.number} · ${q.phase}`,
    },
    {
      key: 'agreement', label: 'Hire agreement', to: '/docs/quotation', done: !!agreement && agreement.status !== 'Draft',
      detail: agreement ? `${agreement.agreementNo} · ${agreement.status}` : 'Not created yet',
    },
    {
      key: 'lpo', label: 'Customer LPO', to: '/docs/lpo', done: lpos.length > 0,
      detail: lpos.length ? lpos.map((l) => l.lpoNo).join(', ') : 'Not received yet',
    },
    {
      key: 'delivery', label: 'Delivery', to: '/docs/delivery-note', done: !!delivered,
      detail: delivered ? `${delivered.number} · delivered ${day(delivered.confirmedAt)}` : dns.length ? `${dns[0].number} · to confirm` : 'No delivery note yet',
    },
    {
      key: 'onhire', label: 'On hire', to: '/planner', done: onHire,
      detail: booking ? `${booking.fleetNo ?? booking.assetNumber} · ${day(booking.startDate)} → ${day(booking.endDate)}` : onHire ? 'At the customer site' : 'Not on hire yet',
    },
    {
      key: 'return', label: 'Return', to: '/docs/collection-note', done: returned,
      detail: collected ? `${collected.number} · collected` : cns.length ? `${cns[0].number} · ${cns[0].status}${mqds.length ? ` · MQD ${mqds.every((m) => m.completed) ? 'done' : 'open'}` : ''}` : 'No collection yet',
    },
    {
      key: 'invoice', label: 'Invoice', to: '/docs/invoice', done: invoices.length > 0 && invoices.every((v) => v.status === 'Paid'),
      detail: invoices.length ? `${invoices.length} invoice${invoices.length > 1 ? 's' : ''} · ${invoices.filter((v) => v.status === 'Paid').length} paid` : 'Not invoiced yet',
    },
  ];

  // The first step that isn't done is the current one; a lost quotation stops the chain.
  let current = false;
  return raw.map(({ done, ...s }) => {
    let state: StepState;
    if (lost) state = s.key === 'quotation' ? 'stopped' : 'todo';
    else if (done) state = 'done';
    else if (!current) { state = 'current'; current = true; }
    else state = 'todo';
    return { ...s, state };
  });
}

/** The next thing to do for this hire, or null when everything is done (or the quotation was lost). */
export function nextStep(steps: JourneyStep[]): JourneyStep | null {
  return steps.find((s) => s.state === 'current') ?? null;
}
