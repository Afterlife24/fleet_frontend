import { useState, useEffect, useRef } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { DataTable, type Column, type QuickFilter } from '@/components/tables/DataTable';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { LoadingState } from '@/components/common/EmptyState';
import { ApiErrorNotice, ApiSessionGate, errorText } from '@/components/common/ApiStatus';
import {
  fetchAgreement, useCrmData, useCustomerRecords, useFleetMachines, useUpdateAgreement,
} from '@/hooks/useApiResources';
import { agreementFromDto } from '@/services/api/mappers';
import { HireAgreementInUseError, findAllocationsForAgreement } from '@/services/hireLink';
import { useAuthStore, JA_ORG_ID } from '@/store/authStore';
import { useOrgStore } from '@/store/orgStore';
import type { HireAgreement } from '@/types/hireagreement';
import type { HireAgreementUpdateDto } from '@/types/api';
import { cn } from '@/lib/utils';
import { PAYMENT_METHODS } from '@/constants/paymentMethods';
import { Download, ArrowLeft, FileText, Trash2 } from 'lucide-react';
import { ValueSelect } from '@/components/common/ValueSelect';
import { toastSuccess, toastError } from '@/lib/toast-helper';
import { confirmAction } from '@/lib/confirm';
import { CompanyProfileWarning } from '@/components/common/CompanyProfileWarning';
import { useCompanyProfile } from '@/hooks/useApiResources';
import { Link, useInRouterContext, useSearchParams } from 'react-router-dom';
import { AGREEMENT_FIELD_LABELS, agreementFieldEmpty } from './agreementGaps';


