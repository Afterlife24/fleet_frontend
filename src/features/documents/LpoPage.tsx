import { useEffect, useState } from 'react';
import { Download, Paperclip, Plus } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { DataTable, type Column, type QuickFilter } from '@/components/tables/DataTable';
import { useOpenOnParam } from '@/lib/useOpenOnParam';
import { confirmDiscard, useFormShortcuts } from '@/lib/useFormShortcuts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormField, FormSection } from '@/components/common/FormLayout';
import { SELECT_CLASS, invalid } from '@/components/common/formClasses';
import { LoadingState } from '@/components/common/EmptyState';
import { ApiErrorNotice, ApiSessionGate, describeApiError, errorText } from '@/components/common/ApiStatus';
import {
  fetchLpo, uploadLpoFile, useCreateLpo, useCrmData, useLpos, useSubmission, useUpdateLpo,
} from '@/hooks/useApiResources';
import { FileScanError, waitUntilScanned } from '@/services/api/files';
import type { CustomerLpoDto } from '@/types/api';
import { formatCurrency } from '@/utils/format';
import { toastError, toastSuccess } from '@/lib/toast-helper';
import { fetchFileBlob } from '@/services/api/fileDownload';
import { downloadBlob } from '@/services/collectionPdf';

/** The name the attachment downloads under: its original name, else the LPO number with the type's extension. */
function attachmentName(r: Pick<CustomerLpoDto, 'lpoNo' | 'fileName' | 'fileContentType'>): string {
  if (r.fileName) return r.fileName;
  const ext = r.fileContentType === 'image/png' ? 'png' : r.fileContentType === 'image/jpeg' ? 'jpg' : 'pdf';
  return `${r.lpoNo.trim().replace(/[^A-Za-z0-9._-]+/g, '-')}.${ext}`;
}

