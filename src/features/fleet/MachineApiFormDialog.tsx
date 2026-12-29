import { useEffect, useRef, useState } from 'react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiErrorNotice, describeApiError } from '@/components/common/ApiStatus';
import { FormField, FormSection, FormSteps } from '@/components/common/FormLayout';
import { useFormShortcuts } from '@/lib/useFormShortcuts';
import { SELECT_CLASS, invalid } from '@/components/common/formClasses';
import { statusLabel } from '@/components/common/StatusBadge';
import {
  useApiBranches, useCreateMachine, useMachineModels, useSubmission, useUpdateMachine,
} from '@/hooks/useApiResources';
import { machinesApi, type MachineCreate } from '@/services/api/machines';
import { OPERATIONAL_STATUSES, RESERVED_OPERATIONAL_STATUSES } from '@/types/api';
import type { Machine } from '@/types/machine';
import { toastSuccess } from '@/lib/toast-helper';
import { LICENSE_MIME, isLicenseMime, uploadCleanFile } from '@/hooks/api/useLicensesApi';
import { CERTIFICATE_FILE_ERROR } from '@/features/fleet/TpcCertificates';

const POWER_SOURCES = ['Diesel', 'Electric', 'Hybrid', 'Bi-Energy'];
const CREATE_STATUSES = OPERATIONAL_STATUSES.filter((s) => !(RESERVED_OPERATIONAL_STATUSES as readonly string[]).includes(s));

interface FormState {
  fleetNo: string; assetNo: string; serialNo: string; modelId: string; branchId: string; currentLocation: string;
  powerSource: string; manufactureYear: string; hoursOperated: string; operationalStatus: string;
  tpcExpiresOn: string; tpcSupplier: string; lastInspectionOn: string; nextInspectionOn: string;
  /** Create only: TPC ID of the certificate uploaded with the machine. */
  tpcId: string;
}

const EMPTY: FormState = {
  fleetNo: '', assetNo: '', serialNo: '', modelId: '', branchId: '', currentLocation: '', powerSource: '',
  manufactureYear: '', hoursOperated: '', operationalStatus: 'Available', tpcExpiresOn: '', tpcSupplier: '',
  lastInspectionOn: '', nextInspectionOn: '', tpcId: '',
};

function fromMachine(m: Machine): FormState {
  return {
    fleetNo: m.fleetNo ?? m.assetNumber, assetNo: m.assetNumber, serialNo: m.serialNumber, modelId: m.modelId ?? '',
    branchId: m.branchId, currentLocation: m.location, powerSource: m.powerSource,
    manufactureYear: m.year ? String(m.year) : '', hoursOperated: String(m.hoursOperated ?? ''),
    operationalStatus: m.status, tpcExpiresOn: m.tpcExpiryDate ?? '', tpcSupplier: m.tpcSupplier ?? '',
    lastInspectionOn: m.lastInspection ?? '', nextInspectionOn: m.nextInspection ?? '', tpcId: '',
  };
}

const REQUIRED: (keyof FormState)[] = ['fleetNo', 'assetNo', 'serialNo', 'modelId', 'branchId', 'currentLocation'];
const LABELS: Record<keyof FormState, string> = {
  fleetNo: 'Fleet No.', assetNo: 'Asset No.', serialNo: 'Serial No.', modelId: 'Model', branchId: 'Branch',
  currentLocation: 'Current location', powerSource: 'Power source', manufactureYear: 'Year', hoursOperated: 'Hours operated',
  operationalStatus: 'Status', tpcExpiresOn: 'TPC expiry', tpcSupplier: 'TPC supplier', lastInspectionOn: 'Last inspection',
  nextInspectionOn: 'Next inspection', tpcId: 'TPC ID',
};
const orNull = (v: string) => (v.trim() === '' ? null : v.trim());

interface Props { open: boolean; onClose: () => void; machine?: Machine | null }

