import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Form, FormField as RhfField } from '@/components/ui/form';
import { FormField, FormSection } from '@/components/common/FormLayout';
import { invalid } from '@/components/common/formClasses';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCreateWorkshopJob, useMachines, useTechnicians } from '@/hooks/useQueries';
import { toastSuccess, toastError } from '@/lib/toast-helper';

const jobSchema = z.object({
  machineId: z.string().min(1, 'Machine is required'),
  description: z.string().min(10, 'Description must be at least 10 characters'),
  priority: z.enum(['Low', 'Medium', 'High', 'Critical']),
  estimatedHours: z.coerce.number().positive('Estimated hours must be positive'),
  technicianId: z.string().optional(),
  scheduledDate: z.string().min(1, 'Scheduled date is required'),
});

type JobFormData = z.infer<typeof jobSchema>;

interface CreateJobDialogProps {
  open: boolean;
  onClose: () => void;
}

export function CreateJobDialog({ open, onClose }: CreateJobDialogProps) {
  const { data: machines } = useMachines();
  const { data: technicians } = useTechnicians();
  const createMutation = useCreateWorkshopJob();

  const form = useForm<JobFormData>({
    resolver: zodResolver(jobSchema),
    defaultValues: {
      priority: 'Medium',
      estimatedHours: 8,
    },
  });

  const onSubmit = async (data: JobFormData) => {
    try {
      await createMutation.mutateAsync(data as any);
      toastSuccess('Workshop job created successfully');
      form.reset();
      onClose();
    } catch (error) {
      toastError('Failed to create workshop job');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create Workshop Job</DialogTitle>
          <DialogDescription>
            Schedule a new repair or maintenance job. Fields marked * are required.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormSection step={1} title="Machine and work" description="The machine to repair and what needs to be done." columns={1}>
              <RhfField control={form.control} name="machineId" render={({ field, fieldState }) => (
                <FormField label="Machine" htmlFor="job-machine" required error={fieldState.error?.message}>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <SelectTrigger id="job-machine" className={invalid(fieldState.error)}><SelectValue placeholder="Select machine" /></SelectTrigger>
                    <SelectContent>
                      {machines?.map(m => (
                        <SelectItem key={m.id} value={m.id}>{m.assetNumber} - {m.make} {m.model}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              )} />

              <RhfField control={form.control} name="description" render={({ field, fieldState }) => (
                <FormField label="Job Description" htmlFor="job-description" required error={fieldState.error?.message}>
                  <Textarea
                    id="job-description"
                    placeholder="Detailed description of work required (minimum 10 characters)"
                    rows={4}
                    className={invalid(fieldState.error)}
                    {...field}
                  />
                </FormField>
              )} />
            </FormSection>

            <FormSection step={2} title="Planning" description="How urgent the job is, how long it takes and when it starts." columns={2}>
              <RhfField control={form.control} name="priority" render={({ field, fieldState }) => (
                <FormField label="Priority" htmlFor="job-priority" required error={fieldState.error?.message}>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <SelectTrigger id="job-priority"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {['Low', 'Medium', 'High', 'Critical'].map(p => (
                        <SelectItem key={p} value={p}>{p}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              )} />

              <RhfField control={form.control} name="estimatedHours" render={({ field, fieldState }) => (
                <FormField label="Estimated Hours" htmlFor="job-hours" required error={fieldState.error?.message} hint="In steps of 0.5 hours.">
                  <Input id="job-hours" type="number" step="0.5" placeholder="e.g. 8" className={invalid(fieldState.error)} {...field} />
                </FormField>
              )} />

              <RhfField control={form.control} name="scheduledDate" render={({ field, fieldState }) => (
                <FormField label="Scheduled Date" htmlFor="job-date" required error={fieldState.error?.message}>
                  <Input id="job-date" type="date" className={invalid(fieldState.error)} {...field} />
                </FormField>
              )} />

              <RhfField control={form.control} name="technicianId" render={({ field, fieldState }) => (
                <FormField label="Assign Technician (Optional)" htmlFor="job-technician" error={fieldState.error?.message}
                  hint="Can also be assigned later.">
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <SelectTrigger id="job-technician"><SelectValue placeholder="Select technician" /></SelectTrigger>
                    <SelectContent>
                      {technicians?.map(t => (
                        <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              )} />
            </FormSection>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Creating...' : 'Create Job'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
