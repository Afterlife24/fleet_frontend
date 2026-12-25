import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Form, FormField as RhfField } from '@/components/ui/form';
import { FormField } from '@/components/common/FormLayout';
import { invalid } from '@/components/common/formClasses';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAssignTechnician, useTechnicians } from '@/hooks/useQueries';
import { toastSuccess, toastError } from '@/lib/toast-helper';
import { WorkshopJob } from '@/types';

const assignSchema = z.object({
  technicianId: z.string().min(1, 'Technician is required'),
  bayId: z.string().optional(),
});

type AssignFormData = z.infer<typeof assignSchema>;

interface AssignTechnicianDialogProps {
  open: boolean;
  onClose: () => void;
  job: WorkshopJob | null;
}

export function AssignTechnicianDialog({ open, onClose, job }: AssignTechnicianDialogProps) {
  const { data: technicians } = useTechnicians();
  const assignMutation = useAssignTechnician();

  const form = useForm<AssignFormData>({
    resolver: zodResolver(assignSchema),
    defaultValues: {
      technicianId: (job as any)?.assignedTo || (job as any)?.technicianId || '',
      bayId: (job as any)?.bayId || '',
    },
  });

  const onSubmit = async (data: AssignFormData) => {
    if (!job) return;
    try {
      await assignMutation.mutateAsync({ 
        jobId: job.id, 
        technicianId: data.technicianId,
        ...(data.bayId && { bayId: data.bayId })
      } as any);
      toastSuccess('Technician assigned successfully');
      form.reset();
      onClose();
    } catch (error) {
      toastError('Failed to assign technician');
    }
  };

  const bays = ['Bay 1', 'Bay 2', 'Bay 3', 'Bay 4', 'Bay 5', 'Bay 6'];

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Assign Technician</DialogTitle>
          <DialogDescription>
            Assign or reassign technician for {(job as any)?.jobNumber || job?.reference || 'this job'}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <RhfField control={form.control} name="technicianId" render={({ field, fieldState }) => (
              <FormField label="Technician" htmlFor="assign-technician" required error={fieldState.error?.message}
                hint="The technician who will carry out the work.">
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <SelectTrigger id="assign-technician" className={invalid(fieldState.error)}><SelectValue placeholder="Select technician" /></SelectTrigger>
                  <SelectContent>
                    {technicians?.map(t => (
                      <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            )} />
            <RhfField control={form.control} name="bayId" render={({ field, fieldState }) => (
              <FormField label="Bay (Optional)" htmlFor="assign-bay" error={fieldState.error?.message}
                hint="Leave empty if the bay is not decided yet.">
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <SelectTrigger id="assign-bay"><SelectValue placeholder="Select bay" /></SelectTrigger>
                  <SelectContent>
                    {bays.map(bay => (
                      <SelectItem key={bay} value={bay}>{bay}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            )} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
              <Button type="submit" disabled={assignMutation.isPending}>
                {assignMutation.isPending ? 'Assigning...' : 'Assign'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