/** Creates or edits a machine through `/api/v1/machines`. A failed save keeps the dialog open with every entered value. */
export function MachineApiFormDialog({ open, onClose, machine }: Props) {
  const isEdit = !!machine;
  const models = useMachineModels();
  const branches = useApiBranches();
  const createMachine = useCreateMachine();
  const updateMachine = useUpdateMachine();
  const submission = useSubmission();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [rowVersion, setRowVersion] = useState(0);
  const [reloading, setReloading] = useState(false);
  const [certFile, setCertFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  // A file already uploaded and scanned is reused when a failed save is retried with the same file.
  const uploaded = useRef<{ file: File; id: string } | null>(null);
  const certInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    setForm(machine ? fromMachine(machine) : EMPTY);
    setRowVersion(machine?.rowVersion ?? 0);
    setError(null);
    setTouched(false);
    setCertFile(null);
    uploaded.current = null;
  }, [open, machine]);

  const set = (k: keyof FormState, v: string) => setForm((f) => ({ ...f, [k]: v }));
  // The certificate is optional, but once a TPC ID or a file is given, TPC ID, expiry date and file are all needed.
  const withCert = !isEdit && (form.tpcId.trim() !== '' || certFile !== null);
  const certMissing: string[] = withCert
    ? [!form.tpcId.trim() && 'TPC ID', !form.tpcExpiresOn && 'TPC expiry', !certFile && 'Certificate file'].filter((x): x is string => !!x)
    : [];
  const certFileError = certFile && !isLicenseMime(certFile.type) ? CERTIFICATE_FILE_ERROR : null;
  const missing = REQUIRED.filter((k) => !form[k].trim());
  const fieldErrors = error ? describeApiError(error).fieldErrors : {};
  const pending = createMachine.isPending || updateMachine.isPending || uploading;
  const initial = machine ? fromMachine(machine) : EMPTY;
  const dirty = certFile !== null || (Object.keys(initial) as (keyof FormState)[]).some((k) => form[k] !== initial[k]);

  const submit = async () => {
    setTouched(true);
    if (missing.length > 0 || certMissing.length > 0 || certFileError) return;
    setError(null);
    const body = {
      branchId: form.branchId, modelId: form.modelId, assetNo: form.assetNo.trim(), fleetNo: form.fleetNo.trim(),
      serialNo: form.serialNo.trim(), currentLocation: form.currentLocation.trim(),
      powerSource: orNull(form.powerSource),
      manufactureYear: form.manufactureYear.trim() ? Number(form.manufactureYear) : null,
      hoursOperated: form.hoursOperated.trim() ? form.hoursOperated.trim() : undefined,
      tpcExpiresOn: orNull(form.tpcExpiresOn), tpcSupplier: orNull(form.tpcSupplier),
      lastInspectionOn: orNull(form.lastInspectionOn), nextInspectionOn: orNull(form.nextInspectionOn),
    } satisfies Partial<MachineCreate>;
    try {
      if (isEdit && machine) {
        await updateMachine.mutateAsync({ id: machine.id, rowVersion, patch: body });
        toastSuccess('Machine updated');
      } else {
        let tpcCertificate: MachineCreate['tpcCertificate'];
        if (withCert && certFile) {
          setUploading(true);
          try {
            if (uploaded.current?.file !== certFile) uploaded.current = { file: certFile, id: await uploadCleanFile(certFile) };
          } finally {
            setUploading(false);
          }
          tpcCertificate = { tpcId: form.tpcId.trim(), expiresOn: form.tpcExpiresOn, fileId: uploaded.current.id };
        }
        await createMachine.mutateAsync({
          body: { ...body, operationalStatus: form.operationalStatus as MachineCreate['operationalStatus'], tpcCertificate },
          submissionId: submission.id(),
        });
        submission.renew();
        toastSuccess(tpcCertificate ? `Machine created with TPC certificate ${tpcCertificate.tpcId}` : 'Machine created');
      }
      onClose();
    } catch (err) {
      setError(err); // the form keeps what the user entered
    }
  };

  const reload = async () => {
    if (!machine) return;
    setReloading(true);
    try {
      const latest = await machinesApi.get(machine.id);
      setRowVersion(latest.rowVersion); // entered values stay as they are
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setReloading(false);
    }
  };

  useFormShortcuts({ open, dirty, onSubmit: () => { if (!pending) void submit(); } });
  const filled = (keys: (keyof FormState)[]) => keys.every((k) => form[k].trim() !== '');
  const stepError = (keys: (keyof FormState)[]) => keys.some((k) => !!fieldErrors[k] || (touched && REQUIRED.includes(k) && !form[k].trim()));
  const steps = [
    { id: 'mf-step-identification', title: 'Identification', done: filled(['fleetNo', 'assetNo', 'serialNo', 'modelId']), error: stepError(['fleetNo', 'assetNo', 'serialNo', 'modelId']) },
    { id: 'mf-step-location', title: 'Location and status', done: filled(['branchId', 'currentLocation']), error: stepError(['branchId', 'currentLocation']) },
    { id: 'mf-step-inspections', title: 'Inspections', optional: true, done: filled(['lastInspectionOn', 'nextInspectionOn']) },
    ...(!isEdit ? [{
      id: 'mf-step-tpc', title: 'Third party certificate (TPC)', optional: true,
      done: withCert && certMissing.length === 0 && !certFileError, error: (touched && certMissing.length > 0) || !!certFileError,
    }] : []),
  ];
  const errorOf = (k: keyof FormState) =>
    fieldErrors[k] || (touched && REQUIRED.includes(k) && !form[k].trim() ? `${LABELS[k]} is required` : null);

  const text = (k: keyof FormState, type = 'text', opts: { placeholder?: string; hint?: string } = {}) => (
    <FormField key={k} label={LABELS[k]} htmlFor={`mf-${k}`} required={REQUIRED.includes(k)} error={errorOf(k)} hint={opts.hint}>
      <Input
        id={`mf-${k}`} type={type} value={form[k]} placeholder={opts.placeholder}
        className={invalid(errorOf(k))} onChange={(e) => set(k, e.target.value)}
      />
    </FormField>
  );

  const select = (k: keyof FormState, children: React.ReactNode, hint?: string) => (
    <FormField label={LABELS[k]} htmlFor={`mf-${k}`} required={REQUIRED.includes(k)} error={errorOf(k)} hint={hint}>
      <select id={`mf-${k}`} className={`${SELECT_CLASS} ${invalid(errorOf(k))}`} value={form[k]} onChange={(e) => set(k, e.target.value)}>
        {children}
      </select>
    </FormField>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Machine' : 'Add Machine'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Update the details of this machine. Fields marked * are required.'
              : 'Register a machine in your fleet. Fields marked * are required; the TPC certificate can be added now or later.'}
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-6">
        <FormSteps steps={steps} />
        <div className="min-w-0 flex-1 space-y-4">
          {error != null && <ApiErrorNotice error={error} onReload={() => void reload()} reloading={reloading} />}

          <FormSection id="mf-step-identification" step={1} title="Identification" description="The numbers printed on the machine and its model." columns={3}>
            {text('fleetNo', 'text', { placeholder: 'e.g. FL-1024' })}
            {text('assetNo', 'text', { placeholder: 'e.g. AST-0091' })}
            {text('serialNo', 'text', { placeholder: 'Manufacturer serial' })}
            {select('modelId', (
              <>
                <option value="">Select a model</option>
                {(models.data ?? []).map((m) => <option key={m.id} value={m.id}>{m.make} {m.model}</option>)}
              </>
            ), models.isSuccess && models.data.length === 0 ? 'No models yet. Add them in the Models app first.' : undefined)}
            {select('powerSource', (
              <>
                <option value="">From model</option>
                {POWER_SOURCES.map((p) => <option key={p} value={p}>{p}</option>)}
              </>
            ))}
            {text('manufactureYear', 'number', { placeholder: 'e.g. 2021' })}
          </FormSection>

          <FormSection id="mf-step-location" step={2} title="Location and status" description="Where the machine is kept and whether it can be hired." columns={isEdit ? 3 : 2}>
            {select('branchId', (
              <>
                <option value="">Select a branch</option>
                {(branches.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </>
            ))}
            {text('currentLocation', 'text', { placeholder: 'Yard, site or bay' })}
            {text('hoursOperated', 'number', { placeholder: '0' })}
            {!isEdit && select('operationalStatus', CREATE_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>))}
            {isEdit && (
              <p className="text-xs text-muted-foreground sm:col-span-full">
                Allocated, On Hire and Transport are set by bookings and transport jobs; use the status action in the machine panel for manual overrides.
              </p>
            )}
          </FormSection>

          <FormSection id="mf-step-inspections" step={3} title="Inspections" description="Dates of the last and the next scheduled inspection." columns={2}>
            {text('lastInspectionOn', 'date')}
            {text('nextInspectionOn', 'date')}
            {isEdit && text('tpcExpiresOn', 'date')}
            {isEdit && text('tpcSupplier')}
          </FormSection>

          {!isEdit && (
            <div data-testid="tpc-certificate-fields">
              <FormSection
                id="mf-step-tpc" step={4} title="Third party certificate (TPC)" columns={3}
                description="Optional. Upload the certificate now, or later from the machine panel. It is listed with a download in the Fleet table."
                aside={<span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Optional</span>}
              >
                {text('tpcId', 'text', { placeholder: 'Certificate number' })}
                {text('tpcExpiresOn', 'date')}
                {text('tpcSupplier', 'text', { placeholder: 'Inspection company' })}
                <FormField label="Certificate file (PDF, PNG or JPEG)" htmlFor="mf-tpcFile" full error={certFileError}>
                  <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-input bg-muted/30 px-3 py-2.5">
                    <input
                      ref={certInput} id="mf-tpcFile" type="file" accept={LICENSE_MIME.join(',')}
                      className="block min-w-0 flex-1 text-sm file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primary hover:file:bg-primary/15"
                      onChange={(e) => setCertFile(e.target.files?.[0] ?? null)}
                    />
                    {certFile && (
                      <button
                        type="button" className="text-xs font-medium text-primary hover:underline"
                        onClick={() => { setCertFile(null); if (certInput.current) certInput.current.value = ''; }}
                      >
                        Remove file
                      </button>
                    )}
                  </div>
                </FormField>
                {touched && certMissing.length > 0 && (
                  <p role="alert" className="text-xs font-medium text-rose-600 sm:col-span-full">To save the certificate, also enter: {certMissing.join(', ')}</p>
                )}
                {Object.entries(fieldErrors).filter(([k]) => k.startsWith('tpcCertificate')).map(([k, v]) => (
                  <p key={k} className="text-xs text-rose-600 sm:col-span-full">{v}</p>
                ))}
              </FormSection>
            </div>
          )}
        </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={() => void submit()}>
            {uploading ? 'Uploading certificate...' : pending ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Machine'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
