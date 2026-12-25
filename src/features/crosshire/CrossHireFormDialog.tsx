import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormField, FormSection } from '@/components/common/FormLayout';
import { invalid } from '@/components/common/formClasses';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCreateCrossHire, useBranches } from '@/hooks/useQueries';
import { toastSuccess, toastError } from '@/lib/toast-helper';
import { formatCurrency } from '@/utils/format';

const schema = z.object({
  // Machine
  category: z.string().min(1, 'Category is required'),
  make: z.string().min(1, 'Make is required'),
  model: z.string().min(1, 'Model is required'),
  description: z.string().min(1, 'Description is required'),
  quantity: z.coerce.number().int().positive('Qty must be at least 1'),
  // Supplier leg (rent IN)
  supplierName: z.string().min(1, 'Supplier is required'),
  supplierContact: z.string().optional(),
  supplierPhone: z.string().optional(),
  buyRate: z.coerce.number().min(0, 'Buy rate required'),
  supplierPO: z.string().optional(),
  // Client leg (rent OUT)
  customerName: z.string().min(1, 'Client is required'),
  customerContact: z.string().optional(),
  siteLocation: z.string().min(1, 'Site is required'),
  sellRate: z.coerce.number().min(0, 'Sell rate required'),
  clientLPO: z.string().optional(),
  // Commercial
  ratePeriod: z.enum(['Day', 'Week', 'Month']),
  branchId: z.string().min(1, 'Branch is required'),
  status: z.enum(['Enquiry', 'Confirmed', 'On Hire', 'Off Hire', 'Returned', 'Cancelled']),
  startDate: z.string().min(1, 'Start date required'),
  endDate: z.string().min(1, 'End date required'),
  salesRep: z.string().min(1, 'Sales rep required'),
  notes: z.string().optional(),
});

type FormData = z.infer<typeof schema>;

const CATEGORIES = ['Articulating Boom', 'Telescopic Boom', 'Scissor Lift', 'Telehandler', 'Vertical Mast', 'Trailer Mounted', 'Other'];

interface Props {
  open: boolean;
  onClose: () => void;
}

