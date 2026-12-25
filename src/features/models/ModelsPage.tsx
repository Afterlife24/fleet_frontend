import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { DataTable, type Column, type QuickFilter } from '@/components/tables/DataTable';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { FormField, FormSection } from '@/components/common/FormLayout';
import { SELECT_CLASS, invalid as invalidClass } from '@/components/common/formClasses';
import { LoadingState } from '@/components/common/EmptyState';
import { ApiErrorNotice, ApiSessionGate } from '@/components/common/ApiStatus';
import {
  useCreateMachineModel, useMachineModels, useSubmission, useUpdateMachineModel,
} from '@/hooks/useApiResources';
import { useSessionStore } from '@/services/api/session';
import { toastSuccess } from '@/lib/toast-helper';
import type { MachineModelDto } from '@/types/api';
import { Boxes, Pencil, Plus } from 'lucide-react';

const MODEL_CATEGORIES = ['Scissor Lift', 'Boom Lift', 'Telehandler', 'Forklift', 'Crane', 'Generator', 'Compressor', 'Other'] as const;
const POWER_SOURCES = ['Electric', 'Diesel', 'Hybrid', 'Bi-energy', 'LPG'] as const;

const num = (v: string | null) => (v === null ? '—' : String(Number(v)));

/**
 * Models plugin: the company's machine models (make, model, specs). The Fleet form's Model dropdown lists only these.
 * Models are never deleted, because machines refer to them.
 */
export function ModelsPage() {
  return (
    <ApiSessionGate>
      <ModelsScreen />
    </ApiSessionGate>
  );
}

function ModelsScreen() {
  const models = useMachineModels();
  const canManage = useSessionStore((s) => s.session?.permissions.includes('machines.write') ?? false);
  const [dialog, setDialog] = useState<{ open: boolean; model: MachineModelDto | null }>({ open: false, model: null });
  // Chips for the three categories with the most models (only when there is more than one category).
  const categoryFilters = useMemo<QuickFilter<MachineModelDto>[]>(() => {
    const counts = new Map<string, number>();
    for (const m of models.data ?? []) if (m.category) counts.set(m.category, (counts.get(m.category) ?? 0) + 1);
    if (counts.size < 2) return [];
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 3)
      .map(([cat]) => ({ label: cat, test: (m) => m.category === cat }));
  }, [models.data]);

  const columns: Column<MachineModelDto>[] = [
    {
      key: 'model', header: 'Model', sortable: true,
      render: (m) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary"><Boxes className="h-4 w-4" /></div>
          <div>
            <div className="font-medium text-foreground">{m.make} {m.model}</div>
            <div className="text-xs text-muted-foreground">{m.category}</div>
          </div>
        </div>
      ),
    },
    { key: 'make', header: 'Make', sortable: true },
    { key: 'category', header: 'Category', sortable: true },
    { key: 'powerSource', header: 'Power', render: (m) => <span className="text-muted-foreground">{m.powerSource || '—'}</span> },
    { key: 'platformHeightM', header: 'Platform (m)', render: (m) => <span className="tabular-nums">{num(m.platformHeightM)}</span> },
    { key: 'workingHeightM', header: 'Working (m)', render: (m) => <span className="tabular-nums">{num(m.workingHeightM)}</span> },
    { key: 'capacityKg', header: 'Capacity (kg)', render: (m) => <span className="tabular-nums">{num(m.capacityKg)}</span> },
    ...(canManage ? [{
      key: 'actions', header: '',
      render: (m: MachineModelDto) => (
        <div className="flex justify-end">
          <Button variant="ghost" size="sm" aria-label={`Edit ${m.make} ${m.model}`} onClick={(e) => { e.stopPropagation(); setDialog({ open: true, model: m }); }}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    } as Column<MachineModelDto>] : []),
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Models"
        description={`${models.data?.length ?? 0} model${(models.data?.length ?? 0) === 1 ? '' : 's'}. The Fleet form's Model dropdown lists only these.`}
        actions={canManage ? <Button size="sm" onClick={() => setDialog({ open: true, model: null })}><Plus className="mr-1.5 h-4 w-4" /> Add Model</Button> : undefined}
      />
      {models.isError && <ApiErrorNotice error={models.error} onRetry={() => void models.refetch()} />}
      {models.isLoading ? <LoadingState /> : (
        <DataTable
          columns={columns}
          data={models.data ?? []}
          searchable
          searchPlaceholder="Search models..."
          searchKeys={['make', 'model', 'category']}
          rowKey={(m) => m.id}
          quickFilters={categoryFilters}
          pageSize={12}
          emptyMessage="No models yet. Click 'Add Model' to create one."
        />
      )}
      <ModelDialog open={dialog.open} model={dialog.model} onClose={() => setDialog({ open: false, model: null })} />
    </div>
  );
}

