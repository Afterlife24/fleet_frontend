import { useRef, useState } from 'react';
import { Controller, useForm, type FieldErrors, type Resolver } from 'react-hook-form';
import * as z from 'zod';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FormField, FormSection } from '@/components/common/FormLayout';
import { invalid } from '@/components/common/formClasses';
import { useFleetMachines, useSubmission } from '@/hooks/useApiResources';
import { useCreateTransportJobApi } from '@/hooks/api/useTransportApi';
import { ApiErrorNotice, describeApiError } from '@/components/common/ApiStatus';
import { toastSuccess } from '@/lib/toast-helper';
import { transportCreateFromForm } from '@/services/api/transportMappers';
import {
  TRANSPORT_SALES, TRANSPORT_SHIFTS, TRANSPORT_TYPES, SR_NO_MIN, SR_NO_MAX,
} from '@/services/transportCore';

// REF-13 Transport Schedule — exact 15 fields (4 header + 11 per job)
const transportJobSchema = z.object({
  // ── HEADER — 4 fields (REF-13) ───────────────────────────────
  plannerName:    z.string().min(1, 'Planner name required'),     // Planner Name
  date:           z.string().min(1, 'Date required'),             // Date
  shift:          z.enum(TRANSPORT_SHIFTS),                       // Shift
  transportTeam:  z.string().min(1, 'Transport team required'),   // Transport Team (e.g. MT 4 - RACHHPAL)

  // ── TRANSPORT RECORD — 11 fields (REF-13) ────────────────────
  srNo:      z.coerce.number({ message: 'Sr. No required' })      // Sr. No
               .int('Sr. No must be a whole number')
               .min(SR_NO_MIN, `Sr. No must be at least ${SR_NO_MIN}`)
               .max(SR_NO_MAX, `Sr. No must be at most ${SR_NO_MAX}`),
  fleet:     z.string().min(1, 'Fleet number required'),          // Fleet (fleet number(s))
  from:      z.string().min(1, 'Pickup location required'),       // From
  to:        z.string().min(1, 'Delivery destination required'),  // To
  transport: z.string().min(1, 'Transport vehicle required'),     // Transport (MT 4 [S], MT 4 [R])
  type:      z.enum(TRANSPORT_TYPES),                             // Type (D/T/O/T2)
  contact:   z.string().min(1, 'Contact required'),               // Contact (driver/site contact + phone)
  sales:     z.enum(TRANSPORT_SALES, { message: 'Sales code required' }), // Sales (rep code)
  client:    z.string().min(1, 'Client required'),                // Client
  time:      z.string().min(1, 'Time required'),                  // Time
  remarks:   z.string().optional(),                               // Remarks (TBC, Transfer, special)
});

type TransportJobFormData = z.infer<typeof transportJobSchema>;

// @hookform/resolvers 3.x cannot read zod 4 errors (it throws the raw ZodError), so the
// schema result is mapped to react-hook-form field errors here.
const transportResolver: Resolver<TransportJobFormData> = async (values) => {
  const parsed = transportJobSchema.safeParse(values);
  if (parsed.success) return { values: parsed.data, errors: {} };
  const errors: Record<string, { type: string; message: string }> = {};
  for (const issue of parsed.error.issues) {
    const name = String(issue.path[0] ?? '');
    if (name && !errors[name]) errors[name] = { type: issue.code, message: issue.message };
  }
  return { values: {}, errors: errors as FieldErrors<TransportJobFormData> };
};

const EMPTY_TEXT = {
  plannerName: '', transportTeam: '', fleet: '', from: '', to: '', transport: '', contact: '',
  client: '', time: '', remarks: '',
};
const freshDefaults = () => ({
  ...EMPTY_TEXT,
  date: new Date().toISOString().split('T')[0],
  shift: 'Morning' as const,
  type: 'D' as const,
  srNo: 1,
});

interface TransportJobDialogProps {
  open: boolean;
  onClose: () => void;
}

// REF-13: Transport teams/vehicles
const transportTeams = [
  'MT 1', 'MT 2', 'MT 3', 'MT 4', 'MT 5',
  'MT 4 [S]', 'MT 4 [R]',
  'AUH Truck #1', 'AUH Truck #2',
  'DXB Truck #1', 'DXB Truck #2', 'DXB Truck #3',
  'External',
];

