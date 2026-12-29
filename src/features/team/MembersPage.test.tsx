// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';

const toast = vi.hoisted(() => ({ toastSuccess: vi.fn(), toastError: vi.fn(), toastInfo: vi.fn(), toastWarning: vi.fn() }));
vi.mock('@/lib/toast-helper', () => toast);
const users = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), resendInvite: vi.fn(), setStatus: vi.fn(), remove: vi.fn() }));
const branches = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), archive: vi.fn() }));
const departments = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), archive: vi.fn() }));
vi.mock('@/services/api/company', async (orig) => ({
  ...(await orig<typeof import('@/services/api/company')>()),
  usersApi: users,
  branchesApi: branches,
}));
vi.mock('@/services/api/departments', async (orig) => ({
  ...(await orig<typeof import('@/services/api/departments')>()),
  departmentsApi: departments,
}));

import { branchDto, page, renderScreen, setSessionReady } from '@/test-support/apiScreens';
import { ApiClientError } from '@/services/api/http';
import { useSessionStore } from '@/services/api/session';
import type { DepartmentDto, UserDto } from '@/types/api';
import { MembersPage } from './MembersPage';

const TS = '2026-01-01T00:00:00.000Z';
const dept = (id: string, name: string): DepartmentDto => ({
  id, name, appCodes: ['fleet'], permissions: [], memberCount: 0, active: true, createdAt: TS, updatedAt: TS, rowVersion: 1,
});
const userDto = (id: string, name: string, over: Partial<UserDto> = {}): UserDto => ({
  id, email: `${name.toLowerCase()}@xyz.test`, displayName: name, phone: null, roleId: 'd-1', roleCode: 'dept-1',
  departmentIds: ['d-1'], departments: [{ id: 'd-1', name: 'Sales' }], branchId: null, allBranches: true, isOwner: false,
  orgCode: 'XYZ-0002', mustChangePassword: false, status: 'ACTIVE', avatarColor: null, lastLoginAt: null,
  createdAt: TS, updatedAt: TS, rowVersion: 3, ...over,
});
const owner = userDto('u-owner', 'Olivia', { isOwner: true, departmentIds: [], departments: [] });

beforeEach(() => {
  vi.clearAllMocks();
  setSessionReady();
  departments.list.mockResolvedValue({ items: [dept('d-1', 'Sales'), dept('d-2', 'Workshop')], appCodes: ['fleet', 'team'] });
  branches.list.mockResolvedValue(page([branchDto('b-1', 'Dubai Yard')]));
  users.list.mockResolvedValue(page([owner, userDto('u-2', 'Ivan', { mustChangePassword: true }), userDto('u-3', 'Ada')]));
});
afterEach(cleanup);

const panel = () => within(screen.getByRole('dialog', { name: 'Add member' }));

async function addMember() {
  renderScreen(<MembersPage />);
  await screen.findByText('Ivan');
  fireEvent.click(screen.getByRole('button', { name: /Add member/ }));
  fireEvent.change(panel().getByLabelText(/^Name/), { target: { value: 'Noor' } });
  fireEvent.change(panel().getByLabelText(/^Email/), { target: { value: 'Noor@XYZ.test' } });
  fireEvent.change(panel().getByLabelText(/^Branch/), { target: { value: 'b-1' } });
  fireEvent.click(panel().getByRole('checkbox', { name: 'Workshop' }));
  fireEvent.click(panel().getByRole('checkbox', { name: 'Sales' }));
  fireEvent.click(panel().getByRole('button', { name: 'Add member' }));
}