function formatMoney(n: number) {
  return n.toLocaleString('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const TERMS = (lessor: string, customer: string) => [
  `The customer shall use the hired equipment only for its intended purpose and in accordance with applicable safety requirements.`,
  `The customer is responsible for the safe operation and security of the equipment during the hire period.`,
  `Damage resulting from misuse, negligence or unauthorized operation may be charged to the customer, subject to applicable law and the agreed contract.`,
  `The equipment must be returned in good working condition, excluding normal wear and tear.`,
  `Any extension of the hire period must be approved by ${lessor} in advance.`,
  `Additional rental charges may apply for equipment retained beyond the agreed hire period.`,
  `${customer || 'The customer'} shall settle invoices within the agreed payment period.`,
  `${lessor} may take lawful steps to recover its equipment in the event of non-payment or material breach.`,
  `Both parties agree to comply with applicable laws and regulations of the United Arab Emirates.`,
];

/** Status chips above the agreement list. */
const AGREEMENT_FILTERS: QuickFilter<HireAgreement>[] = [
  { label: 'Draft', test: (r) => r.status === 'Draft' },
  { label: 'Active', test: (r) => r.status === 'Active' },
  { label: 'Cancelled', test: (r) => r.status === 'Cancelled' },
];

/** Hire Agreement screen. Reads and writes `/api/v1/hire-agreements`; totals and snapshots come from the server. */
export function HireAgreementPage() {
  return (
    <ApiSessionGate>
      <HireAgreementScreen />
    </ApiSessionGate>
  );
}

/**
 * Opens the agreement of `?quotation=<id>` once the agreements are loaded, highlighting `?missing=a,b`, and then
 * removes the parameters so Back and reload don't reopen it. Only rendered inside a router.
 */
function OpenFromLink({ agreements, onOpen }: { agreements: HireAgreement[] | undefined; onOpen: (a: HireAgreement, missing: string[]) => void }) {
  const [params, setParams] = useSearchParams();
  const quotationId = params.get('quotation');
  useEffect(() => {
    if (!quotationId || !agreements) return;
    const a = agreements.find((x) => x.quotationId === quotationId && x.status !== 'Cancelled');
    const next = new URLSearchParams(params);
    next.delete('quotation'); next.delete('missing');
    setParams(next, { replace: true });
    if (a) onOpen(a, (params.get('missing') ?? '').split(',').filter(Boolean));
    else toastError('No hire agreement found for this quotation.');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quotationId, agreements]);
  return null;
}

function HireAgreementScreen() {
  const inRouter = useInRouterContext();
  const crm = useCrmData();
  const customerQuery = useCustomerRecords();
  const updateMutation = useUpdateAgreement();
  const agreements = crm.data?.agreements;
  const customers = customerQuery.data ?? [];
  const fleetQuery = useFleetMachines();
  const isLoading = crm.isLoading;

  const user = useAuthStore((s) => s.user);
  const orgId = user?.orgId ?? JA_ORG_ID;
  const getOrg = useOrgStore((s) => s.getOrg);
  const crmActive = useOrgStore((s) => s.isAppActive(orgId, 'crm'));
  // Lessor details come from the server company profile (Settings); the browser store is only a fallback.
  const companyProfile = useCompanyProfile().data;
  const browserOrg = user ? getOrg(user.orgId) : undefined;
  const org = companyProfile ? {
    ...browserOrg,
    name: companyProfile.name,
    tradeLicense: companyProfile.tradeLicense ?? '',
    companyTrn: companyProfile.taxRegistrationNo ?? '',
    companyAddress: [companyProfile.address, companyProfile.city, companyProfile.countryCode].filter(Boolean).join(', '),
    companyPhone: companyProfile.phone ?? '',
    companyEmail: companyProfile.email ?? '',
  } : browserOrg;

  const [view, setView] = useState<'list' | 'form'>('list');
  const [editRecord, setEditRecord] = useState<Partial<HireAgreement> | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [reloading, setReloading] = useState(false);

  // Form field state. Every agreement belongs to its quotation (created with it, same number), so the form only
  // fills in an existing agreement: there is no "New Agreement", and the quotation and customer are fixed.
  const [form, setForm] = useState<Partial<HireAgreement>>({});
  // Fields the invoice screen said are missing (opened from its "Fill in the hire agreement" link).
  const [highlight, setHighlight] = useState<string[]>([]);
  const [savedAfterFix, setSavedAfterFix] = useState(false);
  const needs = (key: string) => highlight.includes(key) && agreementFieldEmpty((form as Record<string, unknown>)[key]);
  const hl = (key: string) => (needs(key) ? 'rounded bg-amber-100 px-1 ring-2 ring-amber-400 print:bg-transparent print:ring-0' : '');
  const stillMissing = highlight.filter((k) => agreementFieldEmpty((form as Record<string, unknown>)[k]));
  const quotation = (crm.data?.quotations ?? []).find((q) => q.id === form.quotationId);
  const customerMap = new Map(customers.map((c) => [c.id, { code: c.customerId, name: c.customerName }]));
  const openEdit = (rec: HireAgreement, missing: string[] = []) => {
    setHighlight(missing);
    setSavedAfterFix(false);
    setForm({ ...rec });
    setEditRecord(rec);
    setSaveError(null);
    setView('form');
  };

  const setField = <K extends keyof HireAgreement>(key: K, val: HireAgreement[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  // Fleet dropdown: the machines; picking one fills the equipment fields from the machine (same as CRM New quotation).
  const fleetOptions = (fleetQuery.data ?? [])
    .map((m) => ({ value: m.id, label: `${m.fleetNo || m.assetNumber} · ${m.make} ${m.model}` }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const handleFleetSelect = (machineId: string) => {
    const m = (fleetQuery.data ?? []).find((x) => x.id === machineId);
    setForm((prev) => (m
      ? { ...prev, machineId: m.id, equipmentName: m.make, equipmentModel: m.model, serialNumber: m.serialNumber }
      : { ...prev, machineId: undefined }));
  };
  const equipmentFields = (): HireAgreementUpdateDto => ({
    agreementDate: form.date || undefined,
    equipmentName: form.equipmentName ?? '',
    equipmentModel: form.equipmentModel ?? '',
    serialNumber: form.serialNumber ?? '',
    machineId: form.machineId || null,
    quantity: Number(form.quantity ?? 1),
    capacity: form.capacity ?? '',
    workingHeight: form.workingHeight ?? '',
    deliveryLocation: form.deliveryLocation ?? '',
    hireStartDate: form.hireStartDate ?? '',
    hireEndDate: form.hireEndDate ?? '',
    hireDuration: form.hireDuration ?? '',
    monthlyRental: String(form.monthlyRental ?? 0),
    transportationCharges: String(form.transportationCharges ?? 0),
    paymentTerms: form.paymentTerms ?? '',
    securityDeposit: String(form.securityDeposit ?? 0),
    paymentMethod: form.paymentMethod ?? '',
  });

  const showSaved = (dto: Parameters<typeof agreementFromDto>[0]) => {
    // The totals and snapshots shown are the server's, not a client calculation.
    const saved = agreementFromDto(dto, { orgId, customers: customerMap });
    setForm({ ...saved });
    setEditRecord(saved);
  };

  const handleSave = async () => {
    if (!editRecord?.id) return;
    setSaveError(null);
    try {
      const dto = await updateMutation.mutateAsync({
        id: editRecord.id, rowVersion: editRecord.rowVersion ?? 0,
        patch: { ...equipmentFields(), status: form.status ?? 'Active' },
      });
      showSaved(dto);
      toastSuccess('Agreement saved');
      if (highlight.length > 0) setSavedAfterFix(true);
    } catch (err) {
      // The form keeps every entered value.
      setSaveError(err);
    }
  };

  const reloadEditRecord = async () => {
    if (!editRecord?.id) return;
    setReloading(true);
    try {
      const latest = await fetchAgreement(editRecord.id);
      // Only the row version is refreshed; what the user typed stays in the form.
      setEditRecord((cur) => (cur ? { ...cur, rowVersion: latest.rowVersion } : cur));
      setSaveError(null);
    } catch (err) {
      setSaveError(err);
    } finally {
      setReloading(false);
    }
  };

  const handleDownload = () => {
    setIsPrinting(true);
    setTimeout(() => {
      window.print();
      setIsPrinting(false);
    }, 100);
  };

  /** Agreements are cancelled, never deleted. Planner bookings that still reference one block the cancel. */
  const handleCancel = async (rec: HireAgreement) => {
    const refs = findAllocationsForAgreement(rec.id);
    if (refs.length > 0) {
      toastError(new HireAgreementInUseError(refs).message);
      return;
    }
    if (!(await confirmAction({
      title: `Cancel agreement ${rec.agreementNo}?`, tone: 'danger', confirmLabel: 'Cancel agreement', cancelLabel: 'Keep it',
      description: 'Agreements are cancelled, never deleted. A cancelled agreement cannot be used for bookings or invoices.',
    }))) return;
    updateMutation.mutate(
      { id: rec.id, rowVersion: rec.rowVersion ?? 0, patch: { status: 'Cancelled' } },
      {
        onSuccess: () => toastSuccess('Agreement cancelled'),
        onError: (err) => { toastError(errorText(err)); void crm.refetch(); },
      },
    );
  };

  const listColumns: Column<HireAgreement>[] = [
    { key: 'agreementNo', header: 'Agreement No.', sortable: true,
      render: (r) => <span className="font-mono text-xs font-semibold text-foreground">{r.agreementNo}</span> },
    { key: 'date', header: 'Date', sortable: true,
      render: (r) => <span className="text-sm">{r.date}</span> },
    { key: 'customerName', header: 'Customer', sortable: true,
      render: (r) => <span className="font-medium">{r.customerName}</span> },
    { key: 'equipmentModel', header: 'Equipment', sortable: true,
      render: (r) => <span className="text-sm text-muted-foreground">{r.equipmentName} — {r.equipmentModel}</span> },
    { key: 'totalAmount', header: 'Total (AED)', sortable: true, sortAccessor: (r) => r.totalAmount,
      render: (r) => <span className="font-semibold tabular-nums">AED {formatMoney(r.totalAmount)}</span> },
    { key: 'status', header: 'Status', sortable: true,
      render: (r) => <StatusBadge status={r.status} size="sm" /> },
    { key: 'id', header: '', width: '90px',
      render: (r) => (
        <div className="flex gap-1">
          <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={(e) => { e.stopPropagation(); openEdit(r); }}>Edit</Button>
          <Button size="sm" variant="outline" className="h-7 px-2 text-xs text-rose-600 hover:text-rose-700" title="Cancel agreement" disabled={r.status === 'Cancelled'} onClick={(e) => { e.stopPropagation(); void handleCancel(r); }}>
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      )},
  ];

  if (crm.isError) return <ApiErrorNotice error={crm.error} onRetry={() => void crm.refetch()} />;

  const opener = inRouter ? <OpenFromLink agreements={agreements as HireAgreement[] | undefined} onOpen={openEdit} /> : null;
  if (view === 'list') {
    return (
      <div className="space-y-5">
        {opener}
        <PageHeader
          title="Quotation / Hire Agreement"
          description="Every quotation has its hire agreement, created with it in CRM. Open one to fill it in, save and download it."
        />
        {isLoading ? <LoadingState /> : (
          <DataTable<HireAgreement>
            columns={listColumns}
            data={(agreements ?? []) as HireAgreement[]}
            searchable
            searchPlaceholder="Search agreements…"
            searchKeys={['agreementNo', 'customerName', 'equipmentModel', 'status']}
            initialSort={{ key: 'agreementNo', direction: 'desc' }}
            onRowClick={(r) => openEdit(r)}
            rowKey={(r) => r.id}
            quickFilters={AGREEMENT_FILTERS}
            pageSize={10}
            emptyMessage="No hire agreements yet. Create a quotation in CRM: its hire agreement is created with it."
          />
        )}
      </div>
    );
  }

  // ── FORM VIEW ──────────────────────────────────────────────────────────────
  const f = form as HireAgreement;

  return (
    <div className="space-y-4 print:space-y-0">
      {/* Toolbar — hidden when printing */}
      <div className="flex items-center gap-3 print:hidden">
        <Button variant="outline" size="sm" onClick={() => setView('list')}>
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to List
        </Button>
        <span className="text-sm text-muted-foreground">
          Editing {f.agreementNo}
        </span>
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="outline" onClick={handleDownload}>
            <Download className="mr-1.5 h-4 w-4" /> Download / Print
          </Button>
          <Button size="sm" onClick={handleSave} disabled={updateMutation.isPending}>
            {updateMutation.isPending ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </div>

      {opener}
      {highlight.length > 0 && (
        <div
          role="status" data-testid="agreement-fill-guide"
          className={cn('mx-auto max-w-4xl rounded-xl border p-3 text-sm print:hidden',
            stillMissing.length === 0 && savedAfterFix
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200')}
        >
          {stillMissing.length > 0 ? (
            <>
              <p className="font-semibold">Fill in the highlighted fields, then press Save</p>
              <p className="mt-0.5 text-xs">Needed for the invoice: {stillMissing.map((k) => AGREEMENT_FIELD_LABELS[k] ?? k).join(', ')}.</p>
            </>
          ) : savedAfterFix ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">The agreement is complete. You can create the invoice now.</p>
              {inRouter && (
                <Link to="/docs/invoice" className="inline-flex h-8 items-center rounded-lg bg-emerald-600 px-3 text-xs font-medium text-white hover:bg-emerald-700">
                  Go to Invoices
                </Link>
              )}
            </div>
          ) : (
            <p className="font-semibold">All the needed fields are filled in. Press Save, then create the invoice.</p>
          )}
        </div>
      )}
      {saveError != null && (
        <div className="mx-auto max-w-4xl space-y-2 print:hidden">
          <ApiErrorNotice error={saveError} onReload={() => void reloadEditRecord()} reloading={reloading} />
        </div>
      )}

      <CompanyProfileWarning className="mx-auto max-w-4xl print:hidden" />
      {/* ── THE PRINTABLE / FORM DOCUMENT ────────────────────────────────── */}
      <div
        ref={printRef}
        id="hire-agreement-print"
        className="mx-auto max-w-4xl bg-white text-gray-900 shadow-lg print:shadow-none print:max-w-none"
        style={{ fontFamily: 'Arial, sans-serif', fontSize: '13px' }}
      >
        {/* ── HEADER ── */}
        <div className="flex items-start justify-between border-b-4 border-blue-800 p-6">
          <div>
            <div className="mb-1 inline-flex items-center gap-2 rounded border border-blue-200 bg-blue-50 px-3 py-1.5">
              <FileText className="h-5 w-5 text-blue-700" />
              <span className="text-sm font-bold text-blue-700">{f.lessorName || org?.name || 'Your Company'}</span>
            </div>
            <p className="mt-1 text-xs text-gray-500">{f.lessorAddress || org?.companyAddress || ''}</p>
            <p className="text-xs text-gray-500">
              Tel: {f.lessorPhone || org?.companyPhone || ''}{f.lessorEmail || org?.companyEmail ? ` | Email: ${f.lessorEmail || org?.companyEmail}` : ''}
            </p>
          </div>
          <div className="text-right">
            <h1 className="text-2xl font-extrabold uppercase leading-tight text-blue-800">
              Equipment Hire<br />Agreement
            </h1>
            <div className="mt-2 text-xs">
              <p><span className="font-semibold">Agreement No.:</span>{' '}
                <input
                  className="print:border-none border-b border-gray-300 bg-transparent text-xs w-32 focus:outline-none print:w-auto"
                  value={f.agreementNo ?? ''}
                  readOnly
                  placeholder="Allocated on save"
                />
              </p>
              <p className="mt-1"><span className="font-semibold">Date:</span>{' '}
                <input
                  type="date"
                  className="print:border-none border-b border-gray-300 bg-transparent text-xs focus:outline-none"
                  value={f.date ?? ''}
                  onChange={(e) => setField('date', e.target.value)}
                />
              </p>
              <p className="mt-1 print:hidden" data-testid="agreement-quotation"><span className="font-semibold">Quotation:</span>{' '}
                {quotation
                  ? `${quotation.number} · ${quotation.phase}${quotation.contactName ? ` · POC ${quotation.contactName}` : ''}`
                  : f.agreementNo || '-'}
              </p>
              {!crmActive && (
                <p className="mt-0.5 text-[10px] text-gray-500 print:hidden">CRM app is inactive</p>
              )}
            </div>
          </div>
        </div>

        <div className="p-6 space-y-6">

          {/* ── SECTION 1: COMPANY / LESSOR ── */}
          <section>
            <h2 className="mb-2 text-sm font-bold uppercase text-blue-800 border-b border-blue-200 pb-1">
              1. Company Details – Lessor
            </h2>
            <table className="w-full text-xs border border-gray-200">
              <thead>
                <tr className="bg-blue-50">
                  <th className="border border-gray-200 px-3 py-1.5 text-left font-semibold text-blue-800 w-48">Particulars</th>
                  <th className="border border-gray-200 px-3 py-1.5 text-left font-semibold text-blue-800">Company Information</th>
                </tr>
              </thead>
              <tbody>
                {([
                  ['Company Name', 'lessorName', f.lessorName || org?.name || ''],
                  ['Trade License No.', 'lessorTradeLicense', f.lessorTradeLicense || org?.tradeLicense || ''],
                  ['VAT Registration No. (TRN)', 'lessorTrn', f.lessorTrn || org?.companyTrn || ''],
                  ['Company Address', 'lessorAddress', f.lessorAddress || org?.companyAddress || ''],
                  ['Contact', 'lessorPhone', f.lessorPhone || org?.companyPhone || ''],
                  ['Email', 'lessorEmail', f.lessorEmail || org?.companyEmail || ''],
                ] as [string, keyof HireAgreement, string][]).map(([label, key, placeholder]) => (
                  <tr key={key} className="even:bg-gray-50">
                    <td className="border border-gray-200 px-3 py-1.5 font-medium">{label}</td>
                    <td className="border border-gray-200 px-3 py-1.5">
                      <input
                        className="w-full border-b border-gray-300 bg-transparent focus:outline-none print:border-none"
                        value={String(f[key] ?? '')}
                        readOnly
                        title="Snapshot taken by the server when the agreement is saved"
                        placeholder={placeholder || label}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* ── SECTION 2: CUSTOMER / HIRER ── */}
          <section>
            <h2 className="mb-2 text-sm font-bold uppercase text-blue-800 border-b border-blue-200 pb-1">
              2. Customer Details – Hirer
            </h2>
            <table className="w-full text-xs border border-gray-200">
              <thead>
                <tr className="bg-blue-50">
                  <th className="border border-gray-200 px-3 py-1.5 text-left font-semibold text-blue-800 w-48">Particulars</th>
                  <th className="border border-gray-200 px-3 py-1.5 text-left font-semibold text-blue-800">Customer Information</th>
                </tr>
              </thead>
              <tbody>
                {/* The customer is the quotation's (set in CRM); it is shown, not chosen here. */}
                <tr className="even:bg-gray-50">
                  <td className="border border-gray-200 px-3 py-1.5 font-medium">Customer Name</td>
                  <td className="border border-gray-200 px-3 py-1.5" data-testid="agreement-customer-name">{f.customerName || '-'}</td>
                </tr>
                <tr>
                  <td className="border border-gray-200 px-3 py-1.5 font-medium">Customer ID</td>
                  <td className="border border-gray-200 px-3 py-1.5 font-mono text-xs" data-testid="agreement-customer-id">{f.customerId || '-'}</td>
                </tr>
                {([
                  ['TRN No.', 'customerTrn'],
                  ['Attention (Attn)', 'attn'],
                  ['Contact Person', 'contactPerson'],
                  ['Contact Number', 'contactNumber'],
                  ['Email', 'customerEmail'],
                  ['Billing Address', 'billingAddress'],
                ] as [string, keyof HireAgreement][]).map(([label, key]) => (
                  <tr key={key} className="even:bg-gray-50">
                    <td className="border border-gray-200 px-3 py-1.5 font-medium">{label}</td>
                    <td className="border border-gray-200 px-3 py-1.5">
                      <input
                        className="w-full border-b border-gray-300 bg-transparent focus:outline-none print:border-none"
                        value={String(f[key] ?? '')}
                        readOnly
                        title="Snapshot taken by the server when the agreement is saved"
                        placeholder={label}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* ── SECTION 3: EQUIPMENT ── */}
          <section>
            <h2 className="mb-2 text-sm font-bold uppercase text-blue-800 border-b border-blue-200 pb-1">
              3. Equipment / Machinery Details
            </h2>
            <table className="w-full text-xs border border-gray-200">
              <thead>
                <tr className="bg-blue-50">
                  <th className="border border-gray-200 px-3 py-1.5 text-left font-semibold text-blue-800 w-48">Description</th>
                  <th className="border border-gray-200 px-3 py-1.5 text-left font-semibold text-blue-800">Details</th>
                </tr>
              </thead>
              <tbody>
                {/* Fleet: picking one fills the equipment name, model and serial number below. */}
                <tr className="print:hidden">
                  <td className="border border-gray-200 px-3 py-1.5 font-medium">Fleet</td>
                  <td className="border border-gray-200 px-3 py-1.5">
                    <ValueSelect
                      ariaLabel="Fleet"
                      className="h-8 border-0 border-b border-gray-300 rounded-none bg-transparent px-0 shadow-none"
                      value={f.machineId ?? ''}
                      onChange={handleFleetSelect}
                      placeholder={fleetQuery.isLoading ? 'Loading fleet...' : '— Select Fleet —'}
                      options={fleetOptions}
                    />
                  </td>
                </tr>
                {([
                  ['Equipment Name', 'equipmentName'],
                  ['Equipment Model', 'equipmentModel'],
                  ['Serial Number', 'serialNumber'],
                  ['Quantity', 'quantity'],
                  ['Equipment Capacity', 'capacity'],
                  ['Working Height', 'workingHeight'],
                  ['Delivery Location', 'deliveryLocation'],
                  ['Hire Start Date', 'hireStartDate'],
                  ['Hire End Date', 'hireEndDate'],
                  ['Hire Duration', 'hireDuration'],
                ] as [string, keyof HireAgreement][]).map(([label, key]) => (
                  <tr key={key} className="even:bg-gray-50">
                    <td className="border border-gray-200 px-3 py-1.5 font-medium">{label}</td>
                    <td className="border border-gray-200 px-3 py-1.5">
                      <input
                        type={key === 'hireStartDate' || key === 'hireEndDate' ? 'date' : key === 'quantity' ? 'number' : 'text'}
                        className={cn('w-full border-b border-gray-300 bg-transparent focus:outline-none print:border-none', hl(key))}
                        value={String(f[key] ?? '')}
                        onChange={(e) => setField(key, (key === 'quantity' ? Number(e.target.value) : e.target.value) as any)}
                        placeholder={label}
                        // Filled from the chosen fleet; change the fleet instead of typing.
                        readOnly={!!f.machineId && (key === 'equipmentName' || key === 'equipmentModel' || key === 'serialNumber')}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* ── SECTION 4: RENTAL CHARGES ── */}
          <section>
            <h2 className="mb-2 text-sm font-bold uppercase text-blue-800 border-b border-blue-200 pb-1">
              4. Rental Charges
            </h2>
            <table className="w-full text-xs border border-gray-200">
              <thead>
                <tr className="bg-blue-50">
                  <th className="border border-gray-200 px-3 py-1.5 text-left font-semibold text-blue-800">Description</th>
                  <th className="border border-gray-200 px-3 py-1.5 text-right font-semibold text-blue-800 w-40">Amount (AED)</th>
                </tr>
              </thead>
              <tbody>
                <tr className="even:bg-gray-50">
                  <td className="border border-gray-200 px-3 py-1.5">Monthly Rental Charges</td>
                  <td className="border border-gray-200 px-3 py-1.5 text-right">
                    <input
                      type="number"
                      className={cn('w-full text-right border-b border-gray-300 bg-transparent focus:outline-none print:border-none', hl('monthlyRental'))}
                      value={f.monthlyRental ?? 0}
                      onChange={(e) => setField('monthlyRental', Number(e.target.value))}
                    />
                  </td>
                </tr>
                <tr>
                  <td className="border border-gray-200 px-3 py-1.5">Transportation Charges</td>
                  <td className="border border-gray-200 px-3 py-1.5 text-right">
                    <input
                      type="number"
                      className={cn('w-full text-right border-b border-gray-300 bg-transparent focus:outline-none print:border-none', hl('transportationCharges'))}
                      value={f.transportationCharges ?? 0}
                      onChange={(e) => setField('transportationCharges', Number(e.target.value))}
                    />
                  </td>
                </tr>
                <tr className="bg-gray-50">
                  <td className="border border-gray-200 px-3 py-1.5">Subtotal</td>
                  <td className="border border-gray-200 px-3 py-1.5 text-right font-medium" data-testid="agreement-subtotal">{formatMoney(f.subtotal ?? 0)}</td>
                </tr>
                <tr>
                  <td className="border border-gray-200 px-3 py-1.5">VAT</td>
                  <td className="border border-gray-200 px-3 py-1.5 text-right" data-testid="agreement-vat">{formatMoney(f.vat ?? 0)}</td>
                </tr>
                <tr className="bg-blue-50">
                  <td className="border border-gray-200 px-3 py-1.5 font-bold text-blue-800">TOTAL AMOUNT</td>
                  <td className="border border-gray-200 px-3 py-1.5 text-right font-bold text-blue-800" data-testid="agreement-total">{formatMoney(f.totalAmount ?? 0)}</td>
                </tr>
              </tbody>
            </table>
            <table className="mt-1 w-full text-xs border border-gray-200">
              <tbody>
                {([
                  ['Payment Terms', 'paymentTerms'],
                  ['Security Deposit', 'securityDeposit'],
                  ['Payment Method', 'paymentMethod'],
                ] as [string, keyof HireAgreement][]).map(([label, key]) => (
                  <tr key={key} className="even:bg-gray-50">
                    <td className="border border-gray-200 px-3 py-1.5 font-semibold w-48">{label}</td>
                    <td className="border border-gray-200 px-3 py-1.5">
                      {key === 'paymentMethod' ? (
                        <ValueSelect
                          ariaLabel="Payment Method"
                          className={cn('h-8 border-0 border-b border-gray-300 rounded-none bg-transparent px-0 shadow-none print:appearance-none', hl('paymentMethod'))}
                          value={String(f.paymentMethod ?? '')}
                          onChange={(v) => setField('paymentMethod', v)}
                          placeholder="— Select Payment Method —"
                          options={PAYMENT_METHODS.map((m) => ({ value: m }))}
                        />
                      ) : (
                        <input
                          type={key === 'securityDeposit' ? 'number' : 'text'}
                          className={cn('w-full border-b border-gray-300 bg-transparent focus:outline-none print:border-none', hl(key))}
                          value={String(f[key] ?? '')}
                          onChange={(e) => setField(key, (key === 'securityDeposit' ? Number(e.target.value) : e.target.value) as any)}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* ── SECTION 5: TERMS ── */}
          <section>
            <h2 className="mb-2 text-sm font-bold uppercase text-blue-800 border-b border-blue-200 pb-1">
              5. Terms and Conditions
            </h2>
            <ol className="list-decimal list-inside space-y-1.5 text-xs text-gray-700">
              {TERMS(f.lessorName || org?.name || 'The Company', f.customerName || 'The Customer').map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ol>
          </section>

          {/* ── SECTION 6: DECLARATION ── */}
          <section>
            <h2 className="mb-2 text-sm font-bold uppercase text-blue-800 border-b border-blue-200 pb-1">
              6. Declaration and Acceptance
            </h2>
            <p className="mb-4 text-xs text-gray-700">
              {f.lessorName || org?.name || 'The Company'} and {f.customerName || 'the Customer'} confirm that
              the equipment hire details stated in this agreement are correct and agree to the terms and conditions
              set out above. Each party acknowledges receipt of a copy.
            </p>
            <table className="w-full text-xs border border-gray-200">
              <tbody>
                <tr>
                  <td className="border border-gray-200 p-4 w-1/2 align-top">
                    <p className="font-bold text-blue-800 mb-4">FOR {(f.lessorName || org?.name || 'THE COMPANY').toUpperCase()}</p>
                    <p className="mb-3">Authorized Person: <span className="inline-block w-40 border-b border-gray-400">&nbsp;</span></p>
                    <p className="mb-3">Designation: <span className="inline-block w-44 border-b border-gray-400">&nbsp;</span></p>
                    <p className="mb-3">Signature: <span className="inline-block w-48 border-b border-gray-400">&nbsp;</span></p>
                    <p className="mb-6">Company Stamp:</p>
                    <p>Date: <span className="inline-block w-48 border-b border-gray-400">&nbsp;</span></p>
                  </td>
                  <td className="border border-gray-200 p-4 w-1/2 align-top">
                    <p className="font-bold text-blue-800 mb-4">FOR {(f.customerName || 'THE CUSTOMER').toUpperCase()}</p>
                    <p className="mb-3">Authorized Person: <span className="inline-block w-40 border-b border-gray-400">&nbsp;</span></p>
                    <p className="mb-3">Designation: <span className="inline-block w-44 border-b border-gray-400">&nbsp;</span></p>
                    <p className="mb-3">Signature: <span className="inline-block w-48 border-b border-gray-400">&nbsp;</span></p>
                    <p className="mb-6">Company Stamp:</p>
                    <p>Date: <span className="inline-block w-48 border-b border-gray-400">&nbsp;</span></p>
                  </td>
                </tr>
              </tbody>
            </table>
            <p className="mt-4 text-center text-xs font-semibold text-gray-700">
              Thank you for doing business with {f.lessorName || org?.name || 'us'}.
            </p>
          </section>

        </div>

        {/* Footer */}
        <div className="border-t border-gray-300 px-6 py-2 text-[10px] text-gray-400 flex justify-between">
          <span>{f.lessorName || org?.name || ''} | EQUIPMENT HIRE AGREEMENT</span>
          <span>Page 1</span>
        </div>
      </div>

      {/* Bottom action bar — hidden when printing */}
      <div className="flex justify-end gap-3 pb-4 print:hidden">
        <Button variant="outline" onClick={() => setView('list')}>Cancel</Button>
        <Button variant="outline" onClick={handleDownload}>
          <Download className="mr-1.5 h-4 w-4" /> Download / Print
        </Button>
        <Button onClick={handleSave} disabled={updateMutation.isPending}>
          {updateMutation.isPending ? 'Saving…' : 'Save Agreement'}
        </Button>
      </div>

      {/* Print styles */}
      <style>{`
        @media print {
          body > * { display: none !important; }
          #hire-agreement-print { display: block !important; }
          #hire-agreement-print input { border: none !important; }
        }
      `}</style>
    </div>
  );
}
