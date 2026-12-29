import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, MailWarning, Pencil, Plus, Power, RotateCcw, Send, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { LoadingState } from '@/components/common/EmptyState';
import { SlideOver } from '@/components/common/SlideOver';
import { FormField, FormSection } from '@/components/common/FormLayout';
import { SELECT_CLASS, invalid } from '@/components/common/formClasses';
import { ApiErrorNotice, ApiSessionGate, describeApiError, errorText } from '@/components/common/ApiStatus';
import { Avatar } from '@/components/common/Avatar';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  useCreateMember, useDeleteMember, useDepartments, useMembers, useResendInvite, useSetMemberStatus, useUpdateMember,
} from '@/hooks/api/useTeamApi';
import { useApiBranches, useSubmission } from '@/hooks/useApiResources';
import { useSessionStore } from '@/services/api/session';
import { confirmAction } from '@/lib/confirm';
import { toastError, toastSuccess } from '@/lib/toast-helper';
import { cn } from '@/lib/utils';
import type { BranchDto, DepartmentDto, InviteStatusDto, UserDto } from '@/types/api';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_DEPARTMENTS = 20;

/** A member who has not replaced the invitation's temporary password yet. */
const isInvited = (u: UserDto) => u.status === 'ACTIVE' && u.mustChangePassword && !u.isOwner;

function MemberStatus({ user }: { user: UserDto }) {
  if (user.status !== 'ACTIVE') return <Badge variant="outline" className="text-muted-foreground">{user.status === 'SUSPENDED' ? 'Suspended' : 'Inactive'}</Badge>;
  if (isInvited(user)) {
    return <Badge variant="outline" className="border-amber-200 text-amber-700 dark:border-amber-900 dark:text-amber-400">Invited — waiting for first sign-in</Badge>;
  }
  return <Badge variant="outline" className="border-emerald-200 text-emerald-700 dark:border-emerald-900 dark:text-emerald-400">Active</Badge>;
}

/** Members of the company: their departments decide which plugins they can use. Owner and users.manage only. */
export function MembersPage() {
  return (
    <ApiSessionGate>
      <MembersScreen />
    </ApiSessionGate>
  );
}

interface InviteWarning { user: UserDto; message: string }

