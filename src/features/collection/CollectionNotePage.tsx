import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, CircleDashed, ExternalLink, Plus, QrCode } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { SlideOver } from '@/components/common/SlideOver';
import { LoadingState } from '@/components/common/EmptyState';
import { ApiErrorNotice, ApiSessionGate } from '@/components/common/ApiStatus';
import { DataTable, type Column, type QuickFilter } from '@/components/tables/DataTable';
import { useOpenOnParam } from '@/lib/useOpenOnParam';
import { Button } from '@/components/ui/button';
import { CollectionDetail } from '@/features/collection/CollectionDetail';
import { InitiateDialog } from '@/features/collection/InitiateDialog';
import { ScanPickupDialog } from '@/features/collection/ScanPickupDialog';
import { useCollectionNotes, useMqdReports } from '@/hooks/api/useCollectionApi';
import { collectionMqdFor, mqdLink } from '@/features/collection/collectionMqd';
import type { InitiateResult } from '@/services/collectionDocs';
import type { CollectionNote } from '@/types/collection';

/** The date the user gave when initiating (local calendar day); older notes without one show the note date. */
function collectionDate(n: CollectionNote): string {
  if (!n.scheduledCollectionAt) return n.date;
  const d = new Date(n.scheduledCollectionAt);
  if (Number.isNaN(d.getTime())) return n.date;
  const p = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const OPEN_STATUSES = new Set(['Draft', 'Scheduled', 'Picked Up']);
const todayIso = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const quickFilters = (today: string): QuickFilter<CollectionNote>[] => [
  { label: 'Open', test: (n) => OPEN_STATUSES.has(n.status) },
  { label: 'Due today or late', test: (n) => OPEN_STATUSES.has(n.status) && collectionDate(n) <= today },
  { label: 'Collected', test: (n) => n.status === 'Collected' },
];

export function CollectionNotePage() {
  return (
    <ApiSessionGate>
      <CollectionNotes />
    </ApiSessionGate>
  );
}

function CollectionNotes() {
  const notesQuery = useCollectionNotes();
  const notes = notesQuery.data ?? [];
  const mqds = useMqdReports().data ?? [];
  const location = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const stateMachineId = (location.state as { machineId?: string } | null)?.machineId;
  const stateBookingId = (location.state as { bookingId?: string } | null)?.bookingId;
  const [selectedId, setSelectedId] = useState<string | null>(params.get('id'));
  const [dialogOpen, setDialogOpen] = useState(!!stateMachineId || !!stateBookingId);
  const [scanOpen, setScanOpen] = useState(false);
  const [preselectMachine, setPreselectMachine] = useState<string | undefined>(stateMachineId);
  const [preselectBooking, setPreselectBooking] = useState<string | undefined>(stateBookingId);

  useEffect(() => {
    const id = params.get('id');
    if (id) setSelectedId(id);
  }, [params]);

  useEffect(() => {
    if (stateMachineId || stateBookingId) {
      setPreselectMachine(stateMachineId);
      setPreselectBooking(stateBookingId);
      setDialogOpen(true);
      // Clear the navigation state so a refresh does not reopen the dialog.
      navigate(location.pathname + location.search, { replace: true, state: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateMachineId, stateBookingId]);

  const close = () => {
    setSelectedId(null);
    if (params.has('id')) {
      const next = new URLSearchParams(params);
      next.delete('id');
      setParams(next, { replace: true });
    }
  };

  // "+ New" / command palette: /docs/collection-note?new=1 opens the Initiate dialog.
  useOpenOnParam(() => {
    setPreselectMachine(undefined);
    setPreselectBooking(undefined);
    setDialogOpen(true);
  });

  const handleCreated = (result: InitiateResult) => {
    if (result.ok && result.cn) {
      setDialogOpen(false);
      setSelectedId(result.cn.id);
    }
  };

  const columns: Column<CollectionNote>[] = [
    { key: 'invoiceNo', header: 'Quotation', sortable: true, sortAccessor: (n) => n.invoiceNo, render: (n) => n.invoiceNo || '—' },
    { key: 'bookingRef', header: 'Booking', sortable: true, sortAccessor: (n) => n.bookingRef, render: (n) => <span className="font-medium">{n.bookingRef || '—'}</span> },
    { key: 'date', header: 'Collection Date', sortable: true, sortAccessor: (n) => collectionDate(n), render: (n) => collectionDate(n) },
    { key: 'remarks', header: 'Remarks', sortable: true, sortAccessor: (n) => n.remarks, render: (n) => n.remarks || '—' },
    { key: 'status', header: 'Status', sortable: true, sortAccessor: (n) => n.status, render: (n) => <span className="text-xs text-muted-foreground">{n.status}</span> },
    // The On Hire MQD of the quotation: open it to add the Off Hire photos and details and complete it.
    {
      key: 'mqd', header: 'MQD', sortable: true, sortAccessor: (n) => collectionMqdFor(n, mqds)?.number ?? '',
      render: (n) => {
        const m = collectionMqdFor(n, mqds);
        if (!m) {
          return (
            <Link to="/mqd" className="text-xs text-muted-foreground underline" onClick={(e) => e.stopPropagation()}>
              No MQD yet
            </Link>
          );
        }
        return (
          <Link
            to={mqdLink(m.id)} className="inline-flex items-center gap-1 font-mono text-xs text-primary underline"
            aria-label={`Open MQD ${m.number}`} onClick={(e) => e.stopPropagation()}
          >
            {m.number} <ExternalLink className="h-3 w-3" />
          </Link>
        );
      },
    },
    {
      key: 'mqdStatus', header: 'MQD status', sortable: true, sortAccessor: (n) => collectionMqdFor(n, mqds)?.status ?? '',
      render: (n) => {
        const m = collectionMqdFor(n, mqds);
        if (!m) return <span className="text-xs text-muted-foreground">—</span>;
        return (
          <div className="flex flex-col" data-testid={`mqd-status-${n.id}`}>
            <span className={m.completed
              ? 'inline-flex w-fit items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300'
              : 'inline-flex w-fit items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-300'}
            >
              {m.completed ? <CheckCircle2 className="h-3 w-3" /> : <CircleDashed className="h-3 w-3" />}{m.status}
            </span>
            <span className="mt-0.5 text-[11px] text-muted-foreground">{m.detail}</span>
          </div>
        );
      },
    },
  ];

  if (notesQuery.isLoading) return <LoadingState />;
  if (notesQuery.isError) return <ApiErrorNotice error={notesQuery.error} onRetry={() => void notesQuery.refetch()} />;

  const selected = selectedId ? notes.find((n) => n.id === selectedId) : undefined;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Collection Notes"
        description="Off-hire and collection documents"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="max-sm:h-11" onClick={() => setScanOpen(true)}>
              <QrCode className="mr-1.5 h-4 w-4" />Scan to confirm
            </Button>
            <Button
              className="max-sm:h-11"
              onClick={() => {
                setPreselectMachine(undefined);
                setPreselectBooking(undefined);
                setDialogOpen(true);
              }}
            >
              <Plus className="mr-1 h-4 w-4" /> Initiate Off-Hire / Collection
            </Button>
          </div>
        }
      />
      <DataTable
        columns={columns}
        data={notes}
        quickFilters={quickFilters(todayIso())}
        activeRowKey={selectedId}
        searchable
        searchKeys={['number', 'fleetNo', 'customerName', 'bookingRef', 'invoiceNo', 'remarks']}
        initialSort={{ key: 'date', direction: 'desc' }}
        rowKey={(n) => n.id}
        onRowClick={(n) => setSelectedId(n.id)}
        emptyMessage="No collection notes yet."
      />
      <SlideOver
        open={!!selectedId}
        onClose={close}
        title={selected?.number ?? 'Collection Note'}
        width="xl"
      >
        {selectedId && <CollectionDetail noteId={selectedId} onClose={close} />}
      </SlideOver>
      {/* Mounted only while open: the scan hook is not needed (or loaded) until the user starts a scan. */}
      {scanOpen && <ScanPickupDialog open onClose={() => setScanOpen(false)} notes={notes} />}
      <InitiateDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        preselectMachineId={preselectMachine}
        preselectBookingId={preselectBooking}
        onCreated={handleCreated}
      />
    </div>
  );
}

export default CollectionNotePage;
