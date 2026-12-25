// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
vi.mock('@/lib/toast-helper', () => ({ toastSuccess: vi.fn(), toastError: vi.fn(), toastInfo: vi.fn(), toastWarning: vi.fn() }));
const api = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), archive: vi.fn() }));
vi.mock('@/services/api/company', async (orig) => ({
  ...(await orig<typeof import('@/services/api/company')>()),
  branchesApi: api,
}));
import { useSessionStore } from '@/services/api/session';
import { branchDto, page, renderScreen, setSessionReady } from '@/test-support/apiScreens';
import { BranchesPage } from './BranchesPage';

const grant = (perms: string[]) => useSessionStore.setState((s) => ({ session: s.session && { ...s.session, permissions: perms } }));

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  setSessionReady();
  grant(['settings.manage']);
  api.list.mockResolvedValue(page([branchDto('b-1', 'Dubai Yard'), { ...branchDto('b-2', 'Old Yard'), active: false }]));
});

describe('Branches page (API)', () => {
  it('lists active and archived branches from the server', async () => {
    renderScreen(<BranchesPage />);
    expect(await screen.findByText('Dubai Yard')).toBeTruthy();
    expect(screen.getByText('Old Yard')).toBeTruthy();
    expect(screen.getByText('Archived')).toBeTruthy();
  });
  it('validates and creates a branch on the server', async () => {
    api.create.mockResolvedValue(branchDto('b-3', 'Abu Dhabi Yard'));
    renderScreen(<BranchesPage />);
    await screen.findByText('Dubai Yard');
    fireEvent.click(screen.getByRole('button', { name: /Add Branch/ }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Add Branch' }).at(-1)!);
    expect(await screen.findByText('Branch name is required')).toBeTruthy();
    expect(api.create).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Branch name/), { target: { value: 'Abu Dhabi Yard' } });
    fireEvent.change(screen.getByLabelText(/^Code/), { target: { value: 'auh' } });
    fireEvent.change(screen.getByLabelText(/^City/), { target: { value: 'Abu Dhabi' } });
    fireEvent.change(screen.getByLabelText(/^Address/), { target: { value: 'Mussafah M-10' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Add Branch' }).at(-1)!);
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
    expect(api.create.mock.calls[0][0]).toMatchObject({ name: 'Abu Dhabi Yard', code: 'AUH', city: 'Abu Dhabi', countryCode: 'AE' });
  });
  it('archives an active branch and reactivates an archived one', async () => {
    api.archive.mockResolvedValue({ ...branchDto('b-1', 'Dubai Yard'), active: false });
    api.update.mockResolvedValue(branchDto('b-2', 'Old Yard'));
    renderScreen(<BranchesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Archive Dubai Yard' }));
    // Archiving asks first; Keep (cancel) changes nothing.
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('confirm-dialog')).toBeNull());
    expect(api.archive).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Archive Dubai Yard' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Archive branch' }));
    await waitFor(() => expect(api.archive).toHaveBeenCalledWith('b-1', 1));
    fireEvent.click(screen.getByRole('button', { name: 'Reactivate Old Yard' }));
    await waitFor(() => expect(api.update).toHaveBeenCalledWith('b-2', 1, { active: true }));
  });
  it('hides the editing controls without settings.manage', async () => {
    grant([]);
    renderScreen(<BranchesPage />);
    await screen.findByText('Dubai Yard');
    expect(screen.queryByRole('button', { name: /Add Branch/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Archive Dubai Yard' })).toBeNull();
  });
});
