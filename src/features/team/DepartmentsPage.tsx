import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, Network, Pencil, Plus, ShieldCheck, Users } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, LoadingState } from '@/components/common/EmptyState';
import { SlideOver } from '@/components/common/SlideOver';
import { FormField, FormSection } from '@/components/common/FormLayout';
import { invalid } from '@/components/common/formClasses';
import { ApiErrorNotice, ApiSessionGate, describeApiError, errorText } from '@/components/common/ApiStatus';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { APPS, getApp, withDependencies, type AppDef } from '@/constants/apps';
import { useArchiveDepartment, useCreateDepartment, useDepartments, useUpdateDepartment } from '@/hooks/api/useTeamApi';
import { useSubmission } from '@/hooks/useApiResources';
import { TEAM_APP_CODE } from '@/services/api/departments';
import { confirmAction } from '@/lib/confirm';
import { toastError, toastSuccess } from '@/lib/toast-helper';
import { cn } from '@/lib/utils';
import type { DepartmentDto } from '@/types/api';

const CATEGORY_ORDER: AppDef['category'][] = ['Operations', 'Inspections', 'Documents', 'Management'];
const TEAM_LABEL = 'Team management';
const TEAM_HINT = 'Can create departments and add members';

/** Name and icon of a department app code ('team' is not a catalog app). */
function pluginLabel(code: string): { name: string; icon: React.ComponentType<{ className?: string }>; color?: string } {
  if (code === TEAM_APP_CODE) return { name: TEAM_LABEL, icon: ShieldCheck, color: '#0f766e' };
  const app = getApp(code);
  return app ? { name: app.name, icon: app.icon, color: app.color } : { name: code, icon: Network };
}

function PluginChip({ code }: { code: string }) {
  const { name, icon: Icon, color } = pluginLabel(code);
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-foreground">
      <span aria-hidden style={color ? { color } : undefined}><Icon className="h-3 w-3" /></span>
      {name}
    </span>
  );
}

/** Departments of the company and the plugins (apps) each one may use. Owner and users.manage only. */
export function DepartmentsPage() {
  return (
    <ApiSessionGate>
      <DepartmentsScreen />
    </ApiSessionGate>
  );
}