describe('Members page', () => {
  it('lists members with departments, status and branch', async () => {
    renderScreen(<MembersPage />);
    expect(await screen.findByText('Ivan')).toBeTruthy();
    expect(screen.getByText('Invited — waiting for first sign-in')).toBeTruthy();
    expect(screen.getAllByText('Active').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Sales').length).toBe(2);
    expect(screen.getAllByText('All branches').length).toBeGreaterThan(0);
    // The owner cannot be edited here.
    expect(screen.queryByRole('button', { name: 'Edit Olivia' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Edit Ivan' })).toBeTruthy();
  });

  it('requires at least one department', async () => {
    renderScreen(<MembersPage />);
    await screen.findByText('Ivan');
    fireEvent.click(screen.getByRole('button', { name: /Add member/ }));
    fireEvent.change(panel().getByLabelText(/^Name/), { target: { value: 'Noor' } });
    fireEvent.change(panel().getByLabelText(/^Email/), { target: { value: 'noor@xyz.test' } });
    fireEvent.click(panel().getByRole('button', { name: 'Add member' }));
    expect(await panel().findByText('Choose at least one department')).toBeTruthy();
    expect(users.create).not.toHaveBeenCalled();
  });

  it('adds a member with departments and confirms the invite email', async () => {
    const created = userDto('u-4', 'Noor', { mustChangePassword: true, departmentIds: ['d-2', 'd-1'] });
    users.create.mockResolvedValue({ ...created, invite: { emailSent: true, message: 'Invitation sent to noor@xyz.test' } });
    await addMember();
    await waitFor(() => expect(users.create).toHaveBeenCalledTimes(1));
    expect(users.create.mock.calls[0][0]).toEqual({
      displayName: 'Noor', email: 'noor@xyz.test', phone: null, departmentIds: ['d-2', 'd-1'], allBranches: false, branchId: 'b-1',
    });
    await waitFor(() => expect(toast.toastSuccess).toHaveBeenCalledWith('Invite sent to noor@xyz.test'));
    expect(screen.queryByRole('dialog', { name: 'Add member' })).toBeNull();
  });

  it('warns when the invite email was not sent and resends it', async () => {
    const created = userDto('u-4', 'Noor', { mustChangePassword: true });
    const notSent = 'The account is ready but the invitation email to noor@xyz.test could not be sent. Use "Resend invite" to try again.';
    users.create.mockResolvedValue({ ...created, invite: { emailSent: false, message: notSent } });
    users.resendInvite.mockResolvedValue({ ...created, invite: { emailSent: true, message: 'Invitation sent to noor@xyz.test' } });
    await addMember();
    const warning = await screen.findByText(notSent);
    expect(toast.toastSuccess).not.toHaveBeenCalled();
    fireEvent.click(within(warning.closest('[role="alert"]') as HTMLElement).getByRole('button', { name: /Resend invite/ }));
    await waitFor(() => expect(users.resendInvite).toHaveBeenCalledWith('u-4'));
    await waitFor(() => expect(toast.toastSuccess).toHaveBeenCalledWith('Invite sent to noor@xyz.test'));
    expect(screen.queryByText(notSent)).toBeNull();
  });

  it('resends an invite from the row after confirming', async () => {
    users.resendInvite.mockResolvedValue({ ...userDto('u-2', 'Ivan'), invite: { emailSent: true, message: 'ok' } });
    renderScreen(<MembersPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Resend invite to Ivan' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Resend invite' }));
    await waitFor(() => expect(users.resendInvite).toHaveBeenCalledWith('u-2'));
  });

  it('edits departments (email read-only) and deactivates a member', async () => {
    users.update.mockResolvedValue(userDto('u-3', 'Ada'));
    users.setStatus.mockResolvedValue(userDto('u-3', 'Ada', { status: 'INACTIVE' }));
    renderScreen(<MembersPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Ada' }));
    const edit = within(screen.getByRole('dialog', { name: 'Edit Ada' }));
    expect((edit.getByLabelText(/^Email/) as HTMLInputElement).readOnly).toBe(true);
    fireEvent.click(edit.getByRole('checkbox', { name: 'Workshop' }));
    fireEvent.click(edit.getByRole('button', { name: 'Save member' }));
    await waitFor(() => expect(users.update).toHaveBeenCalledWith('u-3', 3, {
      displayName: 'Ada', phone: null, departmentIds: ['d-1', 'd-2'], allBranches: true, branchId: null,
    }));

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate Ada' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Deactivate' }));
    await waitFor(() => expect(users.setStatus).toHaveBeenCalledWith('u-3', 3, 'INACTIVE'));
  });

  it('asks before deleting a member: "Keep member" does nothing, "Delete member" deletes', async () => {
    users.remove.mockResolvedValue(undefined);
    renderScreen(<MembersPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Ada' }));
    let ask = within(await screen.findByRole('dialog', { name: 'Delete Ada?' }));
    expect(ask.getByText('They will be removed from the company and can no longer sign in. Records they created keep their name. This cannot be undone.')).toBeTruthy();
    fireEvent.click(ask.getByRole('button', { name: 'Keep member' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Delete Ada?' })).toBeNull());
    expect(users.remove).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Delete Ada' }));
    ask = within(await screen.findByRole('dialog', { name: 'Delete Ada?' }));
    fireEvent.click(ask.getByRole('button', { name: 'Delete member' }));
    await waitFor(() => expect(users.remove).toHaveBeenCalledWith('u-3', 3));
    await waitFor(() => expect(toast.toastSuccess).toHaveBeenCalledWith('Ada was deleted'));
  });

  it('shows the server message when a delete fails', async () => {
    users.remove.mockRejectedValue(new ApiClientError({
      code: 'BUSINESS_RULE', message: 'The company owner cannot be deleted', status: 422,
    }));
    renderScreen(<MembersPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Ada' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete member' }));
    await waitFor(() => expect(toast.toastError).toHaveBeenCalledWith(expect.stringContaining('The company owner cannot be deleted')));
    expect(toast.toastSuccess).not.toHaveBeenCalled();
  });

  it('offers no delete for the owner or yourself', async () => {
    useSessionStore.setState((st) => ({ session: st.session && { ...st.session, user: { id: 'u-2', displayName: 'Ivan' } } }));
    renderScreen(<MembersPage />);
    await screen.findByText('Ivan');
    expect(screen.getByRole('button', { name: 'Delete Ada' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete Olivia' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete Ivan' })).toBeNull();
  });

  it('disables "Add member" until a department exists', async () => {
    departments.list.mockResolvedValue({ items: [], appCodes: ['fleet', 'team'] });
    renderScreen(<MembersPage />);
    const hint = await screen.findByTestId('no-departments-hint');
    expect((screen.getByRole('button', { name: /Add member/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(hint).getByRole('link', { name: 'Departments' }).getAttribute('href')).toBe('/team/departments');
  });
});
