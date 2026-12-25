import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField, FormSection } from '@/components/common/FormLayout';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ApiErrorNotice } from '@/components/common/ApiStatus';
import { useSubmission } from '@/hooks/useApiResources';
import { useFormShortcuts } from '@/lib/useFormShortcuts';
import { useBookingsInvoices, useInitiateCollection, useOnHireBookings } from '@/hooks/api/useCollectionApi';
import { collectionNoteFromDto, mqdFromDto, tpsFromDto, type DocMapContext } from '@/services/api/collectionMappers';
import { browserOrgId } from '@/services/api/readAdapters';
import type { InitiateResult } from '@/services/collectionDocs';
import type { BookingDto } from '@/services/api/bookings';
import type { MqdReportDto, ServiceReportDto } from '@/services/api/documents';

interface InitiateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Selects the On Hire booking of this machine. */
  preselectMachineId?: string;
  /** Selects this On Hire booking. */
  preselectBookingId?: string;
  onCreated?: (result: InitiateResult) => void;
}

const NO_INVOICE = '';
const todayIso = () => new Date().toISOString().slice(0, 10);
const bookingLabel = (b: BookingDto) =>
  `${b.fleetNo || b.assetNo}${b.machineModel ? ` – ${b.machineModel}` : ''} · ${b.customerName} · ${b.reference}`;

