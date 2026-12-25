import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { FormField, FormSection } from '@/components/common/FormLayout';
import { SELECT_CLASS, invalid } from '@/components/common/formClasses';
import { LoadingState } from '@/components/common/EmptyState';
import { ApiErrorNotice, ApiSessionGate, errorText } from '@/components/common/ApiStatus';
import {
  useApiBranches, useArchiveApiBranch, useCreateApiBranch, useSubmission, useUpdateApiBranch,
} from '@/hooks/useApiResources';
import { useSessionStore } from '@/services/api/session';
import { COUNTRIES } from '@/constants/companyProfile';
import { toastError, toastSuccess } from '@/lib/toast-helper';
import { confirmAction } from '@/lib/confirm';
import type { BranchDto } from '@/types/api';
import { Archive, Building2, Pencil, Plus, RotateCcw } from 'lucide-react';

const countryName = (code: string) => COUNTRIES.find((c) => c.code === code)?.name ?? code;

/** Branches plugin: the company's branches on the server. They feed every Branch dropdown (customers, fleet, ...). */
export function BranchesPage() {
  return (
    <ApiSessionGate>
      <BranchesScreen />
    </ApiSessionGate>
  );
}

function BranchesScreen() {
  const branches = useApiBranches();
  const archive = useArchiveApiBranch();
  const update = useUpdateApiBranch();
  const canManage = useSessionStore((s) => s.session?.permissions.includes('settings.manage') ?? false);
  const [dialog, setDialog] = useState<{ open: boolean; branch: BranchDto | null }>({ open: false, branch: null });

  const setActive = async (b: BranchDto, active: boolean) => {
    if (!active && !(await confirmAction({
      title: `Archive ${b.name}?`, tone: 'danger', confirmLabel: 'Archive branch',
      description: 'It is hidden from the Branch dropdowns (customers, fleet). Nothing is deleted, and you can reactivate it later.',
    }))) return;
    const done = { onSuccess: () => toastSuccess(active ? `${b.name} reactivated` : `${b.name} archived`), onError: (err: unknown) => toastError(errorText(err)) };
    if (active) update.mutate({ id: b.id, rowVersion: b.rowVersion, patch: { active: true } }, done);
    else archive.mutate({ id: b.id, rowVersion: b.rowVersion }, done);
  };

  const columns: Column<BranchDto>[] = [
    {
      key: 'name', header: 'Branch', sortable: true,
      render: (b) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary"><Building2 className="h-4 w-4" /></div>
          <span className="font-medium text-foreground">{b.name}</span>
        </div>
      ),
    },
    { key: 'code', header: 'Code', sortable: true, render: (b) => <span className="font-mono text-xs text-muted-foreground">{b.code}</span> },
    { key: 'city', header: 'City', sortable: true },
    { key: 'countryCode', header: 'Country', sortable: true, render: (b) => <span className="text-muted-foreground">{countryName(b.countryCode)}</span> },
    { key: 'phone', header: 'Phone', render: (b) => <span className="text-xs tabular-nums text-muted-foreground">{b.phone || '—'}</span> },
    {
      key: 'active', header: 'Status',
      render: (b) => b.active ? <Badge variant="outline" className="border-emerald-200 text-emerald-700">Active</Badge> : <Badge variant="outline">Archived</Badge>,
    },
    ...(canManage ? [{
      key: 'actions', header: '',
      render: (b: BranchDto) => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="ghost" size="sm" aria-label={`Edit ${b.name}`} onClick={(e) => { e.stopPropagation(); setDialog({ open: true, branch: b }); }}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="sm" aria-label={b.active ? `Archive ${b.name}` : `Reactivate ${b.name}`}
            onClick={(e) => { e.stopPropagation(); void setActive(b, !b.active); }}>
            {b.active ? <Archive className="h-3.5 w-3.5 text-rose-600" /> : <RotateCcw className="h-3.5 w-3.5" />}
          </Button>
        </div>
      ),
    } as Column<BranchDto>] : []),
  ];

  const list = branches.data ?? [];
  const activeCount = list.filter((b) => b.active).length;
  return (
    <div className="space-y-5">
      <PageHeader
        title="Branches"
        description={`${activeCount} active branch${activeCount === 1 ? '' : 'es'}. They appear in the Branch dropdowns (customers, fleet).`}
        actions={canManage ? <Button size="sm" onClick={() => setDialog({ open: true, branch: null })}><Plus className="mr-1.5 h-4 w-4" /> Add Branch</Button> : undefined}
      />
      {branches.isError && <ApiErrorNotice error={branches.error} onRetry={() => void branches.refetch()} />}
      {branches.isLoading ? <LoadingState /> : (
        <DataTable
          columns={columns}
          data={list}
          searchable
          searchPlaceholder="Search branches..."
          searchKeys={['name', 'code', 'city']}
          rowKey={(b) => b.id}
          pageSize={12}
          emptyMessage="No branches yet. Click 'Add Branch' to create one."
        />
      )}
      <BranchDialog open={dialog.open} branch={dialog.branch} onClose={() => setDialog({ open: false, branch: null })} />
    </div>
  );
}

