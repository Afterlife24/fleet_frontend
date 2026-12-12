import { useEffect, useState } from 'react';
import { Download, Plus } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { LoadingState } from '@/components/common/EmptyState';
import { ApiErrorNotice, ApiSessionGate, errorText } from '@/components/common/ApiStatus';
import { TPCBadge } from '@/components/common/TPCBadge';
import { useFleetMachines, useSubmission } from '@/hooks/useApiResources';
import { downloadLicenseFile, useCreateLicense, useLicenses } from '@/hooks/api/useLicensesApi';
import { downloadBlob } from '@/services/collectionPdf';
import type { LicenseDto } from '@/services/api/licenses';
import { toastError, toastSuccess } from '@/lib/toast-helper';

const selectClass = 'h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-sm';
const LICENSE_MIME = ['application/pdf', 'image/png', 'image/jpeg'];

/** Third Party Licenses (TPC certificates) of the fleet: list, add and download. */
export function LicensesPage() {
  return (
    <ApiSessionGate>
      <LicensesScreen />
    </ApiSessionGate>
  );
}

function LicensesScreen() {
  const licenses = useLicenses();
  const [createOpen, setCreateOpen] = useState(false);
  const download = async (l: LicenseDto) => {
    try {
      downloadBlob(await downloadLicenseFile(l), l.fileName);
    } catch (err) {
      toastError(errorText(err));
    }
  };
  const columns: Column<LicenseDto>[] = [
    { key: 'fleetNo', header: 'Fleet No', sortable: true, render: (r) => <span className="font-medium text-foreground">{r.fleetNo}</span> },
    { key: 'tpcId', header: 'TPC ID', sortable: true, render: (r) => <span className="font-mono text-xs">{r.tpcId}</span> },
    {
      key: 'expiresOn', header: 'Expiry date', sortable: true, sortAccessor: (r) => r.expiresOn,
      render: (r) => (
        <div className="flex items-center gap-2">
          <span>{r.expiresOn}</span>
          <TPCBadge tpcExpiryDate={r.expiresOn} size="sm" />
        </div>
      ),
    },
    { key: 'fileName', header: 'File', render: (r) => <span className="text-xs text-muted-foreground">{r.fileName}</span> },
    {
      key: 'createdAt', header: 'Uploaded', sortable: true, sortAccessor: (r) => r.createdAt,
      render: (r) => <span className="text-xs text-muted-foreground">{r.createdAt.slice(0, 10)}{r.createdByName ? ` · ${r.createdByName}` : ''}</span>,
    },
    {
      key: 'actions', header: '',
      render: (r) => (
        <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); void download(r); }}>
          <Download className="mr-1 h-4 w-4" />Download
        </Button>
      ),
    },
  ];
  return (
    <div className="space-y-5">
      <PageHeader
        title="Third Party Licenses"
        description="TPC certificates of the fleet: TPC ID, expiry date and the certificate file"
        actions={<Button size="sm" onClick={() => setCreateOpen(true)}><Plus className="mr-1.5 h-4 w-4" />New License</Button>}
      />
      {licenses.isError && <ApiErrorNotice error={licenses.error} onRetry={() => void licenses.refetch()} />}
      {licenses.isLoading && <LoadingState />}
      {licenses.data && (
        <DataTable<LicenseDto>
          columns={columns}
          data={licenses.data}
          searchable
          searchPlaceholder="Search by fleet no or TPC ID..."
          searchKeys={['fleetNo', 'tpcId', 'fileName']}
          rowKey={(r) => r.id}
          pageSize={12}
          emptyMessage="No licenses yet. Click 'New License' to add one."
        />
      )}
      <CreateLicenseDialog open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}

function CreateLicenseDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const machines = useFleetMachines();
  const create = useCreateLicense();
  const submission = useSubmission();
  const [machineId, setMachineId] = useState('');
  const [tpcId, setTpcId] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    if (!open) return;
    setMachineId(''); setTpcId(''); setExpiresOn(''); setFile(null); setFileError(null); setError(null);
  }, [open]);
  const pickFile = (f: File | null) => {
    setFile(f);
    setFileError(f && !LICENSE_MIME.includes(f.type) ? 'The license file must be a PDF, PNG or JPEG.' : null);
  };
  const valid = !!machineId && tpcId.trim() !== '' && !!expiresOn && !!file && !fileError;
  const save = async () => {
    if (!file) return;
    setError(null);
    try {
      const l = await create.mutateAsync({ machineId, tpcId: tpcId.trim(), expiresOn, file, submissionId: submission.id() });
      submission.renew();
      toastSuccess(`License ${l.tpcId} saved for ${l.fleetNo}`);
      onClose();
    } catch (err) {
      setError(err); // the entered values are kept
    }
  };
  const fleet = (machines.data ?? []).slice().sort((a, b) => (a.fleetNo ?? a.assetNumber).localeCompare(b.fleetNo ?? b.assetNumber));
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>New License</DialogTitle>
          <DialogDescription>Fleet number, TPC ID, expiry date and the certificate file.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {error != null && <ApiErrorNotice error={error} />}
          <div className="space-y-1">
            <label htmlFor="lic-fleet" className="text-xs font-medium text-muted-foreground">Fleet number <span className="text-rose-500">*</span></label>
            <select id="lic-fleet" className={selectClass} value={machineId} onChange={(e) => setMachineId(e.target.value)}>
              <option value="">{machines.isLoading ? 'Loading fleet...' : 'Select a fleet'}</option>
              {fleet.map((m) => <option key={m.id} value={m.id}>{m.fleetNo || m.assetNumber} · {m.make} {m.model}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="lic-tpc" className="text-xs font-medium text-muted-foreground">TPC ID <span className="text-rose-500">*</span></label>
              <Input id="lic-tpc" maxLength={100} value={tpcId} onChange={(e) => setTpcId(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label htmlFor="lic-expiry" className="text-xs font-medium text-muted-foreground">Expiry date <span className="text-rose-500">*</span></label>
              <Input id="lic-expiry" type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="lic-file" className="text-xs font-medium text-muted-foreground">License file <span className="text-rose-500">*</span></label>
            <input
              id="lic-file" type="file" accept={LICENSE_MIME.join(',')} className="block text-sm"
              onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
            />
            {fileError && <p role="alert" className="text-xs text-rose-600">{fileError}</p>}
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={!valid || create.isPending} onClick={() => void save()}>
            {create.isPending ? 'Saving...' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