export function TransportJobDialog({ open, onClose }: TransportJobDialogProps) {
  const { data: machines } = useFleetMachines();
  const createMutation = useCreateTransportJobApi();
  const submission = useSubmission();
  const [error, setError] = useState<unknown>(null);

  const form = useForm<TransportJobFormData>({
    resolver: transportResolver,
    defaultValues: freshDefaults() as Partial<TransportJobFormData>,
  });

  // Set synchronously on the first click so a second click cannot create a second job.
  const submitting = useRef(false);

  const onSubmit = async (data: TransportJobFormData) => {
    if (submitting.current) return;
    submitting.current = true;
    setError(null);
    try {
      // The Fleet field holds the machine id; the server stores the fleet number it has on file.
      const body = transportCreateFromForm({ ...data, remarks: data.remarks ?? '' }, data.fleet);
      await createMutation.mutateAsync({ body, submissionId: submission.id() });
      submission.renew();
      toastSuccess('Transport job created successfully');
      form.reset(freshDefaults() as Partial<TransportJobFormData>);
      onClose();
    } catch (err) {
      // Values stay in the form so the planner can correct and retry (the same submission id is reused).
      setError(err);
      const fieldMap: Record<string, keyof TransportJobFormData> = {
        plannerName: 'plannerName', scheduleDate: 'date', shift: 'shift', transportTeam: 'transportTeam',
        scheduleSerial: 'srNo', machineId: 'fleet', origin: 'from', destination: 'to', transportText: 'transport',
        typeCode: 'type', contactText: 'contact', salespersonCode: 'sales', clientText: 'client',
        scheduledAt: 'time', remarks: 'remarks',
      };
      for (const [name, message] of Object.entries(describeApiError(err).fieldErrors)) {
        const target = fieldMap[name];
        if (target) form.setError(target, { message });
      }
    } finally {
      submitting.current = false;
    }
  };
  const errors = form.formState.errors;
  // Labels keep the "Name*" text of REF-13; the * is shown in red like the other forms.
  const req = (label: string) => <>{label}<span className="ml-0.5 text-rose-500">*</span></>;
  const text = (
    name: keyof TransportJobFormData, label: string,
    opts: { type?: string; placeholder?: string; min?: number; className?: string } = {},
  ) => (
    <FormField label={req(label)} htmlFor={`tj-${name}`} error={errors[name]?.message} className={opts.className}>
      <Input
        id={`tj-${name}`} type={opts.type ?? 'text'} placeholder={opts.placeholder} min={opts.min}
        className={invalid(errors[name])} {...form.register(name)}
      />
    </FormField>
  );
  const select = (
    name: 'shift' | 'fleet' | 'transport' | 'type' | 'sales', label: string,
    items: { value: string; label: React.ReactNode }[], placeholder?: string, className?: string,
  ) => (
    <FormField label={req(label)} htmlFor={`tj-${name}`} error={errors[name]?.message} className={className}>
      <Controller control={form.control} name={name} render={({ field }) => (
        <Select onValueChange={field.onChange} defaultValue={field.value as string | undefined}>
          <SelectTrigger id={`tj-${name}`} className={invalid(errors[name])}><SelectValue placeholder={placeholder} /></SelectTrigger>
          <SelectContent>{items.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent>
        </Select>
      )} />
    </FormField>
  );

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Transport Schedule (REF-13)</DialogTitle>
          <DialogDescription>
            4 header fields + 11 job fields — Planner · Date · Shift · Transport Team · Fleet · From · To · Transport · Type · Contact · Sales · Client · Time · Remarks
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {/* ── HEADER — 4 fields (REF-13) ── */}
          <FormSection step={1} title="Schedule Header" description="Who planned the schedule, for which day and shift, and the team running it." columns={2}>
            {text('plannerName', 'Planner Name', { placeholder: 'e.g. Prashanth' })}
            {text('date', 'Date', { type: 'date' })}
            {select('shift', 'Shift', [{ value: 'Morning', label: 'Morning' }, { value: 'Evening', label: 'Evening' }])}
            {text('transportTeam', 'Transport Team', { placeholder: 'e.g. MT 4 - RACHHPAL' })}
          </FormSection>

          {/* ── TRANSPORT RECORD — 11 fields (REF-13) ── */}
          <FormSection step={2} title="Machine and route" description="The machine to move, where from and to, the vehicle and the job type." columns={3}>
            {text('srNo', 'Sr. No', { type: 'number', min: 1, placeholder: '1' })}
            {select(
              'fleet', 'Fleet (Fleet No.)',
              (machines ?? []).map((m) => ({ value: m.id, label: <>{m.fleetNo || m.assetNumber} — {m.make} {m.model}</> })),
              'Select fleet number', 'sm:col-span-2',
            )}
            {text('from', 'From', { placeholder: 'e.g. AUH Yard' })}
            {text('to', 'To', { placeholder: 'e.g. JiuJitsu Arena' })}
            {select('transport', 'Transport', transportTeams.map((t) => ({ value: t, label: t })), 'e.g. MT 4 [S]')}
            {select('type', 'Type', [
              { value: 'D', label: 'D — Delivery' },
              { value: 'T', label: 'T — Transfer' },
              { value: 'O', label: 'O — Other' },
              { value: 'T2', label: 'T2 — Transfer 2' },
            ])}
          </FormSection>

          <FormSection step={3} title="Client and timing" description="The site contact, the sales rep, the client and when the truck is due." columns={2}>
            {text('contact', 'Contact', { placeholder: 'e.g. Mohammed / +971 50 123' })}
            {select('sales', 'Sales', TRANSPORT_SALES.map((r) => ({ value: r, label: r })), 'Rep code')}
            {text('client', 'Client', { placeholder: 'e.g. Katch Events' })}
            {text('time', 'Time', { type: 'time' })}
            {/* Remarks */}
            <FormField label="Remarks" htmlFor="tj-remarks" full error={errors.remarks?.message}>
              <Textarea id="tj-remarks" placeholder="e.g. TBC, Transfer, special instructions..." rows={2} {...form.register('remarks')} />
            </FormField>
          </FormSection>

          {error != null && <ApiErrorNotice error={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={createMutation.isPending || form.formState.isSubmitting}>
              {createMutation.isPending ? 'Creating...' : 'Create Transport Job'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