interface BranchForm { name: string; code: string; city: string; countryCode: string; address: string; phone: string }
const EMPTY: BranchForm = { name: '', code: '', city: '', countryCode: 'AE', address: '', phone: '' };

function BranchDialog({ open, branch, onClose }: { open: boolean; branch: BranchDto | null; onClose: () => void }) {
  const create = useCreateApiBranch();
  const update = useUpdateApiBranch();
  const submission = useSubmission();
  const [form, setForm] = useState<BranchForm>(EMPTY);
  const [error, setError] = useState<unknown>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setTouched(false);
    setForm(branch ? {
      name: branch.name, code: branch.code, city: branch.city, countryCode: branch.countryCode, address: branch.address, phone: branch.phone ?? '',
    } : EMPTY);
  }, [open, branch]);

  const set = (k: keyof BranchForm, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const missing = (['name', 'code', 'city', 'address'] as const).filter((k) => form[k].trim() === '');
  const pending = create.isPending || update.isPending;

  const save = async () => {
    setTouched(true);
    if (missing.length > 0) return;
    setError(null);
    const body = {
      name: form.name.trim(), code: form.code.trim().toUpperCase(), city: form.city.trim(), countryCode: form.countryCode,
      address: form.address.trim(), phone: form.phone.trim() || null,
    };
    try {
      if (branch) {
        await update.mutateAsync({ id: branch.id, rowVersion: branch.rowVersion, patch: body });
        toastSuccess('Branch updated');
      } else {
        await create.mutateAsync({ body: { ...body, timezone: 'Asia/Dubai' }, submissionId: submission.id() });
        submission.renew();
        toastSuccess('Branch added');
      }
      onClose();
    } catch (err) {
      setError(err);
    }
  };

  const field = (k: keyof BranchForm, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, required = true, full = false) => {
    const err = touched && required && form[k].trim() === '' ? `${label} is required` : null;
    return (
      <FormField label={label} htmlFor={`br-${k}`} required={required} error={err} full={full}>
        <Input id={`br-${k}`} value={form[k]} className={invalid(err)} onChange={(e) => set(k, e.target.value)} {...props} />
      </FormField>
    );
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{branch ? 'Edit Branch' : 'Add Branch'}</DialogTitle>
          <DialogDescription>Branches are shown in the Branch dropdowns across the app.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {error != null && <ApiErrorNotice error={error} />}
          <FormSection step={1} title="Branch details" description="The name and short code used to identify this branch.">
            {field('name', 'Branch name', { placeholder: 'XYZ Dubai Yard' }, true, true)}
            {field('code', 'Code', { placeholder: 'DXB', maxLength: 20 })}
            <FormField label="Country" htmlFor="br-countryCode" required>
              <select id="br-countryCode" value={form.countryCode} onChange={(e) => set('countryCode', e.target.value)} className={SELECT_CLASS}>
                {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            </FormField>
          </FormSection>
          <FormSection step={2} title="Location and contact" description="Where the branch is and how to reach it.">
            {field('city', 'City', { placeholder: 'Dubai' })}
            {field('phone', 'Phone', { type: 'tel', placeholder: '+971 4 000 0000' }, false)}
            {field('address', 'Address', { placeholder: 'Plot / street, area' }, true, true)}
          </FormSection>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={() => void save()}>{pending ? 'Saving…' : branch ? 'Update' : 'Add Branch'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