function MembersScreen() {
  const members = useMembers();
  const departments = useDepartments();
  const branches = useApiBranches();
  const resend = useResendInvite();
  const setStatus = useSetMemberStatus();
  const remove = useDeleteMember();
  const myId = useSessionStore((s) => s.session?.user.id);
  const [editor, setEditor] = useState<{ open: boolean; user: UserDto | null }>({ open: false, user: null });
  const [warning, setWarning] = useState<InviteWarning | null>(null);

  const departmentList = departments.data?.items ?? [];
  const activeBranches = (branches.data ?? []).filter((b) => b.active);
  const branchName = (u: UserDto) => {
    if (u.allBranches) return 'All branches';
    return (branches.data ?? []).find((b) => b.id === u.branchId)?.name ?? '—';
  };
  const noDepartments = departments.isSuccess && departmentList.length === 0;

  /** Shows the outcome of an invitation email: a toast when sent, a warning with "Resend invite" when not. */
  const showInvite = (user: UserDto, invite: InviteStatusDto) => {
    if (invite.emailSent === true) {
      setWarning(null);
      toastSuccess(`Invite sent to ${user.email}`);
    } else if (invite.emailSent === false) {
      setWarning({ user, message: invite.message });
    } else {
      toastSuccess(`${user.displayName} added`);
    }
  };

  const resendInvite = async (u: UserDto, ask = true) => {
    if (ask && !(await confirmAction({
      title: `Resend the invite to ${u.displayName}?`, confirmLabel: 'Resend invite',
      description: `A new temporary password is emailed to ${u.email}. The old one stops working, and ${u.displayName} sets their own password at the next sign-in.`,
    }))) return;
    resend.mutate(u.id, {
      onSuccess: (res) => showInvite(res, res.invite),
      onError: (err) => toastError(errorText(err)),
    });
  };

  const changeStatus = async (u: UserDto, active: boolean) => {
    if (!active && !(await confirmAction({
      title: `Deactivate ${u.displayName}?`, tone: 'danger', confirmLabel: 'Deactivate',
      description: 'They can no longer sign in. Nothing is deleted, and you can activate them again later.',
    }))) return;
    setStatus.mutate({ id: u.id, rowVersion: u.rowVersion, status: active ? 'ACTIVE' : 'INACTIVE' }, {
      onSuccess: () => toastSuccess(active ? `${u.displayName} activated` : `${u.displayName} deactivated`),
      onError: (err) => toastError(errorText(err)),
    });
  };

  const deleteMember = async (u: UserDto) => {
    if (!(await confirmAction({
      title: `Delete ${u.displayName}?`, tone: 'danger', confirmLabel: 'Delete member', cancelLabel: 'Keep member',
      description: 'They will be removed from the company and can no longer sign in. Records they created keep their name. This cannot be undone.',
    }))) return;
    remove.mutate({ id: u.id, rowVersion: u.rowVersion }, {
      onSuccess: () => {
        if (warning?.user.id === u.id) setWarning(null);
        toastSuccess(`${u.displayName} was deleted`);
      },
      onError: (err) => toastError(errorText(err)),
    });
  };

  const columns: Column<UserDto>[] = [
    {
      key: 'displayName', header: 'Member', sortable: true,
      render: (u) => (
        <div className="flex items-center gap-3">
          <Avatar name={u.displayName} color={u.avatarColor ?? undefined} size="sm" />
          <div className="flex min-w-0 flex-col">
            <span className="flex items-center gap-1.5 font-medium text-foreground">
              {u.displayName}
              {u.isOwner && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">
                  <Crown className="h-2.5 w-2.5" /> Owner
                </span>
              )}
            </span>
            <span className="truncate text-xs text-muted-foreground">{u.email}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'departments', header: 'Departments',
      render: (u) => u.isOwner ? <span className="text-xs text-muted-foreground">Everything</span> : (
        <div className="flex flex-wrap gap-1">
          {u.departments.length === 0 ? <span className="text-xs text-muted-foreground">—</span> : u.departments.map((d) => (
            <span key={d.id} className="rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-foreground">{d.name}</span>
          ))}
        </div>
      ),
    },
    { key: 'status', header: 'Status', sortable: true, render: (u) => <MemberStatus user={u} /> },
    { key: 'branchId', header: 'Branch', render: (u) => <span className="text-sm text-muted-foreground">{branchName(u)}</span> },
    {
      key: 'actions', header: '',
      render: (u) => u.isOwner ? null : (
        <div className="flex items-center justify-end gap-1">
          <Button variant="ghost" size="sm" aria-label={`Edit ${u.displayName}`} onClick={(e) => { e.stopPropagation(); setEditor({ open: true, user: u }); }}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          {u.id !== myId && u.status === 'ACTIVE' && (
            <Button variant="ghost" size="sm" aria-label={`Resend invite to ${u.displayName}`} title="Resend invite"
              onClick={(e) => { e.stopPropagation(); void resendInvite(u); }}>
              <Send className="h-3.5 w-3.5" />
            </Button>
          )}
          {u.id !== myId && (
            u.status === 'ACTIVE' ? (
              <Button variant="ghost" size="sm" aria-label={`Deactivate ${u.displayName}`} title="Deactivate"
                onClick={(e) => { e.stopPropagation(); void changeStatus(u, false); }}>
                <Power className="h-3.5 w-3.5 text-rose-600" />
              </Button>
            ) : (
              <Button variant="ghost" size="sm" aria-label={`Activate ${u.displayName}`} title="Activate"
                onClick={(e) => { e.stopPropagation(); void changeStatus(u, true); }}>
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            )
          )}
          {u.id !== myId && (
            <Button variant="ghost" size="sm" aria-label={`Delete ${u.displayName}`} title="Delete"
              className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
              disabled={remove.isPending}
              onClick={(e) => { e.stopPropagation(); void deleteMember(u); }}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const list = members.data ?? [];
  return (
    <div className="space-y-5">
      <PageHeader
        title="Members"
        description="People of your company. Their departments decide which plugins they can use."
        actions={(
          <div className="flex flex-col items-end gap-1">
            <Button size="sm" disabled={noDepartments || !departments.isSuccess} onClick={() => setEditor({ open: true, user: null })}>
              <Plus className="mr-1.5 h-4 w-4" /> Add member
            </Button>
            {noDepartments && (
              <p className="text-xs text-muted-foreground" data-testid="no-departments-hint">
                Create a department first in <Link to="/team/departments" className="font-semibold text-primary hover:underline">Departments</Link>.
              </p>
            )}
          </div>
        )}
      />
      {warning && (
        <div role="alert" className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <span className="flex items-start gap-2"><MailWarning className="mt-0.5 h-4 w-4 shrink-0" /> {warning.message}</span>
          <div className="flex shrink-0 gap-2">
            <Button size="sm" variant="outline" disabled={resend.isPending} onClick={() => void resendInvite(warning.user, false)}>
              <Send className="mr-1.5 h-3.5 w-3.5" /> Resend invite
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setWarning(null)}>Dismiss</Button>
          </div>
        </div>
      )}
      {members.isError && <ApiErrorNotice error={members.error} onRetry={() => void members.refetch()} />}
      {departments.isError && <ApiErrorNotice error={departments.error} onRetry={() => void departments.refetch()} />}
      {members.isLoading ? <LoadingState /> : (
        <DataTable
          columns={columns}
          data={list}
          searchable
          searchPlaceholder="Search members by name or email..."
          searchKeys={['displayName', 'email']}
          rowKey={(u) => u.id}
          pageSize={15}
          emptyMessage="No members yet. Click 'Add member' to invite someone."
        />
      )}
      <MemberEditor
        open={editor.open}
        user={editor.user}
        departments={departmentList}
        branches={activeBranches}
        onClose={() => setEditor({ open: false, user: null })}
        onCreated={(u, invite) => showInvite(u, invite)}
      />
    </div>
  );
}

interface MemberForm { displayName: string; email: string; phone: string; branch: string; departmentIds: string[] }
const ALL_BRANCHES = '__all__';

function MemberEditor({ open, user, departments, branches, onClose, onCreated }: {
  open: boolean;
  user: UserDto | null;
  departments: DepartmentDto[];
  branches: BranchDto[];
  onClose: () => void;
  onCreated: (user: UserDto, invite: InviteStatusDto) => void;
}) {
  const create = useCreateMember();
  const update = useUpdateMember();
  const submission = useSubmission();
  const [form, setForm] = useState<MemberForm>({ displayName: '', email: '', phone: '', branch: ALL_BRANCHES, departmentIds: [] });
  const [touched, setTouched] = useState(false);
  const [serverFieldErrors, setServerFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!open) return;
    setForm(user ? {
      displayName: user.displayName, email: user.email, phone: user.phone ?? '',
      branch: user.allBranches || !user.branchId ? ALL_BRANCHES : user.branchId, departmentIds: [...user.departmentIds],
    } : { displayName: '', email: '', phone: '', branch: ALL_BRANCHES, departmentIds: [] });
    setTouched(false);
    setServerFieldErrors({});
    setError(null);
  }, [open, user]);

  const set = <K extends keyof MemberForm>(k: K, v: MemberForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setServerFieldErrors((e) => { const next = { ...e }; delete next[k]; return next; });
  };
  const toggleDepartment = (id: string) =>
    set('departmentIds', form.departmentIds.includes(id) ? form.departmentIds.filter((d) => d !== id) : [...form.departmentIds, id]);

  const errors = {
    displayName: form.displayName.trim() === '' ? 'Name is required' : null,
    email: !user && !EMAIL_RE.test(form.email.trim()) ? 'Enter a valid email address' : null,
    departmentIds: form.departmentIds.length === 0 ? 'Choose at least one department'
      : form.departmentIds.length > MAX_DEPARTMENTS ? `Choose at most ${MAX_DEPARTMENTS} departments` : null,
  };
  const shown = (k: keyof typeof errors) => (touched ? errors[k] : null);
  const emailServerError = serverFieldErrors.email === 'duplicate' ? 'A member with this email already exists' : null;
  const pending = create.isPending || update.isPending;
  // Active branches only; the Branch field is hidden when the company has none.
  const branchOptions = branches;

  const save = async () => {
    setTouched(true);
    if (Object.values(errors).some(Boolean)) return;
    setError(null);
    setServerFieldErrors({});
    const branchFields = form.branch === ALL_BRANCHES ? { allBranches: true, branchId: null } : { allBranches: false, branchId: form.branch };
    // Only departments that still exist; the first stays the primary one.
    const departmentIds = form.departmentIds.filter((id) => departments.some((d) => d.id === id));
    try {
      if (user) {
        await update.mutateAsync({
          id: user.id, rowVersion: user.rowVersion,
          patch: { displayName: form.displayName.trim(), phone: form.phone.trim() || null, departmentIds, ...(branches.length > 0 ? branchFields : {}) },
        });
        toastSuccess(`${form.displayName.trim()} updated`);
        onClose();
      } else {
        const created = await create.mutateAsync({
          body: {
            displayName: form.displayName.trim(), email: form.email.trim().toLowerCase(), phone: form.phone.trim() || null,
            departmentIds, ...(branches.length > 0 ? branchFields : {}),
          },
          submissionId: submission.id(),
        });
        submission.renew();
        onClose();
        onCreated(created, created.invite);
      }
    } catch (err) {
      const e = describeApiError(err);
      if (e.fieldErrors.email === 'duplicate') setServerFieldErrors({ email: 'duplicate' });
      else setError(err);
    }
  };

  return (
    <SlideOver
      open={open}
      onClose={onClose}
      title={user ? `Edit ${user.displayName}` : 'Add member'}
      description={user ? undefined : 'They get an email with the company code and a temporary password.'}
      footer={(
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={() => void save()}>
            {pending ? 'Saving…' : user ? 'Save member' : 'Add member'}
          </Button>
        </div>
      )}
    >
      <div className="space-y-4">
        {error != null && <ApiErrorNotice error={error} />}
        <FormSection step={1} title="Person" description="Who they are and how to reach them.">
          <FormField label="Name" htmlFor="member-name" required error={shown('displayName')} full>
            <Input id="member-name" value={form.displayName} maxLength={200} className={invalid(shown('displayName'))}
              onChange={(e) => set('displayName', e.target.value)} />
          </FormField>
          <FormField label="Email" htmlFor="member-email" required={!user} error={shown('email') ?? emailServerError}
            hint={user ? 'The email cannot be changed.' : 'They sign in with this email.'}>
            <Input id="member-email" type="email" value={form.email} readOnly={!!user} disabled={!!user}
              className={invalid(shown('email') ?? emailServerError)} onChange={(e) => set('email', e.target.value)} />
          </FormField>
          <FormField label="Phone" htmlFor="member-phone">
            <Input id="member-phone" type="tel" value={form.phone} maxLength={50} placeholder="+971 50 000 0000"
              onChange={(e) => set('phone', e.target.value)} />
          </FormField>
          {branchOptions.length > 0 && (
            <FormField label="Branch" htmlFor="member-branch" hint="The branch whose records they see." full>
              <select id="member-branch" value={form.branch} onChange={(e) => set('branch', e.target.value)} className={SELECT_CLASS}>
                <option value={ALL_BRANCHES}>All branches</option>
                {branchOptions.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </FormField>
          )}
        </FormSection>
        <FormSection step={2} title="Departments" description="Tick at least one. The member can use the plugins of every department they are in." columns={1}>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="group" aria-label="Departments">
            {departments.map((d) => {
              const checked = form.departmentIds.includes(d.id);
              return (
                <label key={d.id} className={cn(
                  'flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm transition-colors',
                  checked ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50',
                )}>
                  <input type="checkbox" className="h-4 w-4" checked={checked} onChange={() => toggleDepartment(d.id)} aria-label={d.name} />
                  <span className="min-w-0">
                    <span className="block font-medium text-foreground">{d.name}</span>
                    <span className="block text-xs text-muted-foreground">{d.appCodes.length} plugin{d.appCodes.length === 1 ? '' : 's'}</span>
                  </span>
                </label>
              );
            })}
          </div>
          {shown('departmentIds') && (
            <p className="text-xs font-medium text-rose-600" role="alert">{shown('departmentIds')}</p>
          )}
        </FormSection>
      </div>
    </SlideOver>
  );
}
