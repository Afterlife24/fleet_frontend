import { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileText, PackageCheck, Plus, QrCode, Upload } from 'lucide-react';
import { QrScanner } from '@/features/gate/QrScanner';
import { DriverSelect } from '@/components/common/ValueSelect';
import { PageHeader } from '@/components/common/PageHeader';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { LoadingState } from '@/components/common/EmptyState';
import { ApiErrorNotice, ApiSessionGate } from '@/components/common/ApiStatus';
import {
  currentFile, downloadStoredFile, fetchDeliveryNote, useAttachSignedCopy, useBookings, useCreateDeliveryNote,
  useConfirmDeliveryScan, useDeliverableQuotations, useDeliveryNoteDocument, useDeliveryNotes, useGenerateDeliveryNotePdf, useMarkDelivered,
  useSubmission, useUpdateDeliveryNote,
} from '@/hooks/api/usePlannerApi';
import { useCompanyProfile } from '@/hooks/useApiResources';
import { dmy } from '@/services/deliveryNotePdf';
import { downloadBlob } from '@/services/collectionPdf';
import type { DeliveryNoteDto } from '@/services/api/documents';
import type { Booking } from '@/types/booking';
import { toastSuccess } from '@/lib/toast-helper';

const selectClass = 'h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-sm';
/** Delivery Note page. Lists, creates and edits delivery notes through `/api/v1/delivery-notes`; waits for the API session. */
export function DeliveryNotePage() {
  return (
    <ApiSessionGate>
      <DeliveryNoteScreen />
    </ApiSessionGate>
  );
}

function DeliveryNoteScreen() {
  const notes = useDeliveryNotes();
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [deliverTarget, setDeliverTarget] = useState<DeliveryNoteDto | null>(null);

  const columns: Column<DeliveryNoteDto>[] = [
    { key: 'number', header: 'DN No.', sortable: true, render: (r) => <span className="font-mono text-xs font-semibold">{r.number}</span> },
    { key: 'qtNumber', header: 'QT number', sortable: true, render: (r) => <span className="font-mono text-xs">{r.qtNumber ?? '—'}</span> },
    { key: 'bookingReference', header: 'Booking', sortable: true },
    { key: 'noteDate', header: 'Date', sortable: true },
    { key: 'customerName', header: 'Customer', sortable: true },
    { key: 'deliveryAddress', header: 'Delivery address' },
    { key: 'driverName', header: 'Driver', render: (r) => <span>{r.driverName ?? '—'}</span> },
    {
      key: 'confirmedAt', header: 'Delivered',
      render: (r) => r.confirmedAt
        ? <span className="text-xs text-emerald-700">Delivered · {dmy(r.confirmedAt)} · {r.confirmedByName ?? '—'}</span>
        : (
          <Button
            size="sm" variant="outline" className="h-7 px-2 text-xs"
            onClick={(e) => { e.stopPropagation(); setDeliverTarget(r); }}
          >
            <PackageCheck className="mr-1 h-3.5 w-3.5" />Mark as delivered
          </Button>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Delivery Note"
        description="Proof of delivery for a quotation: one delivery note per quotation. Mark it delivered here, or the Site Supervisor scans its QR at the site"
        actions={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setScanOpen(true)}><QrCode className="mr-1.5 h-4 w-4" />Scan to confirm</Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}><Plus className="mr-1.5 h-4 w-4" />New Delivery Note</Button>
          </div>
        }
      />
      {notes.isError && <ApiErrorNotice error={notes.error} onRetry={() => void notes.refetch()} />}
      {notes.isLoading && <LoadingState />}
      {notes.data && (
        <DataTable<DeliveryNoteDto>
          columns={columns}
          data={notes.data}
          searchable
          searchPlaceholder="Search delivery notes..."
          searchKeys={['number', 'qtNumber', 'customerName', 'bookingReference', 'driverName', 'deliveryAddress']}
          onRowClick={(r) => setSelectedId(r.id)}
          rowKey={(r) => r.id}
          pageSize={10}
          emptyMessage="No delivery notes yet. Click 'New Delivery Note' to add one."
        />
      )}
      <CreateDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(id) => { setCreateOpen(false); setSelectedId(id); }}
      />
      {selectedId && <DetailDialog id={selectedId} onClose={() => setSelectedId(null)} onMarkDelivered={setDeliverTarget} />}
      <ScanConfirmDialog open={scanOpen} onClose={() => setScanOpen(false)} />
      <MarkDeliveredDialog note={deliverTarget} onClose={() => setDeliverTarget(null)} />
    </div>
  );
}