interface ModelForm {
  make: string; model: string; category: string; powerSource: string; platformHeightM: string; workingHeightM: string; capacityKg: string;
}
const EMPTY: ModelForm = { make: '', model: '', category: 'Scissor Lift', powerSource: '', platformHeightM: '', workingHeightM: '', capacityKg: '' };
const formOf = (m: MachineModelDto): ModelForm => ({
  make: m.make, model: m.model, category: m.category, powerSource: m.powerSource ?? '',
  platformHeightM: m.platformHeightM === null ? '' : String(Number(m.platformHeightM)),
  workingHeightM: m.workingHeightM === null ? '' : String(Number(m.workingHeightM)),
  capacityKg: m.capacityKg === null ? '' : String(Number(m.capacityKg)),
});

/** A blank number is "not set"; anything else must be a number of 0 or more. */
const numberProblem = (v: string) => (v.trim() === '' || (Number.isFinite(Number(v)) && Number(v) >= 0) ? null : 'Enter 0 or more');
const toNumber = (v: string) => (v.trim() === '' ? null : v.trim());

function ModelDialog({ open, model, onClose }: { open: boolean; model: MachineModelDto | null; onClose: () => void }) {
  const create = useCreateMachineModel();
  const update = useUpdateMachineModel();
  const submission = useSubmission();
  const [form, setForm] = useState<ModelForm>(EMPTY);
  const [error, setError] = useState<unknown>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setTouched(false);
    setForm(model ? formOf(model) : EMPTY);
  }, [open, model]);

  const set = (k: keyof ModelForm, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const invalid = !form.make.trim() || !form.model.trim() || !form.category.trim()
    || [form.platformHeightM, form.workingHeightM, form.capacityKg].some((v) => numberProblem(v) !== null);
  const pending = create.isPending || update.isPending;

  const save = async () => {
    setTouched(true);
    if (invalid) return;
    setError(null);
    const body = {
      make: form.make.trim(), model: form.model.trim(), category: form.category.trim(), powerSource: form.powerSource || null,
      platformHeightM: toNumber(form.platformHeightM), workingHeightM: toNumber(form.workingHeightM), capacityKg: toNumber(form.capacityKg),
    };
    try {
      if (model) {
        await update.mutateAsync({ id: model.id, rowVersion: model.rowVersion, patch: body });
        toastSuccess('Model updated');
      } else {
        await create.mutateAsync({ body, submissionId: submission.id() });
        submission.renew();
        toastSuccess('Model added');
      }
      onClose();
    } catch (err) {
      setError(err);
    }
  };

  const required = (k: 'make' | 'model', label: string, placeholder: string) => {
    const err = touched && !form[k].trim() ? `${label} is required` : null;
    return (
      <FormField label={label} htmlFor={`md-${k}`} required error={err}>
        <Input id={`md-${k}`} value={form[k]} className={invalidClass(err)} onChange={(e) => set(k, e.target.value)} placeholder={placeholder} />
      </FormField>
    );
  };
  const numeric = (k: 'platformHeightM' | 'workingHeightM' | 'capacityKg', label: string, placeholder: string) => (
    <FormField label={label} htmlFor={`md-${k}`} error={numberProblem(form[k])}>
      <Input
        id={`md-${k}`} type="number" min={0} step="any" value={form[k]} placeholder={placeholder}
        className={invalidClass(numberProblem(form[k]))} onChange={(e) => set(k, e.target.value)}
      />
    </FormField>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{model ? 'Edit Model' : 'Add Model'}</DialogTitle>
          <DialogDescription>Models appear in the Model dropdown when adding a machine to the fleet.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {error != null && <ApiErrorNotice error={error} />}
          <FormSection step={1} title="Identification" description="The manufacturer, model name and type of machine.">
            {required('make', 'Make', 'e.g. JLG')}
            {required('model', 'Model', 'e.g. 1930ES')}
            <FormField label="Category" htmlFor="md-category" required>
              <select id="md-category" value={form.category} onChange={(e) => set('category', e.target.value)} className={SELECT_CLASS}>
                {!MODEL_CATEGORIES.includes(form.category as (typeof MODEL_CATEGORIES)[number]) && form.category && <option value={form.category}>{form.category}</option>}
                {MODEL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </FormField>
            <FormField label="Power source" htmlFor="md-powerSource">
              <select id="md-powerSource" value={form.powerSource} onChange={(e) => set('powerSource', e.target.value)} className={SELECT_CLASS}>
                <option value="">—</option>
                {!POWER_SOURCES.includes(form.powerSource as (typeof POWER_SOURCES)[number]) && form.powerSource && <option value={form.powerSource}>{form.powerSource}</option>}
                {POWER_SOURCES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </FormField>
          </FormSection>
          <FormSection
            step={2} title="Specifications" columns={3}
            description="Optional. Leave a value blank if it does not apply."
            aside={<span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Optional</span>}
          >
            {numeric('platformHeightM', 'Platform height (m)', 'e.g. 5.8')}
            {numeric('workingHeightM', 'Working height (m)', 'e.g. 7.8')}
            {numeric('capacityKg', 'Capacity (kg)', 'e.g. 230')}
          </FormSection>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={() => void save()}>{pending ? 'Saving…' : model ? 'Update' : 'Add Model'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
