import { useEffect, useMemo, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { ClipboardCheck, QrCode } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { RecordHeader } from '@/components/common/RecordHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SlideOver } from '@/components/common/SlideOver';
import { FormField } from '@/components/common/FormLayout';
import { TEXTAREA_CLASS } from '@/components/common/formClasses';
import { LoadingState } from '@/components/common/EmptyState';
import { ApiErrorNotice, ApiSessionGate } from '@/components/common/ApiStatus';
import { DataTable, type Column, type QuickFilter } from '@/components/tables/DataTable';
import { Button } from '@/components/ui/button';
import { useCan, useReturnIntakes, useUpdateInspection } from '@/hooks/api/useGateApi';
import { useCollectionWorld } from '@/hooks/api/useCollectionApi';
import { useFleetMachines } from '@/hooks/useApiResources';
import type { InspectionDto } from '@/services/api/gate';
import { toastSuccess } from '@/lib/toast-helper';
import { cn } from '@/lib/utils';
import { formatDate, formatDateTime } from '@/utils/format';
import { FinishInspectionScanDialog } from './FinishInspectionScanDialog';
import { MQD_LABELS, inspectionStatusLabel, isInspectionDone, mqdForBooking, type MqdInfo } from './returnInspection';

interface Row extends InspectionDto {
  fleet: string;
  makeModel: string;
  mqd: MqdInfo;
  statusText: string;
  [key: string]: unknown;
}

const MQD_CLASSES: Record<MqdInfo['state'], string> = {
  complete: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
  waiting: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
  none: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300',
};

/** Colour follows the stored status; the text is what users read (Pending / Done / Failed). */
const badgeStatus = (s: InspectionDto['status']) => (s === 'In Progress' ? 'Pending' : s);

function MqdLink({ className, children }: { className?: string; children: React.ReactNode }) {
  const inRouter = useInRouterContext();
  const cls = cn('font-medium underline underline-offset-2', className);
  return inRouter
    ? <Link to="/mqd" className={cls} onClick={(e) => e.stopPropagation()}>{children}</Link>
    : <a href="/mqd" className={cls} onClick={(e) => e.stopPropagation()}>{children}</a>;
}

function MqdChip({ mqd }: { mqd: MqdInfo }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap', MQD_CLASSES[mqd.state])}>
      {mqd.state === 'waiting' ? <MqdLink>{MQD_LABELS.waiting}</MqdLink> : MQD_LABELS[mqd.state]}
    </span>
  );
}

const QUICK_FILTERS: QuickFilter<Row>[] = [
  { label: 'Pending', test: (r) => r.status === 'Pending' || r.status === 'In Progress' },
  { label: 'Done', test: (r) => isInspectionDone(r) },
  { label: 'MQD not complete', test: (r) => r.mqd.state !== 'complete' },
];

/**
 * Inspection: machines back from hire (created by Gate IN). The team completes the MQD, cleans and repairs the machine,
 * writes notes, then scans the machine QR; the server marks the inspection done and the machine Available.
 */
export function ReturnInspectionsPage() {
  return (
    <ApiSessionGate>
      <ReturnInspections />
    </ApiSessionGate>
  );
}

function ReturnInspections() {
  const intakes = useReturnIntakes();
  const world = useCollectionWorld();
  const machines = useFleetMachines();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);

  const rows = useMemo<Row[]>(() => {
    const byId = new Map((machines.data ?? []).map((m) => [m.id, m]));
    const mqds = world.data?.mqds ?? [];
    return (intakes.data ?? []).map((i) => {
      const m = byId.get(i.machineId);
      return {
        ...i,
        fleet: m?.fleetNo || i.fleetNo || m?.assetNumber || '',
        makeModel: m ? `${m.make} ${m.model}`.trim() : '',
        mqd: mqdForBooking(i.bookingId, mqds),
        statusText: inspectionStatusLabel(i.status),
      };
    });
  }, [intakes.data, machines.data, world.data]);
  const selected = rows.find((r) => r.id === selectedId) ?? null;

  const columns: Column<Row>[] = [
    { key: 'reference', header: 'Reference', sortable: true, render: (r) => <span className="font-medium text-foreground">{r.reference}</span> },
    {
      key: 'fleet', header: 'Fleet', sortable: true,
      render: (r) => (
        <div className="flex flex-col">
          <span className="font-medium text-foreground">{r.fleet || '—'}</span>
          {r.makeModel && <span className="text-xs text-muted-foreground">{r.makeModel}</span>}
        </div>
      ),
    },
    { key: 'createdAt', header: 'Arrived', sortable: true, render: (r) => <span className="text-xs">{formatDate(r.createdAt)}</span> },
    { key: 'mqd', header: 'MQD', sortAccessor: (r) => r.mqd.state, render: (r) => <MqdChip mqd={r.mqd} /> },
    { key: 'statusText', header: 'Status', sortable: true, render: (r) => <StatusBadge status={badgeStatus(r.status)} label={r.statusText} size="sm" /> },
    {
      key: 'notes', header: 'Notes',
      render: (r) => <span className="block max-w-[16rem] truncate text-xs text-muted-foreground" title={r.notes ?? ''}>{r.notes || '—'}</span>,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Inspection"
        description="Machines back from hire. Complete the MQD, clean and repair, add notes, then scan the machine QR to make it Available."
        actions={(
          <Button type="button" className="max-sm:h-11" onClick={() => setScanOpen(true)}>
            <QrCode className="mr-1.5 h-4 w-4" />Scan machine QR
          </Button>
        )}
      />
      {intakes.isError && <ApiErrorNotice error={intakes.error} onRetry={() => void intakes.refetch()} />}
      {world.isError && <ApiErrorNotice error={world.error} onRetry={() => void world.refetch()} />}
      {intakes.isLoading ? <LoadingState /> : (
        <DataTable
          columns={columns}
          data={rows}
          rowKey={(r) => r.id}
          activeRowKey={selectedId}
          quickFilters={QUICK_FILTERS}
          searchable
          searchPlaceholder="Search reference, fleet or notes..."
          searchKeys={['reference', 'fleet', 'makeModel', 'notes']}
          onRowClick={(r) => setSelectedId(r.id)}
          emptyMessage="No machines waiting. An inspection is created when a machine comes back through Gate IN."
        />
      )}
      <InspectionDetail row={selected} onClose={() => setSelectedId(null)} />
      <FinishInspectionScanDialog open={scanOpen} onClose={() => setScanOpen(false)} />
    </div>
  );
}

