import { useState } from 'react';
import { Pencil, Star } from 'lucide-react';
import { SlideOver } from '@/components/common/SlideOver';
import { InfoGrid, InfoRow, SectionTitle } from '@/components/common/InfoGrid';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { formatCurrency, formatDateTime } from '@/utils/format';
import { type PhaseHistoryEntry, type Quotation, type QuotationPhase } from '@/types/quotation';
import type { CustomerRecord } from '@/types/customerani';
import { ApiErrorNotice } from '@/components/common/ApiStatus';
import { CompanyProfileWarning } from '@/components/common/CompanyProfileWarning';
import { useInvoicesForQuotation } from '@/services/quotationInvoicing';
import { panelState, statusOptions, validateReason } from './statusPanelCore';
import { QUOTATION_SOURCES } from '@/types/api';
import { useFleetMachines } from '@/hooks/useApiResources';
import {
  crmDetailsOf, crmDetailsPatch, crmDetailsValid, EMPTY_CRM_DETAILS, pocErrors, pocFromCustomer, POC_LABELS, probabilityValid,
  type CrmDetailsValue,
} from './crmDetails';

// ── POC details and sales details ───────────────────────────────────────────

/** 0-3 stars; read only unless onChange is given. Clicking the current star clears it. */
export function PriorityStars({ value, onChange }: { value: number; onChange?: (n: number) => void }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`Priority ${value} of 3`}>
      {[1, 2, 3].map((n) => {
        const on = n <= value;
        const star = <Star className={cn('h-4 w-4', on ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40')} />;
        return onChange ? (
          <button key={n} type="button" aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => onChange(value === n ? 0 : n)}>
            {star}
          </button>
        ) : <span key={n}>{star}</span>;
      })}
    </span>
  );
}

/** POC contact name, phone and email (all required). */
export function PocDetailsFields({ value, onChange, showErrors }: {
  value: CrmDetailsValue; onChange: (v: CrmDetailsValue) => void;
  /** Show "required" messages (after the user tried to save, or for a filled-in customer). */
  showErrors: boolean;
}) {
  const set = <K extends keyof CrmDetailsValue>(k: K, v: CrmDetailsValue[K]) => onChange({ ...value, [k]: v });
  const errors = pocErrors(value);
  const field = (k: 'contactName' | 'contactPhone' | 'email', required: boolean, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={POC_LABELS[k]} required={required}>
      <Input aria-label={POC_LABELS[k]} value={value[k]} onChange={(e) => set(k, e.target.value)} {...props} />
      {(showErrors || (k === 'email' && value.email.trim() !== '')) && errors[k] && <p className="mt-1 text-xs text-rose-600">{errors[k]}</p>}
    </Field>
  );
  return (
    <div className="grid grid-cols-2 gap-3">
      {field('contactName', true, { maxLength: 200 })}
      {field('contactPhone', true, { maxLength: 50, type: 'tel' })}
      <div className="col-span-2">{field('email', true, { type: 'email', maxLength: 254, placeholder: 'name@company.com' })}</div>
    </div>
  );
}

/** Probability, priority, expected closing, source, referral and tags. */
export function SalesDetailsFields({ value, onChange }: { value: CrmDetailsValue; onChange: (v: CrmDetailsValue) => void }) {
  const set = <K extends keyof CrmDetailsValue>(k: K, v: CrmDetailsValue[K]) => onChange({ ...value, [k]: v });
  const probabilityBad = !probabilityValid(value);
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label="Probability (%)">
        <Input type="number" min={0} max={100} aria-label="Probability" value={value.probability}
          onChange={(e) => set('probability', e.target.value)} />
        {probabilityBad && <p className="mt-1 text-xs text-rose-600">Enter 0 to 100</p>}
      </Field>
      <Field label="Priority"><div className="pt-2"><PriorityStars value={value.priority} onChange={(n) => set('priority', n)} /></div></Field>
      <Field label="Expected closing">
        <Input type="date" aria-label="Expected closing" value={value.expectedClosing} onChange={(e) => set('expectedClosing', e.target.value)} />
      </Field>
      <Field label="Source">
        <select aria-label="Source" className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={value.source} onChange={(e) => set('source', e.target.value)}>
          <option value="">—</option>
          {QUOTATION_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </Field>
      <Field label="Referred by">
        <Input aria-label="Referred by" value={value.referredBy} onChange={(e) => set('referredBy', e.target.value)} />
      </Field>
      <Field label="Tags">
        <Input aria-label="Tags" placeholder="Boom lift, Urgent" value={value.tags} onChange={(e) => set('tags', e.target.value)} />
      </Field>
    </div>
  );
}

