// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
vi.mock('@/lib/toast-helper', () => ({ toastSuccess: vi.fn(), toastError: vi.fn(), toastInfo: vi.fn(), toastWarning: vi.fn() }));
const api = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn() }));
vi.mock('@/services/api/machineModels', () => ({ machineModelsApi: api }));
import { useSessionStore } from '@/services/api/session';
import { modelDto, page, renderScreen, setSessionReady } from '@/test-support/apiScreens';
import { ModelsPage } from './ModelsPage';

const grant = (perms: string[]) => useSessionStore.setState((s) => ({ session: s.session && { ...s.session, permissions: perms } }));

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  setSessionReady();
  grant(['machines.write']);
  api.list.mockResolvedValue(page([modelDto('m-1', 'JLG', '600AJ')]));
});

describe('Models page (API)', () => {
  it('lists the models from the server', async () => {
    renderScreen(<ModelsPage />);
    expect(await screen.findByText('JLG 600AJ')).toBeTruthy();
  });
  it('validates and creates a model on the server', async () => {
    api.create.mockResolvedValue(modelDto('m-2', 'Genie', 'GS-1930'));
    renderScreen(<ModelsPage />);
    await screen.findByText('JLG 600AJ');
    fireEvent.click(screen.getByRole('button', { name: /Add Model/ }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Add Model' }).at(-1)!);
    expect(await screen.findByText('Make is required')).toBeTruthy();
    expect(api.create).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/^Make/), { target: { value: 'Genie' } });
    fireEvent.change(screen.getByLabelText(/^Model/), { target: { value: 'GS-1930' } });
    fireEvent.change(screen.getByLabelText(/^Category/), { target: { value: 'Scissor Lift' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Add Model' }).at(-1)!);
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
    expect(api.create.mock.calls[0][0]).toMatchObject({ make: 'Genie', model: 'GS-1930', category: 'Scissor Lift' });
  });
  it('hides Add and Edit without machines.write', async () => {
    grant([]);
    renderScreen(<ModelsPage />);
    await screen.findByText('JLG 600AJ');
    expect(screen.queryByRole('button', { name: /Add Model/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit JLG 600AJ' })).toBeNull();
  });
});