const formatStamp = (iso: string): string => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
/** Today in the user's time zone as YYYY-MM-DD. */
const todayIso = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Confirmation before "Mark as delivered": names the company and the date being recorded. Confirm marks the note
 * Delivered in the database (now, by this user), puts the fleet On Hire and the quotation Won; Cancel changes nothing.
 */
export function MarkDeliveredDialog({ note, onClose }: { note: DeliveryNoteDto | null; onClose: () => void }) {
  const mark = useMarkDelivered();
  const [error, setError] = useState<unknown>(null);
  useEffect(() => { setError(null); mark.reset(); }, [note?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!note) return null;
  const today = todayIso();
  const confirm = async () => {
    setError(null);
    try {
      const dn = await mark.mutateAsync({ id: note.id, rowVersion: note.rowVersion });
      toastSuccess(`Delivery note ${dn.number} marked as delivered`);
      onClose();
    } catch (err) {
      setError(err);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !mark.isPending) onClose(); }}>
      <DialogContent className="max-w-md" data-testid="mark-delivered-dialog">
        <DialogHeader>
          <DialogTitle>Mark as delivered?</DialogTitle>
          <DialogDescription>Please check the company and the date before you confirm.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2 text-sm">
          <p data-testid="mark-delivered-message">
            To <span className="font-semibold">{note.customerName}</span>, on <span className="font-semibold">{dmy(today)}</span>,
            we are marking delivery note <span className="font-semibold">{note.number}</span> as delivered.
          </p>
          <p className="text-muted-foreground">
            Fleet {note.fleetNo} goes On Hire{note.qtNumber ? ` and quotation ${note.qtNumber} is Won` : ''}. This cannot be undone here.
          </p>
          {note.noteDate !== today && (
            <p className="text-amber-700" data-testid="mark-delivered-date-note">The delivery date on the note is {dmy(note.noteDate)}.</p>
          )}
          {error != null && <ApiErrorNotice error={error} />}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={mark.isPending} onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={mark.isPending} onClick={() => void confirm()}>
            {mark.isPending ? 'Marking...' : 'Confirm'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Site Supervisor at the customer site: scans the QR on the printed Delivery Note (or pastes its text).
 * The server checks the company, quotation number, delivery date and fleet number, then in one step marks the note Delivered,
 * puts the fleet On Hire in the planner and makes the quotation Won. If the hire cannot start, nothing changes.
 */
function ScanConfirmDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const confirm = useConfirmDeliveryScan();
  const [manual, setManual] = useState('');
  const [done, setDone] = useState<DeliveryNoteDto | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [scanKey, setScanKey] = useState(0);

  const reset = () => { setManual(''); setDone(null); setError(null); confirm.reset(); setScanKey((k) => k + 1); };
  const close = () => { reset(); onClose(); };
  const submit = async (payload: string) => {
    setError(null);
    try {
      const dn = await confirm.mutateAsync(payload.trim());
      setDone(dn);
      toastSuccess(`Delivery ${dn.number} delivered: fleet on hire`);
    } catch (err) {
      setError(err);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Confirm delivery</DialogTitle>
          <DialogDescription>Scan the QR code on the Delivery Note at the customer site.</DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="space-y-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm" data-testid="scan-confirmed">
            <div className="flex items-center gap-2 font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4" /> Delivery {done.number} delivered
            </div>
            <div>Customer: {done.customerName}</div>
            <div>Quotation: {done.qtNumber ?? done.bookingReference} &middot; Fleet: {done.fleetNo} (now On Hire, quotation Won)</div>
            <div>Scanned: {done.confirmedAt ? formatStamp(done.confirmedAt) : ''} · {done.confirmedByName ?? ''}</div>
          </div>
        ) : (
          <div className="space-y-3">
            {error != null && <ApiErrorNotice error={error} />}
            {open && !confirm.isPending && (
              <QrScanner key={scanKey} active={open && !confirm.isPending} onDecode={(text) => void submit(text)} />
            )}
            <div className="space-y-1">
              <label htmlFor="dn-qr-manual" className="text-xs font-medium text-muted-foreground">Or paste the QR text</label>
              <div className="flex gap-2">
                <Input id="dn-qr-manual" value={manual} placeholder="AXLEOPS-DN:..." onChange={(e) => setManual(e.target.value)} />
                <Button type="button" disabled={!manual.trim() || confirm.isPending} onClick={() => void submit(manual)}>Confirm</Button>
              </div>
            </div>
          </div>
        )}
        <DialogFooter>
          {done && <Button type="button" variant="outline" onClick={reset}>Scan another</Button>}
          <Button type="button" variant={done ? 'default' : 'outline'} onClick={close}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateDialog({ open, onClose, onCreated }: {
  open: boolean; onClose: () => void; onCreated: (id: string) => void;
}) {
  const quotations = useDeliverableQuotations(open);
  const create = useCreateDeliveryNote();
  const submission = useSubmission();
  const [quotationId, setQuotationId] = useState('');
  const [noteDate, setNoteDate] = useState('');
  const [address, setAddress] = useState('');
  const [driverName, setDriverName] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    if (!open) return;
    setQuotationId(''); setNoteDate(''); setAddress(''); setDriverName(''); setNotes(''); setError(null);
  }, [open]);
  const options = quotations.data ?? [];
  const selected = options.find((q) => q.quotationId === quotationId);
  const phaseLabel = (p: string) => (p === 'WON' ? 'Won' : p === 'TENDER' ? 'Tender' : 'Awaiting');
  // The delivery date is the hire start date of the quotation; the server refuses any other date.
  const pick = (id: string) => {
    setQuotationId(id);
    const q = options.find((x) => x.quotationId === id && x.available);
    if (!q) { setQuotationId(''); setNoteDate(''); setAddress(''); return; }
    setNoteDate(q.hireStartDate ?? '');
    setAddress(q?.deliveryAddress ?? '');
  };
  const save = async () => {
    setError(null);
    try {
      const dn = await create.mutateAsync({
        body: {
          quotationId, noteDate, ...(address.trim() ? { deliveryAddress: address.trim() } : {}),
          driverName: driverName.trim() || null, notes: notes.trim() || null,
        },
        submissionId: submission.id(),
      });
      submission.renew();
      toastSuccess(selected && selected.phase !== 'WON'
        ? `Delivery note ${dn.number} created; quotation ${selected.quotationNo} is now Won`
        : `Delivery note ${dn.number} created`);
      onCreated(dn.id);
    } catch (err) {
      setError(err); // entered values are kept
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>New Delivery Note</DialogTitle>
          <DialogDescription>Choose a quotation (any stage except Lost). Creating the delivery note marks the quotation as Won.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {error != null && <ApiErrorNotice error={error} />}
          <div className="space-y-1">
            <label htmlFor="dn-quotation" className="text-xs font-medium text-muted-foreground">Quotation <span className="text-rose-500">*</span></label>
            <select id="dn-quotation" className={selectClass} value={quotationId} onChange={(e) => pick(e.target.value)}>
              <option value="">Select a quotation</option>
              {options.map((q) => (
                <option key={q.quotationId} value={q.quotationId} disabled={!q.available}>
                  {q.quotationNo} &middot; {q.customerName}{q.fleetNo ? ` \u00B7 ${q.fleetNo}` : ''} &middot; {phaseLabel(q.phase)}
                  {!q.available && q.reason ? ` (${q.reason})` : ''}
                </option>
              ))}
            </select>
            {quotations.isLoading && <p className="text-xs text-muted-foreground">Loading quotations...</p>}
            {quotations.data && options.length === 0 && (
              <p className="text-xs text-muted-foreground">No quotations yet. Create one in CRM.</p>
            )}
            {quotations.data && options.length > 0 && !options.some((q) => q.available) && (
              <p className="text-xs text-muted-foreground">No quotation is ready. A quotation needs a fleet and hire dates in its hire agreement.</p>
            )}
            {selected && selected.phase !== 'WON' && (
              <p className="text-xs text-amber-700" data-testid="dn-will-win">Quotation {selected.quotationNo} will be marked as Won.</p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="dn-date" className="text-xs font-medium text-muted-foreground">Delivery date</label>
              <Input id="dn-date" type="date" value={noteDate} onChange={(e) => setNoteDate(e.target.value)} />
              {selected?.hireStartDate && <p className="text-xs text-muted-foreground">Must be the hire start date ({dmy(selected.hireStartDate)}).</p>}
            </div>
            <div className="space-y-1">
              <label htmlFor="dn-driver" className="text-xs font-medium text-muted-foreground">Driver</label>
              <DriverSelect id="dn-driver" value={driverName} onChange={setDriverName} />
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="dn-address" className="text-xs font-medium text-muted-foreground">Delivery address</label>
            <Input id="dn-address" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div className="space-y-1">
            <label htmlFor="dn-notes" className="text-xs font-medium text-muted-foreground">Notes</label>
            <Textarea id="dn-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={!quotationId || !noteDate || create.isPending} onClick={() => void save()}>
            {create.isPending ? 'Creating...' : 'Create Delivery Note'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}function DetailDialog({ id, onClose, onMarkDelivered }: { id: string; onClose: () => void; onMarkDelivered: (dn: DeliveryNoteDto) => void }) {
  const notes = useDeliveryNotes();
  const bookings = useBookings();
  const dn = notes.data?.find((d) => d.id === id) ?? null;
  const booking: Booking | undefined = bookings.data?.find((b) => b.id === dn?.bookingId);
  const document = useDeliveryNoteDocument(id);
  const update = useUpdateDeliveryNote();
  const generate = useGenerateDeliveryNotePdf();
  const attach = useAttachSignedCopy();
  const genSubmission = useSubmission();
  const company = useCompanyProfile().data;
  const attachSubmission = useSubmission();

  const [receivedByName, setReceivedByName] = useState('');
  const [driverName, setDriverName] = useState('');
  const [notesText, setNotesText] = useState('');
  const [rowVersion, setRowVersion] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const [reloading, setReloading] = useState(false);
  const [signedFile, setSignedFile] = useState<File | null>(null);
  const [replaceReason, setReplaceReason] = useState('');
  const [loaded, setLoaded] = useState(false);

  // Fill the form once when the note first arrives; later list refreshes never overwrite what was typed.
  useEffect(() => {
    if (!dn || loaded) return;
    setReceivedByName(dn.receivedByName ?? '');
    setDriverName(dn.driverName ?? '');
    setNotesText(dn.notes ?? '');
    setRowVersion(dn.rowVersion);
    setLoaded(true);
  }, [dn, loaded]);

  const doc = document.data ?? null;
  const pdf = currentFile(doc, 'Generated PDF');
  const signed = currentFile(doc, 'Signed Copy');

  const patch = () => ({
    receivedByName: receivedByName.trim() || null,
    driverName: driverName.trim() || null,
    notes: notesText.trim() || null,
  });

  const save = async (): Promise<DeliveryNoteDto | null> => {
    if (!dn) return null;
    setError(null);
    try {
      const saved = await update.mutateAsync({ id: dn.id, rowVersion, patch: patch() });
      setRowVersion(saved.rowVersion);
      toastSuccess('Delivery note saved');
      return saved;
    } catch (err) {
      setError(err); // the form keeps every entered value
      return null;
    }
  };

  const reload = async () => {
    if (!dn) return;
    setReloading(true);
    try {
      setRowVersion((await fetchDeliveryNote(dn.id)).rowVersion); // entered values are not touched
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setReloading(false);
    }
  };

  const onGenerate = async () => {
    if (!dn) return;
    setError(null);
    const saved = await save(); // the PDF shows what is on screen, so save first
    if (!saved) return;
    try {
      await generate.mutateAsync({ dn: saved, company, submissionId: genSubmission.id() });
      genSubmission.renew();
      toastSuccess('PDF generated and stored');
    } catch (err) {
      setError(err);
    }
  };

  const onDownload = async (file: typeof pdf) => {
    if (!file) return;
    setError(null);
    try {
      downloadBlob(await downloadStoredFile(file), file.originalName);
    } catch (err) {
      setError(err);
    }
  };

  const onAttach = async () => {
    if (!dn || !doc || !signedFile) return;
    setError(null);
    try {
      await attach.mutateAsync({
        dnId: dn.id, doc, file: signedFile, replacementReason: signed ? replaceReason.trim() : undefined,
        submissionId: attachSubmission.id(),
      });
      attachSubmission.renew();
      setSignedFile(null); setReplaceReason('');
      toastSuccess('Signed copy stored');
    } catch (err) {
      setError(err);
    }
  };

  const saving = update.isPending || generate.isPending;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{dn ? `Delivery Note ${dn.number}` : 'Delivery Note'}</DialogTitle>
          <DialogDescription>
            {dn ? `${dn.qtNumber ? `${dn.qtNumber} \u00B7 ` : ''}Booking ${dn.bookingReference}${booking ? ` · ${booking.customerName} · ${booking.assetNumber}` : ''}` : 'Loading...'}
          </DialogDescription>
        </DialogHeader>
        {dn && (
          <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="dn-confirmation">
            {dn.confirmedAt
              ? (
                <span className="text-emerald-700">
                  Delivered {formatStamp(dn.confirmedAt)} by {dn.confirmedByName ?? '—'} ({dn.confirmationMethod === 'MANUAL' ? 'marked as delivered' : 'QR scan'})
                </span>
              )
              : (
                <>
                  <span className="text-muted-foreground">Pending. Mark it delivered here, or the Site Supervisor scans the QR on the PDF.</span>
                  <Button type="button" size="sm" className="ml-auto" onClick={() => onMarkDelivered(dn)}>
                    <PackageCheck className="mr-1 h-4 w-4" />Mark as delivered
                  </Button>
                </>
              )}
          </div>
        )}
        {error != null && <ApiErrorNotice error={error} onReload={() => void reload()} reloading={reloading} />}
        {!dn && <LoadingState />}
        {dn && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <span className="text-xs font-medium text-muted-foreground">Delivery address</span>
                <p className="text-sm">{dn.deliveryAddress}</p>
              </div>
              <div className="space-y-1">
                <label htmlFor="dn-received" className="text-xs font-medium text-muted-foreground">Received by</label>
                <Input id="dn-received" value={receivedByName} onChange={(e) => setReceivedByName(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label htmlFor="dn-driver-edit" className="text-xs font-medium text-muted-foreground">Driver</label>
                <DriverSelect id="dn-driver-edit" value={driverName} onChange={setDriverName} />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="dn-notes-edit" className="text-xs font-medium text-muted-foreground">Notes</label>
                <Textarea id="dn-notes-edit" rows={2} value={notesText} onChange={(e) => setNotesText(e.target.value)} />
              </div>
            </div>

            <div className="space-y-3 rounded-md border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium">Delivery note PDF</span>
                {pdf ? <Badge variant="outline">Stored</Badge> : <Badge variant="secondary">Not generated</Badge>}
                <div className="ml-auto flex gap-2">
                  <Button type="button" size="sm" disabled={saving} onClick={() => void onGenerate()}>
                    {generate.isPending ? 'Generating...' : pdf ? 'Regenerate PDF' : 'Generate PDF'}
                  </Button>
                  <Button type="button" size="sm" variant="outline" disabled={!pdf} onClick={() => void onDownload(pdf)}>
                    <Download className="mr-1 h-4 w-4" />Download
                  </Button>
                </div>
              </div>
              <div className="space-y-2 border-t pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Upload className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium">Signed copy <span className="font-normal text-muted-foreground">(optional)</span></span>
                  {signed ? <Badge variant="outline">{signed.originalName}</Badge> : <Badge variant="secondary">None</Badge>}
                  {signed && (
                    <Button type="button" size="sm" variant="outline" className="ml-auto" onClick={() => void onDownload(signed)}>
                      <Download className="mr-1 h-4 w-4" />Download
                    </Button>
                  )}
                </div>
                <input
                  aria-label="Signed copy file" type="file" accept="application/pdf,image/png,image/jpeg" className="text-sm"
                  disabled={!pdf} onChange={(e) => setSignedFile(e.target.files?.[0] ?? null)}
                />
                {!pdf && <p className="text-xs text-muted-foreground">Generate the PDF first; the signed copy attaches to it.</p>}
                {signed && signedFile && (
                  <Input aria-label="Replacement reason" placeholder="Reason for replacing the signed copy" value={replaceReason} onChange={(e) => setReplaceReason(e.target.value)} />
                )}
                <Button
                  type="button" size="sm" variant="outline"
                  disabled={!pdf || !signedFile || attach.isPending || (!!signed && !replaceReason.trim())}
                  onClick={() => void onAttach()}
                >
                  {attach.isPending ? 'Uploading...' : 'Upload signed copy'}
                </Button>
              </div>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Close</Button>
          <Button type="button" disabled={!dn || saving} onClick={() => void save()}>{update.isPending ? 'Saving...' : 'Save Changes'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
