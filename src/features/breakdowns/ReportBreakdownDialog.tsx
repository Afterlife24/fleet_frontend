import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FormField, FormSection } from '@/components/common/FormLayout';
import { invalid } from '@/components/common/formClasses';
import { useCreateBreakdown, useMachines, useTechnicians } from '@/hooks/useQueries';
import { toastSuccess, toastError } from '@/lib/toast-helper';
import { useAppStore } from '@/store/appStore';
import { useEffect } from 'react';

// REF-18 On-Site Breakdown Record — exact 10 fields
// + §9.2 additions: site contact name/phone, fault attribution
const breakdownSchema = z.object({
  // ── REF-18 BREAKDOWN INFORMATION (5 fields) ──────────────────
  client:           z.string().min(1, 'Client is required'),          // Client
  eqptNo:           z.string().min(1, 'Equipment number is required'), // EqptNo
  breakdownDetails: z.string().min(5, 'Breakdown details required'),  // BreakdownDetails
  bdReportedDate:   z.string().min(1, 'Reported date required'),      // BD_ReportedDate
  bdReportedTime:   z.string().min(1, 'Reported time required'),      // BD_ReportedTime

  // ── REF-18 SERVICE INFORMATION (3 fields) ────────────────────
  engineer:               z.string().optional(),                      // Engineer
  completionDate:         z.string().optional(),                      // CompletionDate
  engineerCompletionTime: z.string().optional(),                      // Engineer_CompletionTime

  // ── REF-18 TECHNICAL DETAILS (2 fields) ──────────────────────
  machineNotes:   z.string().optional(),                              // MachineNotes
  actualWorkDone: z.string().optional(),                              // ActualWorkDone

  // ── §9.2 ADDITIONAL OPERATIONAL FIELDS ───────────────────────
  // (Required per overview.md §9.2 — not on REF-18 but part of workflow)
  siteContactName:  z.string().optional(),
  siteContactPhone: z.string().optional(),
  severity:         z.enum(['Critical', 'High', 'Medium', 'Low']),

  // ── §9.3 FAULT ATTRIBUTION ────────────────────────────────────
  faultAttribution: z.enum([
    'JA Fault',
    'Customer-caused damage',
    'Operator error',
    'No fault found',
    'Warranty/OEM',
    'No access - client issue',
  ]).optional(),
});

type BreakdownFormData = z.infer<typeof breakdownSchema>;

interface ReportBreakdownDialogProps {
  open: boolean;
  onClose: () => void;
}

