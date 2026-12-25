// TPC certificates (Third Party Licenses) on the Fleet screen: the download button used in the table and the machine
// panel, the machine panel section, and the dialog that adds a renewed certificate to an existing fleet.
import { useEffect, useState } from 'react';
import { Download, FileText, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ApiErrorNotice } from '@/components/common/ApiStatus';
import { FormField } from '@/components/common/FormLayout';
import { invalid } from '@/components/common/formClasses';
import { SectionTitle } from '@/components/common/InfoGrid';
import { TPCBadge } from '@/components/common/TPCBadge';
import { useSubmission } from '@/hooks/useApiResources';
import {
  LICENSE_MIME, downloadCertificate, isLicenseMime, useCanManageFleet, useCreateLicense, useLicenses,
} from '@/hooks/api/useLicensesApi';
import type { LicenseDto } from '@/services/api/licenses';
import { formatDate } from '@/utils/format';
import { toastSuccess } from '@/lib/toast-helper';

export const CERTIFICATE_FILE_ERROR = 'The certificate must be a PDF, PNG or JPEG.';

export function CertificateDownloadButton({ license, fleetNo, compact = false }: { license: LicenseDto; fleetNo: string; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm" variant="outline" disabled={busy}
      aria-label={`Download TPC certificate ${license.tpcId} for ${fleetNo}`}
      title={`${license.tpcId} · ${license.fileName}`}
      onClick={async (e) => {
        e.stopPropagation(); // a click in the table must not open the machine panel
        setBusy(true);
        try { await downloadCertificate(license); } finally { setBusy(false); }
      }}
    >
      <Download className={compact ? 'h-3.5 w-3.5' : 'mr-1 h-4 w-4'} />
      {!compact && 'Download'}
    </Button>
  );
}

/** Machine panel: every active certificate of this fleet (latest first), each with a download, and "Add certificate". */
export function MachineTpcCertificatesSection({ machineId, fleetNo }: { machineId: string; fleetNo: string }) {
  const licenses = useLicenses();
  const canManage = useCanManageFleet();
  const [open, setOpen] = useState(false);
  const mine = (licenses.data ?? [])
    .filter((l) => l.machineId === machineId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div data-testid="machine-tpc-certificates">
      <SectionTitle>TPC Certificates</SectionTitle>
      {licenses.isLoading && <p className="py-2 text-sm text-muted-foreground">Loading certificates...</p>}
      {licenses.isError && <ApiErrorNotice error={licenses.error} onRetry={() => void licenses.refetch()} />}
      {licenses.isSuccess && mine.length === 0 && <p className="py-2 text-sm text-muted-foreground">No TPC certificate uploaded.</p>}
      <div className="space-y-2">
        {mine.map((l, i) => (
          <div key={l.id} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-card">
            <FileText className="h-5 w-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">
                {l.tpcId}{i === 0 && <span className="ml-2 text-xs font-normal text-muted-foreground">(current)</span>}
              </p>
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                Expires {formatDate(l.expiresOn)} <TPCBadge tpcExpiryDate={l.expiresOn} size="sm" />
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {l.fileName} · uploaded {l.createdAt.slice(0, 10)}{l.createdByName ? ` by ${l.createdByName}` : ''}
              </p>
            </div>
            <CertificateDownloadButton license={l} fleetNo={fleetNo} />
          </div>
        ))}
      </div>
      {canManage && (
        <div className="mt-2 flex justify-end">
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}><Plus className="mr-1 h-4 w-4" />Add certificate</Button>
        </div>
      )}
      <TpcCertificateDialog open={open} machineId={machineId} fleetNo={fleetNo} onClose={() => setOpen(false)} />
    </div>
  );
}

/** Adds a certificate (usually a renewal) to an existing fleet. The fleet's TPC expiry becomes its expiry date. */
export function TpcCertificateDialog({ open, machineId, fleetNo, onClose }: { open: boolean; machineId: string; fleetNo: string; onClose: () => void }) {
  const create = useCreateLicense();
  const submission = useSubmission();
  const [tpcId, setTpcId] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    if (!open) return;
    setTpcId(''); setExpiresOn(''); setFile(null); setError(null);
  }, [open]);
  const fileError = file && !isLicenseMime(file.type) ? CERTIFICATE_FILE_ERROR : null;
  const valid = tpcId.trim() !== '' && !!expiresOn && !!file && !fileError;
  const save = async () => {
    if (!file) return;
    setError(null);
    try {
      const l = await create.mutateAsync({ machineId, tpcId: tpcId.trim(), expiresOn, file, submissionId: submission.id() });
      submission.renew();
      toastSuccess(`Certificate ${l.tpcId} saved for ${l.fleetNo}`);
      onClose();
    } catch (err) {
      setError(err); // the entered values are kept
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add TPC certificate</DialogTitle>
          <DialogDescription>{fleetNo}: TPC ID, expiry date and the certificate file. The fleet's TPC expiry becomes this date.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {error != null && <ApiErrorNotice error={error} />}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="TPC ID" htmlFor="tpc-id" required hint="The number printed on the certificate.">
              <Input id="tpc-id" maxLength={100} value={tpcId} placeholder="e.g. TPC-2024-0153" onChange={(e) => setTpcId(e.target.value)} />
            </FormField>
            <FormField label="Expiry date" htmlFor="tpc-expiry" required>
              <Input id="tpc-expiry" type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} />
            </FormField>
            <FormField label="Certificate file (PDF, PNG or JPEG)" htmlFor="tpc-file" required full error={fileError}>
              <div className={`rounded-lg border border-dashed border-input bg-muted/30 px-3 py-2.5 ${invalid(fileError)}`}>
                <input
                  id="tpc-file" type="file" accept={LICENSE_MIME.join(',')}
                  className="block w-full min-w-0 text-sm file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primary hover:file:bg-primary/15"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </div>
            </FormField>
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
