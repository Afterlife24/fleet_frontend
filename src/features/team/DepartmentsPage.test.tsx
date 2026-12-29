// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';

const toast = vi.hoisted(() => ({ toastSuccess: vi.fn(), toastError: vi.fn(), toastInfo: vi.fn(), toastWarning: vi.fn() }));
vi.mock('@/lib/toast-helper', () => toast);
const api = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), archive: vi.fn() }));
vi.mock('@/services/api/departments', async (orig) => ({
  ...(await orig<typeof import('@/services/api/departments')>()),
  departmentsApi: api,
}));

import { ApiClientError } from '@/services/api/http';
import { renderScreen, setSessionReady } from '@/test-support/apiScreens';
import type { DepartmentDto } from '@/types/api';
import { DepartmentsPage } from './DepartmentsPage';

const APP_CODES = ['dashboard', 'fleet', 'cross_hire', 'crm', 'invoice', 'team'];
const dept = (id: string, name: string, over: Partial<DepartmentDto> = {}): DepartmentDto => ({
  id, name, appCodes: [], permissions: [], memberCount: 0, active: true,
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', rowVersion: 1, ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  setSessionReady();
  api.list.mockResolvedValue({ items: [], appCodes: APP_CODES });
});
afterEach(cleanup);

const panel = () => within(screen.getByRole('dialog', { name: 'New department' }));

describe('Departments page', () => {
  it('shows the empty state and creates a department with plugins', async () => {
    api.create.mockResolvedValue(dept('d-1', 'Sales', { appCodes: ['fleet', 'cross_hire', 'team'] }));
    renderScreen(<DepartmentsPage />);
    expect(await screen.findByText('No departments yet. Create one, then add members to it.')).toBeTruthy();
    expect(screen.getByText('Create the departments of your company and choose the plugins each one can use.')).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: /New department/ })[0]);
    // Only the apps the server accepts, grouped by category, plus Team management.
    expect(panel().getByText('Operations')).toBeTruthy();
    expect(panel().getByText('Documents')).toBeTruthy();
    expect(panel().queryByRole('checkbox', { name: 'Gate Operations' })).toBeNull();
    expect(panel().getByText('Can create departments and add members')).toBeTruthy();

    fireEvent.click(panel().getByRole('button', { name: 'Create department' }));
    expect(await panel().findByText('Department name is required')).toBeTruthy();
    expect(api.create).not.toHaveBeenCalled();

    fireEvent.change(panel().getByLabelText(/Department name/), { target: { value: ' Sales ' } });
    // Cross Hire builds on Fleet, so Fleet is ticked with it.
    fireEvent.click(panel().getByRole('checkbox', { name: 'Cross Hire' }));
    expect((panel().getByRole('checkbox', { name: 'Fleet' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(panel().getByRole('checkbox', { name: 'Team management' }));
    fireEvent.click(panel().getByRole('button', { name: 'Create department' }));
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
    expect(api.create.mock.calls[0][0]).toEqual({ name: 'Sales', appCodes: ['fleet', 'cross_hire', 'team'] });
    expect(typeof api.create.mock.calls[0][1]).toBe('string');
    await waitFor(() => expect(toast.toastSuccess).toHaveBeenCalledWith('Sales created'));
  });

  it('shows a duplicate name next to the field', async () => {
    api.create.mockRejectedValue(new ApiClientError({
      code: 'DUPLICATE', status: 409, message: 'A department with this name already exists', fieldErrors: { name: 'duplicate' },
    }));
    renderScreen(<DepartmentsPage />);
    fireEvent.click((await screen.findAllByRole('button', { name: /New department/ }))[0]);
    fireEvent.change(panel().getByLabelText(/Department name/), { target: { value: 'Sales' } });
    fireEvent.click(panel().getByRole('button', { name: 'Create department' }));
    expect(await panel().findByText('A department with this name already exists.')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'New department' })).toBeTruthy();
  });

  it('lists departments with plugins and members, edits one, and explains why one with members cannot be archived', async () => {
    api.list.mockResolvedValue({
      items: [dept('d-1', 'Sales', { appCodes: ['crm', 'team'], memberCount: 2 }), dept('d-2', 'Accounts', { appCodes: ['invoice'] })],
      appCodes: APP_CODES,
    });
    api.update.mockResolvedValue(dept('d-2', 'Finance', { appCodes: ['invoice'] }));
    api.archive.mockRejectedValue(new ApiClientError({
      code: 'BUSINESS_RULE', status: 422, message: 'This department still has 2 members; move them to another department first',
      fieldErrors: { members: 'in_use' },
    }));
    renderScreen(<DepartmentsPage />);
    const sales = within(await screen.findByTestId('department-d-1'));
    expect(sales.getByText('2 members')).toBeTruthy();
    expect(sales.getByText('CRM')).toBeTruthy();
    expect(sales.getByText('Team management')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Edit Accounts' }));
    const edit = within(screen.getByRole('dialog', { name: 'Edit Accounts' }));
    expect((edit.getByRole('checkbox', { name: 'Invoice' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.change(edit.getByLabelText(/Department name/), { target: { value: 'Finance' } });
    fireEvent.click(edit.getByRole('button', { name: 'Save department' }));
    await waitFor(() => expect(api.update).toHaveBeenCalledWith('d-2', 1, { name: 'Finance', appCodes: ['invoice'] }));

    fireEvent.click(screen.getByRole('button', { name: 'Archive Sales' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Archive department' }));
    await waitFor(() => expect(api.archive).toHaveBeenCalledWith('d-1', 1));
    expect((await screen.findByText(/still has 2 members; move them to another department first/))).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Go to Members' }).getAttribute('href')).toBe('/team/members');
  });
});