export function InitiateDialog({ open, onOpenChange, preselectMachineId, preselectBookingId, onCreated }: InitiateDialogProps) {
  const bookingsQuery = useOnHireBookings(open);
  const bookings = useMemo(() => bookingsQuery.data ?? [], [bookingsQuery.data]);
  const initiate = useInitiateCollection();
  const submission = useSubmission();
  const [bookingId, setBookingId] = useState('');
  const [date, setDate] = useState(todayIso());
  const [invoiceId, setInvoiceId] = useState(NO_INVOICE);
  const [remarks, setRemarks] = useState('');
  const [result, setResult] = useState<InitiateResult | null>(null);
  const [error, setError] = useState<unknown>(null);

  const booking = bookings.find((b) => b.id === bookingId);
  const { items: invoiceItems } = useBookingsInvoices(bookings);
  // Invoice comes first: it lists every On Hire booking's invoices, or only the chosen booking's once one is picked.
  const invoices = booking ? invoiceItems.filter((i) => i.bookingId === booking.id) : invoiceItems;
  const pickInvoice = (id: string) => {
    setInvoiceId(id);
    const hit = invoiceItems.find((i) => i.invoice.id === id);
    if (hit) setBookingId(hit.bookingId);
  };
  const pickBooking = (id: string) => {
    setBookingId(id);
    if (!invoiceItems.some((i) => i.invoice.id === invoiceId && i.bookingId === id)) setInvoiceId(NO_INVOICE);
  };

  useEffect(() => {
    if (!open) return;
    setResult(null);
    setError(null);
    setDate(todayIso());
    setInvoiceId(NO_INVOICE);
    setRemarks('');
    setBookingId(preselectBookingId ?? '');
  }, [open, preselectBookingId]);

  // A machine preselect resolves to its On Hire booking once the bookings are loaded.
  useEffect(() => {
    if (!open || preselectBookingId || !preselectMachineId) return;
    const match = bookings.find((b) => b.machineId === preselectMachineId);
    if (match) setBookingId((cur) => cur || match.id);
  }, [open, preselectBookingId, preselectMachineId, bookings]);

  const canSubmit = !!booking && invoiceId !== NO_INVOICE && date !== '' && !result?.ok && !initiate.isPending;

  const handleSubmit = async () => {
    if (!booking || !canSubmit) return;
    setError(null);
    const startedAt = Date.now();
    try {
      const bundle = await initiate.mutateAsync({
        bookingId: booking.id,
        input: {
          scheduledCollectionAt: new Date(`${date}T00:00:00`).toISOString(),
          relatedInvoiceId: invoiceId,
          ...(remarks.trim() ? { remarks: remarks.trim() } : {}),
        },
        submissionId: submission.id(),
      });
      submission.renew();
      const ctx: DocMapContext = { orgId: browserOrgId(), bookings: new Map([[booking.id, booking]]) };
      const cn = collectionNoteFromDto(bundle.collectionNote, ctx);
      const existing = Date.parse(bundle.collectionNote.createdAt) < startedAt - 5_000;
      const r: InitiateResult = {
        ok: true,
        cn,
        mqd: bundle.mqdReport ? mqdFromDto({ ...bundle.mqdReport, bookingReference: booking.reference } as MqdReportDto, ctx) : undefined,
        tps: bundle.serviceReport
          ? tpsFromDto({ ...bundle.serviceReport, bookingReference: booking.reference, lines: [] } as ServiceReportDto, ctx)
          : undefined,
        notices: existing
          ? [{ level: 'info', message: `An open collection note already exists for this booking (${cn.number}); no new documents were created.` }]
          : bundle.transportJob
            ? [{ level: 'info', message: `Transport job ${bundle.transportJob.reference} was created.` }]
            : [],
      };
      setResult(r);
      onCreated?.(r);
    } catch (err) {
      setError(err);
    }
  };

  // Ctrl/Cmd+Enter initiates; reloading the tab with a half-filled form asks first.
  useFormShortcuts({
    open,
    dirty: !result?.ok && (!!bookingId || invoiceId !== NO_INVOICE || !!remarks.trim()),
    onSubmit: () => void handleSubmit(),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Initiate Off-Hire / Collection</DialogTitle>
          <DialogDescription>Creates the collection note and linked documents for a booking that is On Hire.</DialogDescription>
        </DialogHeader>
        {bookingsQuery.isError ? (
          <ApiErrorNotice error={bookingsQuery.error} onRetry={() => void bookingsQuery.refetch()} />
        ) : bookingsQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading bookings...</p>
        ) : bookings.length === 0 ? (
          <p className="text-sm text-muted-foreground">No bookings are currently On Hire, so there is nothing to collect.</p>
        ) : (
          <div className="min-w-0 space-y-4">
            <FormSection step={1} title="What to collect" description="Pick the quotation first to narrow the bookings, or choose the On Hire booking directly." columns={1}>
              <FormField label="Quotation" htmlFor="initiate-invoice" required>
                <Select value={invoiceId} onValueChange={pickInvoice} disabled={!!result?.ok}>
                  <SelectTrigger id="initiate-invoice" className="min-w-0 gap-2 text-left max-sm:h-11 [&>span]:min-w-0 [&>span]:truncate">
                    <SelectValue placeholder="Select a quotation" />
                  </SelectTrigger>
                  <SelectContent>
                    {invoices.map((i) => (
                      <SelectItem key={i.invoice.id} value={i.invoice.id}>{i.invoice.invoiceNo}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="Booking" htmlFor="initiate-booking" required>
                <Select value={bookingId} onValueChange={pickBooking} disabled={!!result?.ok}>
                  <SelectTrigger id="initiate-booking" className="min-w-0 gap-2 text-left max-sm:h-11 [&>span]:min-w-0 [&>span]:truncate">
                    <SelectValue placeholder="Select an On Hire booking" />
                  </SelectTrigger>
                  <SelectContent>
                    {bookings.map((b) => (
                      <SelectItem key={b.id} value={b.id}>{bookingLabel(b)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            </FormSection>
            <FormSection step={2} title="Schedule" description="The day the machine is picked up from the site." columns={2}>
              <FormField label="Collection date" htmlFor="initiate-date" required>
                <Input id="initiate-date" className="max-sm:h-11" type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={!!result?.ok} />
              </FormField>
              <FormField label="Remarks" htmlFor="initiate-remarks">
                <Input id="initiate-remarks" className="max-sm:h-11" value={remarks} placeholder="e.g. Customer to clear access" onChange={(e) => setRemarks(e.target.value)} disabled={!!result?.ok} />
              </FormField>
            </FormSection>
          </div>
        )}
        {error != null && <ApiErrorNotice error={error} />}
        {result && (
          <div className="space-y-2 text-sm">
            {result.ok && (
              <ul className="list-disc pl-5">
                {result.cn && <li>Collection Note: {result.cn.number}</li>}
                {result.mqd && <li>MQD: {result.mqd.number}</li>}
                {result.tps && <li>Third-Party Services: {result.tps.number}</li>}
              </ul>
            )}
            {result.notices.map((n, i) => (
              <p key={i} role={n.level === 'error' ? 'alert' : undefined} className={n.level === 'error' ? 'text-destructive' : 'text-muted-foreground'}>
                {n.message}
              </p>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" className="max-sm:h-11 max-sm:w-full" onClick={() => onOpenChange(false)}>
            {result?.ok ? 'Close' : 'Cancel'}
          </Button>
          <Button className="max-sm:h-11 max-sm:w-full" onClick={() => void handleSubmit()} disabled={!canSubmit}>
            {initiate.isPending ? 'Initiating...' : 'Initiate'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default InitiateDialog;