function DepartmentsScreen() {
  const departments = useDepartments();
  const archive = useArchiveDepartment();
  const [editor, setEditor] = useState<{ open: boolean; department: DepartmentDto | null }>({ open: false, department: null });
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const list = departments.data?.items ?? [];
  const appCodes = departments.data?.appCodes ?? [];

  const archiveDepartment = async (d: DepartmentDto) => {
    if (!(await confirmAction({
      title: `Archive ${d.name}?`, tone: 'danger', confirmLabel: 'Archive department',
      description: 'It is removed from the department lists. A department that still has members cannot be archived.',
    }))) return;
    setArchiveError(null);
    archive.mutate(d, {
      onSuccess: () => toastSuccess(`${d.name} archived`),
      onError: (err) => {
        const e = describeApiError(err);
        if (e.fieldErrors.members === 'in_use') setArchiveError(e.message);
        else toastError(errorText(err));
      },
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Departments"
        description="Create the departments of your company and choose the plugins each one can use."
        actions={<Button size="sm" onClick={() => setEditor({ open: true, department: null })}><Plus className="mr-1.5 h-4 w-4" /> New department</Button>}
      />
      {departments.isError && <ApiErrorNotice error={departments.error} onRetry={() => void departments.refetch()} />}
      {archiveError && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <span>{archiveError}</span>
          <Link to="/team/members" className="shrink-0 font-semibold underline">Go to Members</Link>
        </div>
      )}
      {departments.isLoading ? <LoadingState /> : !departments.isError && list.length === 0 ? (
        <EmptyState
          icon={Network}
          title="No departments yet. Create one, then add members to it."
          action={<Button size="sm" onClick={() => setEditor({ open: true, department: null })}><Plus className="mr-1.5 h-4 w-4" /> New department</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((d) => (
            <Card key={d.id} className="flex flex-col p-4" data-testid={`department-${d.id}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-base font-semibold text-foreground">{d.name}</h3>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    <Users className="h-3.5 w-3.5" /> {d.memberCount} member{d.memberCount === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button variant="ghost" size="sm" aria-label={`Edit ${d.name}`} onClick={() => setEditor({ open: true, department: d })}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="sm" aria-label={`Archive ${d.name}`} onClick={() => void archiveDepartment(d)}>
                    <Archive className="h-3.5 w-3.5 text-rose-600" />
                  </Button>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {d.appCodes.length === 0
                  ? <span className="text-xs text-muted-foreground">No plugins yet</span>
                  : d.appCodes.map((c) => <PluginChip key={c} code={c} />)}
              </div>
            </Card>
          ))}
        </div>
      )}
      <DepartmentEditor
        open={editor.open}
        department={editor.department}
        appCodes={appCodes}
        onClose={() => setEditor({ open: false, department: null })}
      />
    </div>
  );
}

function DepartmentEditor({ open, department, appCodes, onClose }: {
  open: boolean; department: DepartmentDto | null; appCodes: string[]; onClose: () => void;
}) {
  const create = useCreateDepartment();
  const update = useUpdateDepartment();
  const submission = useSubmission();
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [touched, setTouched] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!open) return;
    setName(department?.name ?? '');
    setPicked(new Set(department?.appCodes ?? []));
    setTouched(false);
    setNameError(null);
    setError(null);
  }, [open, department]);

  // Only the apps the server accepts for a department, grouped like the Apps screen.
  const groups = useMemo(() => {
    const allowed = new Set(appCodes);
    return CATEGORY_ORDER
      .map((category) => ({ category, apps: APPS.filter((a) => a.category === category && allowed.has(a.id)) }))
      .filter((g) => g.apps.length > 0);
  }, [appCodes]);
  const teamAvailable = appCodes.includes(TEAM_APP_CODE);

  const toggle = (code: string) => {
    setPicked((cur) => {
      const next = new Set(cur);
      if (next.has(code)) next.delete(code);
      // An app also needs the apps it builds on (e.g. Cross Hire needs Fleet).
      else withDependencies(code).filter((c) => appCodes.includes(c)).forEach((c) => next.add(c));
      return next;
    });
  };

  const pending = create.isPending || update.isPending;
  const requiredError = touched && name.trim() === '' ? 'Department name is required' : null;

  const save = async () => {
    setTouched(true);
    if (name.trim() === '') return;
    setError(null);
    setNameError(null);
    // Keep the order of the catalog, then 'team'.
    const codes = appCodes.filter((c) => picked.has(c));
    try {
      if (department) {
        await update.mutateAsync({ id: department.id, rowVersion: department.rowVersion, patch: { name: name.trim(), appCodes: codes } });
        toastSuccess('Department updated');
      } else {
        await create.mutateAsync({ body: { name: name.trim(), appCodes: codes }, submissionId: submission.id() });
        submission.renew();
        toastSuccess(`${name.trim()} created`);
      }
      onClose();
    } catch (err) {
      const e = describeApiError(err);
      if (e.fieldErrors.name === 'duplicate') setNameError('A department with this name already exists.');
      else setError(err);
    }
  };

  const card = (code: string, title: string, hint: string, Icon: React.ComponentType<{ className?: string }>, color?: string) => {
    const checked = picked.has(code);
    return (
      <label key={code} className={cn(
        'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
        checked ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50',
      )}>
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]" checked={checked} onChange={() => toggle(code)} aria-label={title} />
        <span aria-hidden className="mt-0.5 shrink-0" style={color ? { color } : undefined}><Icon className="h-4 w-4" /></span>
        <span className="min-w-0">
          <span className="block text-sm font-medium text-foreground">{title}</span>
          <span className="block text-xs text-muted-foreground">{hint}</span>
        </span>
      </label>
    );
  };

  return (
    <SlideOver
      open={open}
      onClose={onClose}
      title={department ? `Edit ${department.name}` : 'New department'}
      description="Members of this department can use the plugins you tick."
      footer={(
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={() => void save()}>
            {pending ? 'Saving…' : department ? 'Save department' : 'Create department'}
          </Button>
        </div>
      )}
    >
      <div className="space-y-4">
        {error != null && <ApiErrorNotice error={error} />}
        <FormSection step={1} title="Department" description="For example Sales, Workshop or Accounts." columns={1}>
          <FormField label="Department name" htmlFor="dept-name" required error={requiredError ?? nameError}>
            <Input id="dept-name" value={name} maxLength={100} className={invalid(requiredError ?? nameError)}
              onChange={(e) => { setName(e.target.value); setNameError(null); }} />
          </FormField>
        </FormSection>
        <FormSection step={2} title="Plugins" description="The apps members of this department can open." columns={1}
          aside={<span className="text-xs text-muted-foreground">{picked.size} selected</span>}>
          {groups.map((g) => (
            <div key={g.category} className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{g.category}</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {g.apps.map((a) => card(a.id, a.name, a.summary, a.icon, a.color))}
              </div>
            </div>
          ))}
          {teamAvailable && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Team</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {card(TEAM_APP_CODE, TEAM_LABEL, TEAM_HINT, ShieldCheck, '#0f766e')}
              </div>
            </div>
          )}
        </FormSection>
      </div>
    </SlideOver>
  );
}