export interface DetailsEditorProps {
  onSave: (patch: ReturnType<typeof crmDetailsPatch>) => Promise<SaveResult>;
}

function DetailsEditor({ q, onSave, onDone }: { q: Quotation; onDone: () => void } & DetailsEditorProps) {
  const [value, setValue] = useState<CrmDetailsValue>(() => crmDetailsOf(q));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const r = await onSave(crmDetailsPatch(value));
      if (r.ok) onDone();
      else setError(r.error);
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="space-y-3 rounded-md border border-border p-3" data-testid="details-editor">
      {error != null && <ApiErrorNotice error={error} />}
      <SectionTitle>POC details</SectionTitle>
      <PocDetailsFields value={value} onChange={setValue} showErrors />
      <SectionTitle>Sales details</SectionTitle>
      <SalesDetailsFields value={value} onChange={setValue} />
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onDone}>Cancel</Button>
        <Button disabled={saving || !crmDetailsValid(value)} onClick={() => void save()}>{saving ? 'Saving...' : 'Save details'}</Button>
      </div>
    </div>
  );
}

const PHASE_STYLE: Record<QuotationPhase, string> = {
  Awaiting: 'bg-amber-50 text-amber-700 border-amber-200',
  Tender: 'bg-sky-50 text-sky-700 border-sky-200',
  Lost: 'bg-rose-50 text-rose-700 border-rose-200',
  Won: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export function PhaseBadge({ phase }: { phase: QuotationPhase }) {
  return (
    <span className={cn('inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium', PHASE_STYLE[phase])}>
      {phase}
    </span>
  );
}

/** Asks for a reason. Used for Mark Lost (with presets) and Reopen (free text). */
export function ReasonDialog({
  open, title, description, submitLabel, presets, onClose, onSubmit,
}: {
  open: boolean; title: string; description?: string; submitLabel: string;
  presets?: readonly string[]; onClose: () => void; onSubmit: (reason: string) => void;
}) {
  const [choice, setChoice] = useState<string>('');
  const [text, setText] = useState('');
  const needsText = !presets || choice === 'Other';
  const reason = presets && choice !== 'Other' ? choice : text.trim();
  const check = validateReason(reason);
  const close = () => { setChoice(''); setText(''); onClose(); };

  return (
    <SlideOver
      open={open} onClose={close} title={title} description={description} width="md"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button
            disabled={!check.ok}
            onClick={() => {
              if (!check.ok) return;
              onSubmit(check.reason); setChoice(''); setText('');
            }}
          >
            {submitLabel}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {presets && (
          <div className="space-y-2">
            {presets.map((r) => (
              <label key={r} className="flex cursor-pointer items-center gap-2 text-sm">
                <input type="radio" name="reason" checked={choice === r} onChange={() => setChoice(r)} />
                {r}
              </label>
            ))}
          </div>
        )}
        {needsText && (
          <Textarea
            placeholder={presets ? 'Describe the reason' : 'Why is this quotation being reopened?'}
            value={text} onChange={(e) => setText(e.target.value)}
          />
        )}
        {!check.ok && reason.length > 0 && <p role="alert" className="text-xs text-destructive">{check.message}</p>}
      </div>
    </SlideOver>
  );
}

export type SaveResult = { ok: true } | { ok: false; error: unknown };

export interface StatusEditorProps {
  /** Saves a phase change through the API. A failure keeps the editor open with the entered reason. */
  onSave: (to: QuotationPhase, reason?: string) => Promise<SaveResult>;
  /** Re-reads the quotations after a 409 conflict. The entered values stay in the editor. */
  onReload?: () => void;
  reloading?: boolean;
}

/** Status select, reason field (Lost and Reopen) and Save. Remounted by the parent when the phase changes. */
function StatusEditor({ q, onSave, onReload, reloading }: { q: Quotation } & StatusEditorProps) {
  const [selected, setSelected] = useState<QuotationPhase>(q.phase);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const options = statusOptions(q.phase);
  const state = panelState(q.phase, selected, reason);
  const reasonCheck = validateReason(reason);
  const reasonMessage = state.needsReason && !reasonCheck.ok ? reasonCheck.message : null;
  const label = selected === 'Lost' ? 'Lost reason' : 'Reopen reason';

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await onSave(selected, state.needsReason && reasonCheck.ok ? reasonCheck.reason : undefined);
      if (!res.ok) setError(res.error ?? new Error('Could not change the status'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 rounded-md border border-border p-3" data-testid="status-editor">
      <div className="space-y-1">
        <label htmlFor="crm-status-select" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Status</label>
        <select
          id="crm-status-select" aria-label="Status"
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={selected}
          onChange={(e) => { setSelected(e.target.value as QuotationPhase); setError(null); }}
        >
          {options.map((o) => (
            <option key={o.phase} value={o.phase} disabled={!o.allowed && !o.current} title={o.reason}>
              {o.reason ? `${o.phase} - ${o.reason}` : o.phase}
            </option>
          ))}
        </select>
      </div>
      {state.needsReason && (
        <div className="space-y-1">
          <label htmlFor="crm-status-reason" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</label>
          <Textarea
            id="crm-status-reason" aria-label="Reason" value={reason}
            onChange={(e) => { setReason(e.target.value); setError(null); }}
          />
          {reasonMessage && <p role="alert" className="text-xs text-destructive">{reasonMessage}</p>}
        </div>
      )}
      {error != null && <ApiErrorNotice error={error} onReload={onReload} reloading={reloading} />}
      <div className="flex justify-end">
        <Button disabled={!state.canSave || saving} onClick={() => void save()}>
          {saving ? 'Saving...' : 'Save'}
        </Button>
      </div>
    </div>
  );
}

export function QuotationDetail({
  q, onClose, statusEditor, detailsEditor, history, historyLoading,
}: {
  q: Quotation | null; onClose: () => void; statusEditor?: StatusEditorProps; detailsEditor?: DetailsEditorProps;
  /** Phase history read from the API; falls back to the history carried by the quotation. */
  history?: PhaseHistoryEntry[]; historyLoading?: boolean;
}) {
  const invoices = useInvoicesForQuotation(q?.id ?? '');
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = !!q && editingId === q.id;
  return (
    <SlideOver open={!!q} onClose={onClose} title={q ? `${q.number} · ${q.customerName}` : ''} description={q?.contactName ? `POC: ${q.contactName}` : undefined} width="md">
      {q && (
        <div className="space-y-6">
          {statusEditor && <StatusEditor key={`${q.id}:${q.phase}`} q={q} {...statusEditor} />}
          <InfoGrid>
            <InfoRow label="Hire Agreement No." value={q.hireAgreementNo || '-'} />
            <InfoRow label="Customer" value={q.customerName || '-'} />
            <InfoRow label="Stage" value={<PhaseBadge phase={q.phase} />} />
            <InfoRow label="Expected revenue" value={formatCurrency(q.amount, q.currency)} />
            <InfoRow label="Salesperson" value={q.salesRep ?? '—'} />
            <InfoRow label="Quotation expiry date" value={q.validUntil ?? '—'} />
            {q.phase === 'Lost' && <InfoRow label="Lost reason" value={q.lostReason ?? '—'} />}
            {q.phase === 'Lost' && <InfoRow label="Lost by" value={q.lostBy ?? '—'} />}
            {q.notes && <InfoRow label="Notes" value={q.notes} />}
          </InfoGrid>
          <div>
            <div className="flex items-center justify-between">
              <SectionTitle>POC details</SectionTitle>
              {detailsEditor && !editing && (
                <Button variant="ghost" size="sm" onClick={() => setEditingId(q.id)}>
                  <Pencil className="mr-1 h-3.5 w-3.5" /> Edit details
                </Button>
              )}
            </div>
            {editing && detailsEditor ? (
              <div className="mt-2"><DetailsEditor key={`${q.id}:${q.rowVersion}`} q={q} {...detailsEditor} onDone={() => setEditingId(null)} /></div>
            ) : (
              <>
              <InfoGrid>
                <InfoRow label={POC_LABELS.contactName} value={q.contactName ?? '—'} />
                <InfoRow label={POC_LABELS.contactPhone} value={q.contactPhone ?? '—'} />
                <InfoRow label={POC_LABELS.email} value={q.email ?? '—'} />
              </InfoGrid>
              <SectionTitle>Sales details</SectionTitle>
              <InfoGrid>
                <InfoRow label="Probability" value={q.probability === undefined ? '—' : `${q.probability}%`} />
                <InfoRow label="Priority" value={<PriorityStars value={q.priority ?? 0} />} />
                <InfoRow label="Expected closing" value={q.expectedClosing ?? '—'} />
                <InfoRow label="Source" value={q.source ?? '—'} />
                {q.referredBy && <InfoRow label="Referred by" value={q.referredBy} />}
                <InfoRow
                  label="Tags"
                  value={(q.tags ?? []).length === 0 ? '—' : (
                    <span className="flex flex-wrap gap-1">
                      {(q.tags ?? []).map((t) => <span key={t} className="rounded-full bg-muted px-2 py-0.5 text-xs">{t}</span>)}
                    </span>
                  )}
                />
              </InfoGrid>
              </>
            )}
          </div>
          <div>
            <SectionTitle>Invoices</SectionTitle>
            {invoices.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">No invoices yet</p>
            ) : (
              <ul className="mt-2 space-y-2 text-sm">
                {invoices.map((inv) => (
                  <li key={inv.id} className="rounded-md border border-border p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{inv.invoiceNo}</span>
                      <span className="text-xs text-muted-foreground">{inv.status}</span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {inv.invoiceType ?? '—'} · {inv.periodStart && inv.periodEnd ? `${inv.periodStart} to ${inv.periodEnd}` : '—'}
                    </div>
                    <div className="mt-1 text-xs">{formatCurrency(inv.totalAmount, inv.currency)}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <SectionTitle>Phase history</SectionTitle>
            {historyLoading && <p className="mt-2 text-sm text-muted-foreground">Loading history...</p>}
            <ul className="mt-2 space-y-2 text-sm">
              {[...(history ?? q.history)].reverse().map((h) => (
                <li key={h.id} className="rounded-md border border-border p-2">
                  <div className="font-medium">
                    {h.fromPhase ? `${h.fromPhase} → ${h.toPhase}` : `Created as ${h.toPhase}`}
                  </div>
                  <div className="text-xs text-muted-foreground">{h.user} · {formatDateTime(h.timestamp)}</div>
                  {h.reason && <div className="mt-1 text-xs">Reason: {h.reason}</div>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </SlideOver>
  );
}

export interface NewQuotationDraft {
  /** API customer id */
  customerId: string;
  amount: number;
  /** Quotation expiry date. */
  validUntil?: string;
  notes?: string;
  /** Fleet (API machine id) and hire dates; they fill the quotation's hire agreement. */
  machineId: string;
  hireStartDate: string;
  hireEndDate: string;
  /** POC details (filled from the customer) and sales details. */
  details: CrmDetailsValue;
}
/** Machines that cannot be hired out at all; the same list the planner booking form hides. */
const UNHIRABLE = new Set(['Offline', 'Under Repair', 'Breakdown']);

export function NewQuotationDialog({
  open, customers, salesperson, onClose, onCreate,
}: {
  open: boolean; customers: CustomerRecord[]; salesperson: string; onClose: () => void;
  /** Creates the quotation through the API. On failure the dialog stays open with every entered value. */
  onCreate: (d: NewQuotationDraft) => Promise<SaveResult>;
}) {
  const [customerId, setCustomerId] = useState('');
  const [amount, setAmount] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [notes, setNotes] = useState('');
  const [details, setDetails] = useState<CrmDetailsValue>(EMPTY_CRM_DETAILS);
  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);

  const [machineId, setMachineId] = useState('');
  const [hireStartDate, setHireStartDate] = useState('');
  const [hireEndDate, setHireEndDate] = useState('');
  const machines = useFleetMachines();
  const fleetOptions = (machines.data ?? []).filter((m) => m.id === machineId || !UNHIRABLE.has(String(m.status)));
  const datesOk = !!hireStartDate && !!hireEndDate && hireEndDate >= hireStartDate;
  const valid = !!customerId && Number(amount) > 0 && !!machineId && datesOk && crmDetailsValid(details);

  const reset = () => {
    setCustomerId(''); setAmount(''); setValidUntil(''); setNotes(''); setMachineId(''); setHireStartDate(''); setHireEndDate('');
    setDetails(EMPTY_CRM_DETAILS); setError(null); setTouched(false);
  };
  const close = () => { reset(); onClose(); };

  // The POC details come from the customer (contact person, phone and email). Choosing another customer replaces them;
  // they can still be changed when the contact for this quotation is someone else.
  const onCustomerChange = (id: string) => {
    setCustomerId(id);
    setDetails((d) => ({ ...d, ...pocFromCustomer(customers.find((x) => x.id === id)) }));
  };

  const submit = async () => {
    setTouched(true);
    if (!valid) return;
    setSaving(true);
    setError(null);
    try {
      const res = await onCreate({
        customerId,
        amount: Number(amount),
        validUntil: validUntil || undefined,
        notes: notes || undefined,
        machineId, hireStartDate, hireEndDate,
        details,
      });
      if (res.ok) reset();
      else setError(res.error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SlideOver
      open={open} onClose={close} title="New quotation" width="md"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button disabled={saving} onClick={() => void submit()}>{saving ? 'Creating...' : 'Create'}</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <CompanyProfileWarning />
        {error != null && <ApiErrorNotice error={error} />}
        <Field label="Customer">
          <select
            aria-label="Customer"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={customerId} onChange={(e) => onCustomerChange(e.target.value)}
          >
            <option value="">Select a customer</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.customerName} ({c.customerId})</option>)}
          </select>
          <p className="mt-1 text-xs text-muted-foreground">The hire agreement number is allocated when the agreement is created.</p>
          {touched && !customerId && <p className="mt-1 text-xs text-rose-600">Customer is required</p>}
        </Field>
        <SectionTitle>POC details</SectionTitle>
        {customerId && (
          <p className="-mt-2 text-xs text-muted-foreground">Filled in from the customer. Change them if the contact for this quotation is someone else.</p>
        )}
        <PocDetailsFields value={details} onChange={setDetails} showErrors={touched || !!customerId} />
        <Field label="Salesperson"><Input value={salesperson} readOnly /></Field>
        <Field label="Expected Revenue (AED)" required>
          <Input type="number" min={0} aria-label="Expected Revenue (AED)" value={amount} onChange={(e) => setAmount(e.target.value)} />
          {touched && !(Number(amount) > 0) && <p className="mt-1 text-xs text-rose-600">Enter an amount above 0</p>}
        </Field>
        <Field label="Quotation expiry date">
          <Input type="date" aria-label="Quotation expiry date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
        </Field>
        <Field label="Fleet" required>
          <select
            aria-label="Fleet"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={machineId} onChange={(e) => setMachineId(e.target.value)}
          >
            <option value="">{machines.isLoading ? 'Loading fleet...' : 'Select a fleet'}</option>
            {fleetOptions.map((m) => <option key={m.id} value={m.id}>{m.fleetNo || m.assetNumber} · {m.make} {m.model}</option>)}
          </select>
          {touched && !machineId && <p className="mt-1 text-xs text-rose-600">Fleet is required</p>}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start date"><Input type="date" aria-label="Start date" value={hireStartDate} onChange={(e) => setHireStartDate(e.target.value)} /></Field>
          <Field label="End date">
            <Input type="date" aria-label="End date" min={hireStartDate || undefined} value={hireEndDate} onChange={(e) => setHireEndDate(e.target.value)} />
          </Field>
        </div>
        {hireStartDate && hireEndDate && !datesOk && <p role="alert" className="text-xs text-destructive">End date must be on or after the start date.</p>}
        {touched && (!hireStartDate || !hireEndDate) && <p className="text-xs text-rose-600">Start date and end date are required</p>}
        <Field label="Notes"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <SectionTitle>Sales details</SectionTitle>
        <SalesDetailsFields value={details} onChange={setDetails} />
      </div>
    </SlideOver>
  );
}
function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}{required && <span className="text-rose-500"> *</span>}
      </label>
      {children}
    </div>
  );
}

