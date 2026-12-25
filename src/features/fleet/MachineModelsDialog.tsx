import { useState } from 'react';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LoadingState } from '@/components/common/EmptyState';
import { ApiErrorNotice, describeApiError } from '@/components/common/ApiStatus';
import { FormField, FormSection } from '@/components/common/FormLayout';
import { invalid } from '@/components/common/formClasses';
import {
  fetchMachineModel, useCreateMachineModel, useMachineModels, useSubmission, useUpdateMachineModel,
} from '@/hooks/useApiResources';
import type { MachineModelDto } from '@/types/api';
import { toastSuccess } from '@/lib/toast-helper';

interface ModelForm { make: string; model: string; category: string; powerSource: string; workingHeightM: string; capacityKg: string }
const EMPTY: ModelForm = { make: '', model: '', category: '', powerSource: '', workingHeightM: '', capacityKg: '' };
const orNull = (v: string) => (v.trim() === '' ? null : v.trim());

function formOf(m: MachineModelDto): ModelForm {
  return {
    make: m.make, model: m.model, category: m.category, powerSource: m.powerSource ?? '',
    workingHeightM: m.workingHeightM ?? '', capacityKg: m.capacityKg ?? '',
  };
}

/** Lists machine models and creates or edits them through `/api/v1/machine-models`. */
export function MachineModelsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const models = useMachineModels();
  const create = useCreateMachineModel();
  const update = useUpdateMachineModel();
  const submission = useSubmission();
  const [editing, setEditing] = useState<MachineModelDto | null>(null);
  const [form, setForm] = useState<ModelForm>(EMPTY);
  const [rowVersion, setRowVersion] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const [reloading, setReloading] = useState(false);

  const set = (k: keyof ModelForm, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const startNew = () => { setEditing(null); setForm(EMPTY); setError(null); };
  const startEdit = (m: MachineModelDto) => { setEditing(m); setForm(formOf(m)); setRowVersion(m.rowVersion); setError(null); };
  const valid = form.make.trim() && form.model.trim() && form.category.trim();
  const fieldErrors = error ? describeApiError(error).fieldErrors : {};

  const save = async () => {
    setError(null);
    const body = {
      make: form.make.trim(), model: form.model.trim(), category: form.category.trim(), powerSource: orNull(form.powerSource),
      workingHeightM: orNull(form.workingHeightM), capacityKg: orNull(form.capacityKg),
    };
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, rowVersion, patch: body });
        toastSuccess('Model updated');
      } else {
        await create.mutateAsync({ body, submissionId: submission.id() });
        submission.renew();
        toastSuccess('Model created');
      }
      startNew();
    } catch (err) {
      setError(err); // the form keeps what the user entered
    }
  };

  const reload = async () => {
    if (!editing) return;
    setReloading(true);
    try {
      setRowVersion((await fetchMachineModel(editing.id)).rowVersion);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setReloading(false);
    }
  };

  const field = (k: keyof ModelForm, label: string, required = false, placeholder?: string) => (
    <FormField key={k} label={label} htmlFor={`mm-${k}`} required={required} error={fieldErrors[k]}>
      <Input
        id={`mm-${k}`} value={form[k]} placeholder={placeholder} className={invalid(fieldErrors[k])}
        onChange={(e) => set(k, e.target.value)}
      />
    </FormField>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Machine models</DialogTitle>
          <DialogDescription>Pick a model to edit it, or fill in the form below to add a new one. Fields marked * are required.</DialogDescription>
        </DialogHeader>
        {models.isLoading && <LoadingState className="py-6" />}
        {models.isError && <ApiErrorNotice error={models.error} onRetry={() => void models.refetch()} />}
        {models.data && (
          <ul className="max-h-48 space-y-1 overflow-y-auto text-sm" data-testid="model-list">
            {models.data.length === 0 && <li className="text-muted-foreground">No models yet.</li>}
            {models.data.map((m) => (
              <li key={m.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-1.5">
                <span>{m.make} {m.model} <span className="text-xs text-muted-foreground">{m.category}</span></span>
                <Button size="sm" variant="outline" onClick={() => startEdit(m)}>Edit</Button>
              </li>
            ))}
          </ul>
        )}
        <div className="space-y-4">
          <p className="text-sm font-semibold text-foreground">{editing ? `Edit ${editing.make} ${editing.model}` : 'New model'}</p>
          {error != null && <ApiErrorNotice error={error} onReload={() => void reload()} reloading={reloading} />}
          <FormSection step={1} title="Identification" description="The manufacturer, model name and type of machine." columns={3}>
            {field('make', 'Make', true, 'e.g. JLG')}
            {field('model', 'Model', true, 'e.g. 1930ES')}
            {field('category', 'Category', true, 'e.g. Scissor Lift')}
          </FormSection>
          <FormSection
            step={2} title="Specifications" columns={3}
            description="Optional. Leave a value blank if it does not apply."
            aside={<span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Optional</span>}
          >
            {field('powerSource', 'Power source', false, 'e.g. Electric')}
            {field('workingHeightM', 'Working height (m)', false, 'e.g. 7.8')}
            {field('capacityKg', 'Capacity (kg)', false, 'e.g. 230')}
          </FormSection>
          <div className="flex justify-end gap-2">
            {editing && <Button variant="outline" onClick={startNew}>New model</Button>}
            <Button disabled={!valid || create.isPending || update.isPending} onClick={() => void save()}>
              {editing ? 'Save model' : 'Create model'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