export function ReportBreakdownDialog({ open, onClose }: ReportBreakdownDialogProps) {
  const { data: machines } = useMachines();
  const { data: technicians } = useTechnicians();
  const createMutation = useCreateBreakdown();
  const { getActiveBookingForMachine, addBreakdown } = useAppStore();

  const form = useForm<BreakdownFormData>({
    resolver: zodResolver(breakdownSchema),
    defaultValues: {
      severity:       'Medium',
      bdReportedDate: new Date().toISOString().split('T')[0],
      bdReportedTime: new Date().toTimeString().slice(0, 5),
    },
  });

  // Watch eqptNo (machineId) to auto-fill client from active booking
  const watchedMachineId = form.watch('eqptNo');
  useEffect(() => {
    if (watchedMachineId) {
      const machine = machines?.find(m => m.id === watchedMachineId);
      const activeBooking = getActiveBookingForMachine(watchedMachineId);
      if (activeBooking) {
        form.setValue('client', activeBooking.customerName);
        form.setValue('siteContactName', (activeBooking as any).siteContactName || '');
        form.setValue('siteContactPhone', activeBooking.contactPhone || '');
      }
    }
  }, [watchedMachineId, machines, form, getActiveBookingForMachine]);

  const onSubmit = async (data: BreakdownFormData) => {
    try {
      const machine = machines?.find(m => m.id === data.eqptNo);
      const activeBooking = getActiveBookingForMachine(data.eqptNo);

      // Save breakdown with auto-linked booking
      const breakdownData = {
        ...data,
        machineId: data.eqptNo,
        bookingId: activeBooking?.id,
        bookingReference: activeBooking?.reference,
        customerName: activeBooking?.customerName || data.client,
        status: 'Open' as const,
      };

      const now = new Date().toISOString();
      addBreakdown({
        ...breakdownData,
        id: `bd-${Date.now()}`,
        reference: `BD-${String(Date.now()).slice(-4)}`,
        createdAt: now,
        updatedAt: now,
      } as any);

      await createMutation.mutateAsync(breakdownData);

      toastSuccess(
        activeBooking
          ? `Breakdown reported — linked to booking ${activeBooking.reference}`
          : 'Breakdown reported successfully'
      );
      form.reset();
      onClose();
    } catch (err) {
      console.error('Breakdown report error:', err);
      toastError('Failed to report breakdown');
    }
  };

  const errors = form.formState.errors;
  const optional = <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Optional</span>;
  const text = (
    name: keyof BreakdownFormData, label: string, opts: { required?: boolean; type?: string; placeholder?: string } = {},
  ) => (
    <FormField label={label} htmlFor={`bd-${name}`} required={opts.required} error={errors[name]?.message}>
      <Input
        id={`bd-${name}`} type={opts.type ?? 'text'} placeholder={opts.placeholder}
        className={invalid(errors[name])} {...form.register(name)}
      />
    </FormField>
  );
  const area = (
    name: 'breakdownDetails' | 'machineNotes' | 'actualWorkDone', label: string, placeholder: string, rows: number, required?: boolean,
  ) => (
    <FormField label={label} htmlFor={`bd-${name}`} required={required} full error={errors[name]?.message}>
      <Textarea id={`bd-${name}`} placeholder={placeholder} rows={rows} className={invalid(errors[name])} {...form.register(name)} />
    </FormField>
  );
  const select = (
    name: 'eqptNo' | 'engineer' | 'severity' | 'faultAttribution', label: string,
    items: { value: string; label: string }[], opts: { required?: boolean; placeholder?: string; full?: boolean } = {},
  ) => (
    <FormField label={label} htmlFor={`bd-${name}`} required={opts.required} full={opts.full} error={errors[name]?.message}>
      <Controller control={form.control} name={name} render={({ field }) => (
        <Select onValueChange={field.onChange} defaultValue={field.value}>
          <SelectTrigger id={`bd-${name}`} className={invalid(errors[name])}><SelectValue placeholder={opts.placeholder} /></SelectTrigger>
          <SelectContent>{items.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent>
        </Select>
      )} />
    </FormField>
  );

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>On-Site Breakdown Record (REF-18)</DialogTitle>
          <DialogDescription>
            10 fields: Client · EqptNo · BreakdownDetails · BD_ReportedDate · BD_ReportedTime ·
            Engineer · CompletionDate · Engineer_CompletionTime · MachineNotes · ActualWorkDone
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {/* ── BREAKDOWN INFORMATION (REF-18 — 5 fields) ── */}
          <FormSection step={1} title="Breakdown Information" description="The machine that broke down, at which client, what happened and when it was reported." columns={2}>
            {text('client', 'Client', { required: true, placeholder: 'Customer name' })}
            {select('eqptNo', 'EqptNo (Equipment No.)', (machines ?? []).map((m) => ({
              value: m.assetNumber, label: `${m.assetNumber} — ${m.make} ${m.model}`,
            })), { required: true, placeholder: 'Select machine' })}
            {area('breakdownDetails', 'BreakdownDetails', 'e.g. Charging Issues, Drive issues after elevation, Battery not charging...', 2, true)}
            {/* BD_ReportedDate + BD_ReportedTime — SEPARATE fields (REF-18) */}
            {text('bdReportedDate', 'BD_ReportedDate', { required: true, type: 'date' })}
            {text('bdReportedTime', 'BD_ReportedTime', { required: true, type: 'time' })}
          </FormSection>

          {/* ── SERVICE INFORMATION (REF-18 — 3 fields) ── */}
          <FormSection
            step={2} title="Service Information" description="The engineer assigned and when the repair was completed." columns={2} aside={optional}
          >
            {select('engineer', 'Engineer', (technicians ?? []).map((t) => ({ value: t.id, label: t.name })), { placeholder: 'Assign engineer', full: true })}
            {/* CompletionDate + Engineer_CompletionTime — SEPARATE fields (REF-18) */}
            {text('completionDate', 'CompletionDate', { type: 'date' })}
            {text('engineerCompletionTime', 'Engineer_CompletionTime', { type: 'time' })}
          </FormSection>

          {/* ── TECHNICAL DETAILS (REF-18 — 2 fields) ── */}
          <FormSection step={3} title="Technical Details" description="What was found on the machine and the work carried out." columns={1} aside={optional}>
            {area('machineNotes', 'MachineNotes', 'e.g. Charger, Wiring Issues, Limit Switch Issues, No Fault Found...', 2)}
            {area('actualWorkDone', 'ActualWorkDone', 'e.g. Replaced battery charger and verified all machine functions...', 3)}
          </FormSection>

          {/* ── §9.2 / §9.3 OPERATIONAL ADDITIONS ── */}
          <FormSection
            step={4} title="Operational Fields (§9.2 / §9.3)" columns={2}
            description="The site contact, how urgent the breakdown is and who is at fault."
          >
            {text('siteContactName', 'Site Contact Name', { placeholder: 'Contact at site' })}
            {text('siteContactPhone', 'Site Contact Phone', { type: 'tel', placeholder: '+971 50 123 4567' })}
            {select('severity', 'Severity', [
              { value: 'Critical', label: '🔴 Critical' },
              { value: 'High', label: '🟠 High' },
              { value: 'Medium', label: '🟡 Medium' },
              { value: 'Low', label: '🟢 Low' },
            ])}
            {select('faultAttribution', 'Fault Attribution (§9.3)', [
              { value: 'JA Fault', label: 'JA Fault (credit client)' },
              { value: 'Customer-caused damage', label: 'Customer-caused damage (charge)' },
              { value: 'Operator error', label: 'Operator error (charge)' },
              { value: 'No fault found', label: 'No fault found' },
              { value: 'Warranty/OEM', label: 'Warranty / OEM' },
              { value: 'No access - client issue', label: 'No access — client issue (excluded)' },
            ], { placeholder: 'Select' })}
          </FormSection>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Reporting...' : 'Submit Breakdown Record'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