function InspectionDetail({ row, onClose }: { row: Row | null; onClose: () => void }) {
  const canWrite = useCan('inspections.write');
  const update = useUpdateInspection();
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const id = row?.id ?? null;
  // A different inspection starts from its saved notes.
  useEffect(() => {
    setNotes(row?.notes ?? '');
    setError(null);
    setScanOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (!row) return null;
  const done = isInspectionDone(row);
  const open = row.status === 'Pending' || row.status === 'In Progress';
  const dirty = notes !== (row.notes ?? '');
  const mqdOk = row.mqd.state === 'complete';
  const finishHint = !open
    ? null
    : !canWrite
      ? 'You do not have permission to finish inspections.'
      : !mqdOk
        ? row.mqd.state === 'none'
          ? 'There is no MQD for this hire. Complete the MQD first.'
          : `Complete the MQD first: ${row.mqd.number ? `MQD ${row.mqd.number}` : 'the MQD'} is waiting for the Off Hire photos and details.`
        : null;
  const saveNotes = async () => {
    setError(null);
    try {
      await update.mutateAsync({ id: row.id, rowVersion: row.rowVersion, patch: { notes: notes.trim() || null } });
      toastSuccess(`Notes saved for ${row.reference}`);
    } catch (err) {
      setError(err);
    }
  };
  return (
    <SlideOver open onClose={onClose} title={row.reference} description="Return inspection" width="md">
      <div className="space-y-4" data-testid="inspection-detail">
        <RecordHeader
          icon={ClipboardCheck}
          title={row.reference}
          subtitle={[row.fleet, row.makeModel].filter(Boolean).join(' · ') || undefined}
          facts={[
            { label: 'Status', value: <StatusBadge status={badgeStatus(row.status)} label={row.statusText} size="sm" /> },
            { label: 'Arrived', value: formatDateTime(row.createdAt) },
            { label: 'MQD', value: MQD_LABELS[row.mqd.state] },
            { label: 'Done at', value: row.completedAt ? formatDateTime(row.completedAt) : '—' },
          ]}
        />

        <div className={cn('rounded-md border p-3 text-sm', MQD_CLASSES[row.mqd.state])} data-testid="mqd-box">
          <p className="font-medium">
            {row.mqd.state === 'complete'
              ? `MQD${row.mqd.number ? ` ${row.mqd.number}` : ''} is complete`
              : row.mqd.state === 'waiting'
                ? `MQD${row.mqd.number ? ` ${row.mqd.number}` : ''} is waiting for the Off Hire photos and details`
                : 'There is no MQD for this hire'}
          </p>
          <MqdLink className="mt-1 inline-block text-xs">Open MQD</MqdLink>
        </div>

        {error != null && <ApiErrorNotice error={error} />}
        <FormField label="Notes and remarks" htmlFor="insp-notes">
          <textarea
            id="insp-notes"
            className={cn(TEXTAREA_CLASS, 'min-h-[120px]')}
            placeholder="Cleaning, repairs, parts replaced, anything found"
            value={notes}
            readOnly={!open || !canWrite}
            disabled={!open || !canWrite}
            onChange={(e) => setNotes(e.target.value)}
          />
        </FormField>
        {open && canWrite && (
          <Button type="button" variant="outline" className="max-sm:h-11 max-sm:w-full" disabled={!dirty || update.isPending} onClick={() => void saveNotes()}>
            {update.isPending ? 'Saving...' : 'Save notes'}
          </Button>
        )}

        {done ? (
          <p className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
            Inspection done{row.completedAt ? ` on ${formatDateTime(row.completedAt)}` : ''}. The machine is Available.
          </p>
        ) : open ? (
          <div className="space-y-1.5 border-t border-border pt-4">
            <Button type="button" className="w-full max-sm:h-11" disabled={!!finishHint} onClick={() => setScanOpen(true)}>
              <QrCode className="mr-1.5 h-4 w-4" />Scan machine QR to finish
            </Button>
            {finishHint && <p className="text-xs text-muted-foreground" data-testid="finish-hint">{finishHint}</p>}
          </div>
        ) : null}
      </div>
      <FinishInspectionScanDialog open={scanOpen} onClose={() => setScanOpen(false)} notes={notes} fleetNo={row.fleet} />
    </SlideOver>
  );
}