export function CrossHireFormDialog({ open, onClose }: Props) {
  const { data: branches } = useBranches();
  const createMutation = useCreateCrossHire();

  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      category: 'Articulating Boom',
      quantity: 1,
      ratePeriod: 'Month',
      status: 'Enquiry',
      buyRate: 0,
      sellRate: 0,
    },
  });

  const buyRate = form.watch('buyRate');
  const sellRate = form.watch('sellRate');
  const qty = form.watch('quantity') || 1;
  const period = form.watch('ratePeriod');
  const margin = (Number(sellRate) || 0) - (Number(buyRate) || 0);
  const marginPct = Number(sellRate) > 0 ? Math.round((margin / Number(sellRate)) * 100) : 0;

  const onSubmit = async (data: FormData) => {
    try {
      const branchName = branches?.find((b) => b.id === data.branchId)?.name ?? '';
      await createMutation.mutateAsync({ ...data, branchName } as any);
      toastSuccess('Cross hire created');
      form.reset();
      onClose();
    } catch {
      toastError('Failed to create cross hire');
    }
  };

  const errors = form.formState.errors;
  const text = (
    name: keyof FormData, label: string,
    opts: { required?: boolean; type?: string; placeholder?: string; full?: boolean; className?: string; step?: string; min?: number } = {},
  ) => (
    <FormField label={label} htmlFor={`ch-${name}`} required={opts.required} error={errors[name]?.message} full={opts.full} className={opts.className}>
      <Input
        id={`ch-${name}`} type={opts.type ?? 'text'} placeholder={opts.placeholder} step={opts.step} min={opts.min}
        className={invalid(errors[name])} {...form.register(name)}
      />
    </FormField>
  );
  const select = (
    name: 'category' | 'ratePeriod' | 'branchId' | 'status', label: string, items: { value: string; label: string }[], placeholder?: string,
  ) => (
    <FormField label={label} htmlFor={`ch-${name}`} required error={errors[name]?.message}>
      <Controller control={form.control} name={name} render={({ field }) => (
        <Select onValueChange={field.onChange} defaultValue={field.value}>
          <SelectTrigger id={`ch-${name}`} className={invalid(errors[name])}><SelectValue placeholder={placeholder} /></SelectTrigger>
          <SelectContent>{items.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent>
        </Select>
      )} />
    </FormField>
  );
  const asItems = (values: readonly string[]) => values.map((v) => ({ value: v, label: v }));

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New Cross Hire</DialogTitle>
          <DialogDescription>
            Rent a machine IN from a supplier and OUT to a client at a higher rate. Fields marked * are required.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <FormSection step={1} title="Equipment" description="The machine being cross hired and how many units." columns={3}>
            {select('category', 'Category', asItems(CATEGORIES))}
            {text('make', 'Make', { required: true, placeholder: 'JLG' })}
            {text('model', 'Model', { required: true, placeholder: '450AJ' })}
            {text('description', 'Description', { required: true, placeholder: '16m Diesel Articulating Boom', className: 'sm:col-span-2' })}
            {text('quantity', 'Quantity', { required: true, type: 'number', min: 1, placeholder: '1' })}
          </FormSection>

          <FormSection
            step={2} title="Rent IN — Supplier" description="The company the machine is hired from and what they charge." columns={3}
            className="border-l-4 border-l-sky-500"
          >
            {text('supplierName', 'Supplier', { required: true, placeholder: 'Rental Solutions LLC', className: 'sm:col-span-2' })}
            {text('supplierPO', 'Supplier PO', { placeholder: 'PO-SUP-0001' })}
            {text('supplierContact', 'Contact', { placeholder: 'Contact person' })}
            {text('supplierPhone', 'Phone', { type: 'tel', placeholder: '+971 ...' })}
            {text('buyRate', 'Buy Rate (AED)', { required: true, type: 'number', step: '0.01', placeholder: '0.00' })}
          </FormSection>

          <FormSection
            step={3} title="Rent OUT — Client" description="The client the machine goes to, the site and the rate you charge." columns={3}
            className="border-l-4 border-l-emerald-500"
          >
            {text('customerName', 'Client', { required: true, placeholder: 'Al Futtaim Construction', className: 'sm:col-span-2' })}
            {text('clientLPO', 'Client LPO', { placeholder: 'LPO-0001' })}
            {text('customerContact', 'Contact', { placeholder: 'Contact person' })}
            {text('siteLocation', 'Site Location', { required: true, placeholder: 'Dubai Hills, Dubai' })}
            {text('sellRate', 'Sell Rate (AED)', { required: true, type: 'number', step: '0.01', placeholder: '0.00' })}

            {/* Live margin preview */}
            <div className="flex flex-wrap items-center gap-4 rounded-lg border border-emerald-300/60 bg-emerald-50/50 px-4 py-3 text-sm sm:col-span-full dark:bg-background/60">
              <span className="text-muted-foreground">Margin / {period.toLowerCase()} / unit:</span>
              <span className={margin >= 0 ? 'font-semibold text-emerald-600 dark:text-emerald-400' : 'font-semibold text-rose-600 dark:text-rose-400'}>
                {formatCurrency(margin)} ({marginPct}%)
              </span>
              <span className="text-muted-foreground">·</span>
              <span className="text-muted-foreground">Total ({qty} unit{qty > 1 ? 's' : ''}):</span>
              <span className={margin >= 0 ? 'font-semibold text-emerald-600 dark:text-emerald-400' : 'font-semibold text-rose-600 dark:text-rose-400'}>
                {formatCurrency(margin * qty)}
              </span>
            </div>
          </FormSection>

          <FormSection step={4} title="Deal & Schedule" description="Rate period, owning branch, status, hire dates and the responsible sales rep." columns={3}>
            {select('ratePeriod', 'Rate Period', asItems(['Day', 'Week', 'Month']))}
            {select('branchId', 'Branch', (branches ?? []).map((b) => ({ value: b.id, label: b.name })), 'Select branch')}
            {select('status', 'Status', asItems(['Enquiry', 'Confirmed', 'On Hire', 'Off Hire', 'Returned', 'Cancelled']))}
            {text('startDate', 'Start Date', { required: true, type: 'date' })}
            {text('endDate', 'End Date', { required: true, type: 'date' })}
            {text('salesRep', 'Sales Rep', { required: true, placeholder: 'Rep name' })}
            <FormField label="Notes" htmlFor="ch-notes" full error={errors.notes?.message}>
              <Textarea id="ch-notes" rows={2} placeholder="Why cross-hired, special terms..." {...form.register('notes')} />
            </FormField>
          </FormSection>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Saving...' : 'Create Cross Hire'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