/** Downloads the LPO's attached file. A click in the table never opens the edit form. */
function AttachmentButton({ lpo }: { lpo: CustomerLpoDto }) {
  const [busy, setBusy] = useState(false);
  if (!lpo.fileId) return <span className="text-muted-foreground">—</span>;
  const name = attachmentName(lpo);
  return (
    <Button
      size="sm" variant="outline" className="h-7 max-w-[14rem] px-2 text-xs" disabled={busy}
      title={name} aria-label={`Download attachment ${name} of LPO ${lpo.lpoNo}`}
      onClick={async (e) => {
        e.stopPropagation();
        setBusy(true);
        try {
          downloadBlob(await fetchFileBlob(lpo.fileId!), name);
        } catch (err) {
          toastError(errorText(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Download className="mr-1 h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{busy ? 'Downloading...' : name}</span>
    </Button>
  );
}


/** Days from today (local date) to an ISO date; negative when it is in the past. */
function daysUntil(iso: string): number {
  const today = new Date();
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((Date.parse(iso.slice(0, 10)) - start) / 86_400_000);
}
const QUICK_FILTERS: QuickFilter<CustomerLpoDto>[] = [
  { label: 'Expiring in 30 days', test: (r) => !!r.validUntil && daysUntil(r.validUntil) >= 0 && daysUntil(r.validUntil) <= 30 },
  { label: 'Without file', test: (r) => !r.fileId },
];

/** Customer LPO page. Lists, creates and edits LPOs through `/api/v1/customer-lpos`; waits for the API session. */
export function LpoPage() {
  return (
    <ApiSessionGate>
      <LpoScreen />
    </ApiSessionGate>
  );
}

function LpoScreen() {
  const lpos = useLpos();
  const crm = useCrmData();
  const [editing, setEditing] = useState<CustomerLpoDto | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  // "+ New" and the command palette open the form with ?new=1.
  useOpenOnParam(() => { setEditing(null); setFormOpen(true); });

  const quotationNo = new Map((crm.data?.quotations ?? []).map((q) => [q.id, q.number]));
  const customerName = new Map((crm.data?.quotations ?? []).map((q) => [q.id, q.customerName]));

  const columns: Column<CustomerLpoDto>[] = [
    { key: 'lpoNo', header: 'LPO No.', sortable: true, render: (r) => <span className="font-mono text-xs font-semibold">{r.lpoNo}</span> },
    { key: 'customerId', header: 'Customer', render: (r) => <span>{customerName.get(r.quotationId) ?? ''}</span> },
    { key: 'quotationId', header: 'Quotation', render: (r) => <span className="font-mono text-xs">{quotationNo.get(r.quotationId) ?? ''}</span> },
    { key: 'receivedOn', header: 'Received', sortable: true },
    { key: 'validUntil', header: 'Valid until', render: (r) => <span>{r.validUntil ?? '—'}</span> },
    { key: 'amount', header: 'Amount', sortable: true, sortAccessor: (r) => Number(r.amount ?? 0), render: (r) => <span className="tabular-nums">{r.amount ? formatCurrency(Number(r.amount), r.currencyCode) : '—'}</span> },
    { key: 'fileId', header: 'Attachment', render: (r) => <AttachmentButton lpo={r} /> },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customer LPO"
        description="Local purchase orders received from customers, linked to a quotation"
        actions={<Button size="sm" onClick={() => { setEditing(null); setFormOpen(true); }}><Plus className="mr-1.5 h-4 w-4" />New LPO</Button>}
      />
      {lpos.isError && <ApiErrorNotice error={lpos.error} onRetry={() => void lpos.refetch()} />}
      {lpos.isLoading && <LoadingState />}
      {lpos.data && (
        <DataTable<CustomerLpoDto>
          columns={columns}
          data={lpos.data}
          searchable
          searchPlaceholder="Search LPOs..."
          searchKeys={['lpoNo']}
          onRowClick={(r) => { setEditing(r); setFormOpen(true); }}
          rowKey={(r) => r.id}
          activeRowKey={formOpen ? editing?.id ?? null : null}
          quickFilters={QUICK_FILTERS}
          pageSize={10}
          emptyMessage="No LPOs yet. Click 'New LPO' to add one."
        />
      )}
      <LpoFormDialog open={formOpen} editing={editing} onClose={() => { setFormOpen(false); setEditing(null); }} />
    </div>
  );
}

interface FormState { quotationId: string; hireAgreementId: string; lpoNo: string; receivedOn: string; validUntil: string; amount: string; notes: string }
const EMPTY: FormState = { quotationId: '', hireAgreementId: '', lpoNo: '', receivedOn: new Date().toISOString().slice(0, 10), validUntil: '', amount: '', notes: '' };

function LpoFormDialog({ open, editing, onClose }: { open: boolean; editing: CustomerLpoDto | null; onClose: () => void }) {
  const crm = useCrmData();
  const create = useCreateLpo();
  const update = useUpdateLpo();
  const submission = useSubmission();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [uploadedFileId, setUploadedFileId] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [rowVersion, setRowVersion] = useState(0);
  const [saving, setSaving] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [initial, setInitial] = useState<FormState>(EMPTY);

  useEffect(() => {
    if (!open) return;
    setError(null); setFile(null); setUploadedFileId(null);
    if (editing) {
      const start: FormState = {
        quotationId: editing.quotationId, hireAgreementId: editing.hireAgreementId ?? '', lpoNo: editing.lpoNo,
        receivedOn: editing.receivedOn, validUntil: editing.validUntil ?? '', amount: editing.amount ?? '', notes: editing.notes ?? '',
      };
      setForm(start); setInitial(start);
      setRowVersion(editing.rowVersion);
    } else {
      const start: FormState = { ...EMPTY, receivedOn: new Date().toISOString().slice(0, 10) };
      setForm(start); setInitial(start);
    }
  }, [open, editing]);

  const set = (k: keyof FormState, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const isEdit = !!editing;
  const quotations = crm.data?.quotations ?? [];
  const agreements = (crm.data?.agreements ?? []).filter((a) => a.quotationId === form.quotationId && a.status !== 'Cancelled');
  const valid = form.quotationId && form.lpoNo.trim() && form.receivedOn;
  const fieldErrors = error ? describeApiError(error).fieldErrors : {};

  const dirty = !!file || (Object.keys(form) as (keyof FormState)[]).some((k) => form[k] !== initial[k]);
  // Ctrl/Cmd+Enter saves; closing with unsaved changes asks first.
  useFormShortcuts({ open, dirty, onSubmit: () => { if (valid && !saving) void save(); } });
  const requestClose = () => { void confirmDiscard(dirty).then((ok) => { if (ok) onClose(); }); };

  /** Uploads once, then waits for the scan to finish. The file can only be attached when it is Clean. */
  const ensureCleanFile = async (): Promise<string | null> => {
    if (!file) return null;
    let id = uploadedFileId;
    if (!id) {
      id = (await uploadLpoFile(file)).id;
      setUploadedFileId(id);
    }
    try {
      await waitUntilScanned(id);
      return id;
    } catch (err) {
      // A refused file must be replaced; a file that is merely still being checked is kept for the next try.
      if (err instanceof FileScanError && err.reason !== 'timeout') setUploadedFileId(null);
      throw err;
    }
  };

  const save = async () => {
    setError(null);
    setSaving(true);
    try {
      const fileId = await ensureCleanFile();
      const common = {
        lpoNo: form.lpoNo.trim(), receivedOn: form.receivedOn, validUntil: form.validUntil || null,
        amount: form.amount.trim() ? form.amount.trim() : null, notes: form.notes.trim() || null,
        hireAgreementId: form.hireAgreementId || null, ...(fileId ? { fileId } : {}),
      };
      if (editing) {
        await update.mutateAsync({ id: editing.id, rowVersion, patch: common });
        toastSuccess('LPO updated');
      } else {
        const customerId = crm.data?.quotationCustomerIds.get(form.quotationId);
        if (!customerId) throw new Error('Select a quotation.');
        await create.mutateAsync({ body: { ...common, quotationId: form.quotationId, customerId }, submissionId: submission.id() });
        submission.renew();
        toastSuccess('LPO created');
      }
      onClose();
    } catch (err) {
      setError(err); // the form keeps every entered value
    } finally {
      setSaving(false);
    }
  };

  const reload = async () => {
    if (!editing) return;
    setReloading(true);
    try {
      setRowVersion((await fetchLpo(editing.id)).rowVersion); // entered values are not touched
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setReloading(false);
    }
  };

  const optionalPill = <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Optional</span>;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && requestClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit LPO ${editing?.lpoNo}` : 'New LPO'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Update the purchase order details. Fields marked * are required.'
              : 'Record a purchase order received from a customer. Fields marked * are required.'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {error != null && <ApiErrorNotice error={error} onReload={() => void reload()} reloading={reloading} />}

          <FormSection step={1} title="Linked records" description="The quotation this LPO answers and, if known, its hire agreement." columns={1}>
            <FormField
              label="Quotation" htmlFor="lpo-quotation" required error={fieldErrors.quotationId}
              hint={isEdit ? 'The quotation cannot be changed once the LPO exists.' : undefined}
            >
              <select
                id="lpo-quotation" className={`${SELECT_CLASS} ${invalid(fieldErrors.quotationId)}`} value={form.quotationId} disabled={isEdit}
                onChange={(e) => { set('quotationId', e.target.value); set('hireAgreementId', ''); }}
              >
                <option value="">Select a quotation</option>
                {quotations.map((q) => <option key={q.id} value={q.id}>{q.number} · {q.customerName}</option>)}
              </select>
            </FormField>
            <FormField label="Hire agreement (optional)" htmlFor="lpo-agreement" hint={form.quotationId ? undefined : 'Choose a quotation first to list its agreements.'}>
              <select id="lpo-agreement" className={SELECT_CLASS} value={form.hireAgreementId} onChange={(e) => set('hireAgreementId', e.target.value)}>
                <option value="">None</option>
                {agreements.map((a) => <option key={a.id} value={a.id}>{a.agreementNo}</option>)}
              </select>
            </FormField>
          </FormSection>

          <FormSection step={2} title="LPO details" description="The number, value and dates printed on the customer's purchase order." columns={2}>
            <FormField label="LPO number" htmlFor="lpo-no" required error={fieldErrors.lpoNo}>
              <Input id="lpo-no" value={form.lpoNo} placeholder="e.g. PO-4512" className={invalid(fieldErrors.lpoNo)} onChange={(e) => set('lpoNo', e.target.value)} />
            </FormField>
            <FormField label="Amount" htmlFor="lpo-amount" error={fieldErrors.amount}>
              <Input id="lpo-amount" type="number" min={0} value={form.amount} placeholder="0.00" className={invalid(fieldErrors.amount)} onChange={(e) => set('amount', e.target.value)} />
            </FormField>
            <FormField label="Received on" htmlFor="lpo-received" required>
              <Input id="lpo-received" type="date" value={form.receivedOn} onChange={(e) => set('receivedOn', e.target.value)} />
            </FormField>
            <FormField label="Valid until" htmlFor="lpo-valid">
              <Input id="lpo-valid" type="date" value={form.validUntil} onChange={(e) => set('validUntil', e.target.value)} />
            </FormField>
          </FormSection>

          <FormSection step={3} title="Attachment and notes" description="A scan of the signed LPO and anything worth remembering." columns={1} aside={optionalPill}>
            <FormField label="LPO file (optional, PDF, PNG or JPEG)" htmlFor="lpo-file">
              <div className="rounded-lg border border-dashed border-input bg-muted/30 px-3 py-2.5">
                <input
                  id="lpo-file" type="file" accept="application/pdf,image/png,image/jpeg"
                  className="block w-full min-w-0 text-sm file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primary hover:file:bg-primary/15"
                  onChange={(e) => { setFile(e.target.files?.[0] ?? null); setUploadedFileId(null); }}
                />
              </div>
              {isEdit && editing?.fileId && !file && (
                <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                  <Paperclip className="h-3 w-3" /> Attached: <span className="font-medium text-foreground">{attachmentName(editing)}</span>. Choose another file to replace it.
                </p>
              )}
            </FormField>
            <FormField label="Notes" htmlFor="lpo-notes">
              <Textarea id="lpo-notes" value={form.notes} placeholder="e.g. Partial LPO, balance to follow" onChange={(e) => set('notes', e.target.value)} />
            </FormField>
          </FormSection>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={requestClose}>Cancel</Button>
          <Button type="button" disabled={!valid || saving} onClick={() => void save()}>{saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create LPO'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
