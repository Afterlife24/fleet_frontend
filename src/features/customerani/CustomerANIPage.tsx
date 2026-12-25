import { useEffect, useState, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/common/PageHeader';
import { KPICard } from '@/components/common/KPICard';
import { DataTable, type Column, type QuickFilter } from '@/components/tables/DataTable';
import { RecordHeader } from '@/components/common/RecordHeader';
import { useOpenOnParam } from '@/lib/useOpenOnParam';
import { SlideOver } from '@/components/common/SlideOver';
import { StatusBadge } from '@/components/common/StatusBadge';
import { InfoGrid, InfoRow, SectionTitle } from '@/components/common/InfoGrid';
import { Button } from '@/components/ui/button';
import { LoadingState } from '@/components/common/EmptyState';
import { useArchiveCustomer, useCustomerRecords, useUpdateCustomer } from '@/hooks/useApiResources';
import { ApiErrorNotice, ApiSessionGate, errorText } from '@/components/common/ApiStatus';
import { AppOnboarding } from '@/features/apps/AppOnboarding';
import { useAppOnboarding } from '@/hooks/useAppOnboarding';
import type { CustomerANI, CustomerANIStatus } from '@/types/customerani';
import { formatCurrency } from '@/utils/format';
import { cn } from '@/lib/utils';
import { CustomerANIFormDialog } from './CustomerANIFormDialog';
import { CustomerLinksSection } from './CustomerLinksSection';
import { customersCsv, customersPdf, exportFileName } from './customerExport';
import { downloadBlob } from '@/services/collectionPdf';
import { useAuthStore } from '@/store/authStore';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import {
  Plus, Users2, Download, Filter, WifiHigh, Building2, CreditCard, Pencil,
} from 'lucide-react';
import { toastError, toastSuccess } from '@/lib/toast-helper';

const STATUSES: (CustomerANIStatus | 'All')[] = ['All', 'Active', 'Inactive', 'Suspended', 'Blacklisted'];

/** Data-quality chips: records missing what agreements and invoices print. */
const QUICK_FILTERS: QuickFilter<CustomerANI>[] = [
  { label: 'Missing company email', test: (r) => !r.companyEmail?.trim() },
  { label: 'Missing TRN', test: (r) => !r.trn?.trim() },
  { label: 'Missing contact', test: (r) => !r.attn?.trim() || !r.contactNumber?.trim() || !r.email?.trim() },
];

/** Customers screen. Reads and writes `/api/v1/customers`; waits for the API session. */
export function CustomerANIPage() {
  return (
    <ApiSessionGate>
      <CustomersScreen />
    </ApiSessionGate>
  );
}

function CustomersScreen() {
  const { data: records, isLoading, isError, error, refetch } = useCustomerRecords();
  const updateMutation = useUpdateCustomer();
  const archiveMutation = useArchiveCustomer();
  const onboarding = useAppOnboarding('customer_ani', records?.length ?? 0);

  const [statusFilter, setStatusFilter] = useState<CustomerANIStatus | 'All'>('All');
  const [selected, setSelected] = useState<CustomerANI | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<CustomerANI | undefined>(undefined);
  const [exporting, setExporting] = useState(false);
  const companyName = useAuthStore((s) => s.user?.orgName) ?? 'Company';

  // "+ New" and the command palette open the form with ?new=1, and a customer's details with ?id=<customerId>.
  useOpenOnParam(() => { setEditTarget(undefined); setFormOpen(true); });
  const [searchParams, setSearchParams] = useSearchParams();
  const idParam = searchParams.get('id');
  useEffect(() => {
    if (!idParam || !records) return;
    const found = (records as CustomerANI[]).find((r) => r.id === idParam);
    if (found) setSelected(found);
    const next = new URLSearchParams(searchParams);
    next.delete('id');
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idParam, records]);

  const data = useMemo(
    () =>
      (records as CustomerANI[] ?? []).filter((r) =>
        statusFilter === 'All' ? true : r.status === statusFilter
      ),
    [records, statusFilter]
  );

  if (isError) return <ApiErrorNotice error={error} onRetry={() => void refetch()} />;

  if (!isLoading && onboarding.showOnboarding) {
    return (
      <AppOnboarding
        appId="customer_ani"
        mode={onboarding.mode}
        onDone={() => { onboarding.dismiss(); refetch(); }}
      />
    );
  }

  const all = (records ?? []) as CustomerANI[];
  const activeCount = all.filter((r) => r.status === 'Active').length;
  const aniEnabled = all.filter((r) => r.aniRavaliActive).length;
  const totalATTL = all.reduce((s, r) => s + (r.attl ?? 0), 0);
  const suspendedCount = all.filter((r) => r.status === 'Suspended').length;

  // ── Simplified 6-column table ─────────────────────────────────────────────
  const columns: Column<CustomerANI>[] = [
    {
      key: 'customerName', header: 'Company', sortable: true,
      render: (r) => <span className="font-medium text-foreground">{r.customerName}</span>,
    },
    {
      key: 'trn', header: 'TRN No.', sortable: true,
      render: (r) => <span className="font-mono text-xs text-foreground">{r.trn}</span>,
    },
    {
      key: 'attn', header: 'Contact person',
      render: (r) => <span className="text-sm text-muted-foreground">{r.attn || '—'}</span>,
    },
    {
      key: 'address', header: 'Address',
      render: (r) => (
        <span className="max-w-[220px] truncate text-xs text-muted-foreground" title={r.address}>
          {r.address}
        </span>
      ),
    },
    {
      key: 'contactNumber', header: 'Contact phone',
      render: (r) => <span className="text-xs tabular-nums">{r.contactNumber}</span>,
    },
    {
      key: 'companyEmail', header: 'Company email',
      render: (r) => <span className="text-xs text-muted-foreground">{r.companyEmail || '—'}</span>,
    },
    {
      key: 'email', header: 'Contact email',
      render: (r) => <span className="text-xs text-muted-foreground">{r.email || '—'}</span>,
    },
  ];

  // Export the customers in the current status filter, in the order shown.
  const exportCsv = () => {
    downloadBlob(new Blob([customersCsv(data)], { type: 'text/csv;charset=utf-8' }), exportFileName('csv'));
    toastSuccess(`Exported ${data.length} customer${data.length === 1 ? '' : 's'} to CSV`);
  };
  const exportSelectedCsv = (rows: CustomerANI[], clear: () => void) => {
    downloadBlob(new Blob([customersCsv(rows)], { type: 'text/csv;charset=utf-8' }), exportFileName('csv'));
    toastSuccess(`Exported ${rows.length} customer${rows.length === 1 ? '' : 's'} to CSV`);
    clear();
  };
  const exportPdf = async () => {
    setExporting(true);
    try {
      downloadBlob(await customersPdf(data, { companyName }), exportFileName('pdf'));
      toastSuccess(`Exported ${data.length} customer${data.length === 1 ? '' : 's'} to PDF`);
    } catch {
      toastError('Could not create the PDF. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const toggleANI = (record: CustomerANI) => {
    updateMutation.mutate(
      { id: record.id, rowVersion: record.rowVersion ?? 0, patch: { aniRavaliActive: !record.aniRavaliActive } },
      {
        onSuccess: (dto) => {
          setSelected((cur) => (cur && cur.id === dto.id ? { ...cur, aniRavaliActive: dto.aniRavaliActive, rowVersion: dto.rowVersion } : cur));
          toastSuccess(
            record.aniRavaliActive
              ? `ANI Ravali deactivated for ${record.customerName}`
              : `ANI Ravali activated for ${record.customerName}`
          );
        },
        onError: (err) => { toastError(errorText(err)); void refetch(); },
      }
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customers"
        description="Manage customer master records — IDs, TRN, ATTL and contact details"
        actions={
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" disabled={isLoading || exporting}>
                  <Download className="mr-1.5 h-4 w-4" /> {exporting ? 'Exporting…' : 'Export'}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => exportCsv()}>CSV (Excel)</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void exportPdf()}>PDF</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button size="sm" onClick={() => { setEditTarget(undefined); setFormOpen(true); }}>
              <Plus className="mr-1.5 h-4 w-4" /> New Customer
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KPICard label="Active Customers" value={activeCount} icon={Users2} color="blue" />
        <KPICard label="Active" value={aniEnabled} icon={WifiHigh} color="teal" />
        <KPICard label="Total ATTL" value={formatCurrency(totalATTL)} icon={CreditCard} color="indigo" />
        <KPICard label="Suspended" value={suspendedCount} icon={Building2} color="red" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Filter className="h-4 w-4 text-muted-foreground" />
        <span className="text-xs font-medium text-muted-foreground">Status:</span>
        <div className="flex flex-wrap gap-1">
          {STATUSES.map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                statusFilter === s
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-accent'
              )}
            >
              {s}
            </button>
          ))}
        </div>
        <span className="ml-auto text-xs text-muted-foreground">{data.length} records</span>
      </div>

      {isLoading ? (
        <LoadingState />
      ) : (
        <DataTable<CustomerANI>
          columns={columns}
          data={data}
          searchable
          searchPlaceholder="Search customers…"
          searchKeys={['customerName', 'trn', 'contactNumber', 'address', 'attn', 'email', 'companyEmail']}
          initialSort={{ key: 'customerName', direction: 'asc' }}
          onRowClick={setSelected}
          rowKey={(r) => r.id}
          activeRowKey={selected?.id ?? null}
          quickFilters={QUICK_FILTERS}
          selectable
          bulkActions={(rows, clear) => (
            <Button size="sm" variant="outline" onClick={() => exportSelectedCsv(rows, clear)}>
              <Download className="mr-1.5 h-4 w-4" /> Export selected (CSV)
            </Button>
          )}
          pageSize={15}
          emptyMessage="No customers found."
        />
      )}

      <SlideOver
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.customerName ?? 'Customer Detail'}
      >
        {selected && (
          <div className="space-y-5">
            <RecordHeader
              icon={Building2}
              title={selected.customerName}
              subtitle={selected.address || undefined}
              status={selected.status}
              facts={[
                { label: 'Company email', value: selected.companyEmail || '—' },
                { label: 'Contact', value: selected.attn || '—' },
                { label: 'Phone', value: selected.contactNumber || '—' },
                { label: 'TRN', value: selected.trn || '—' },
              ]}
              primary={(
                <Button size="sm" asChild>
                  <Link to="/crm?new=1"><Plus className="mr-1.5 h-4 w-4" />New quotation</Link>
                </Button>
              )}
              actions={(
                <Button
                  size="sm" variant="outline" aria-label={`Edit ${selected.customerName}`}
                  onClick={() => { setEditTarget(selected); setSelected(null); setFormOpen(true); }}
                >
                  <Pencil className="mr-1.5 h-4 w-4" /> Edit customer
                </Button>
              )}
            />
            <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 p-4">
              <div>
                <p className="text-sm font-semibold text-foreground">Status</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {selected.aniRavaliActive
                    ? 'Integration is currently active for this customer.'
                    : 'Integration is inactive. Click to activate.'}
                </p>
              </div>
              <Button
                size="sm"
                variant={selected.aniRavaliActive ? 'outline' : 'default'}
                disabled={updateMutation.isPending}
                onClick={() => toggleANI(selected)}
                className={cn(selected.aniRavaliActive && 'text-rose-600 hover:text-rose-700 dark:text-rose-400')}
              >
                {selected.aniRavaliActive ? 'Deactivate' : 'Activate'}
              </Button>
            </div>

            <SectionTitle>Identity</SectionTitle>
            <InfoGrid>
              <InfoRow label="Customer Name" value={selected.customerName} />
              <InfoRow label="Fleet Log ID" value={selected.fleetLogId} />
              <InfoRow label="Status" value={<StatusBadge status={selected.status} size="sm" />} />
              <InfoRow label="Branch" value={selected.branchName} />
              <InfoRow label="ATTN" value={selected.attn ?? '—'} />
            </InfoGrid>

            <SectionTitle>Tax & Financial</SectionTitle>
            <InfoGrid>
              <InfoRow label="TRN" value={selected.trn} />
              <InfoRow label="ATTL (Credit Limit)" value={formatCurrency(selected.attl)} />
            </InfoGrid>

            <SectionTitle>Contact & Location</SectionTitle>
            <InfoGrid>
              <InfoRow label="Company Email" value={selected.companyEmail ?? '—'} />
              <InfoRow label="Contact Person" value={selected.attn ?? '—'} />
              <InfoRow label="Contact Number" value={selected.contactNumber} />
              <InfoRow label="Contact Email" value={selected.email ?? '—'} />
              <InfoRow label="Address" value={selected.address} />
              <InfoRow label="Billing Address" value={selected.billingAddress ?? selected.address} />
            </InfoGrid>

            <CustomerLinksSection customerId={selected.customerId} />

            {selected.notes && (
              <>
                <SectionTitle>Notes</SectionTitle>
                <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                  {selected.notes}
                </p>
              </>
            )}

            <div className="flex gap-2 pt-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => { setEditTarget(selected); setSelected(null); setFormOpen(true); }}
              >
                Edit
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="text-rose-600 hover:text-rose-700 dark:text-rose-400"
                disabled={archiveMutation.isPending || selected.status === 'Inactive'}
                title="Customers are archived (set Inactive), never deleted"
                onClick={() => {
                  archiveMutation.mutate({ id: selected.id, rowVersion: selected.rowVersion ?? 0 }, {
                    onSuccess: () => { toastSuccess('Customer archived'); setSelected(null); },
                    onError: (err) => { toastError(errorText(err)); void refetch(); },
                  });
                }}
              >
                Archive
              </Button>
            </div>
          </div>
        )}
      </SlideOver>

      <CustomerANIFormDialog
        open={formOpen}
        onClose={() => { setFormOpen(false); setEditTarget(undefined); }}
        editRecord={editTarget}
      />
    </div>
  );
}
