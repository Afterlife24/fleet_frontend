// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { MqdRecord } from '@/types/collection';

const h = vi.hoisted(() => ({ update: vi.fn(), complete: vi.fn(), toastSuccess: vi.fn(), toastError: vi.fn() }));
vi.mock('@/lib/toast-helper', () => ({ toastSuccess: h.toastSuccess, toastError: h.toastError }));
vi.mock('@/hooks/useApiResources', () => ({ useSubmission: () => ({ id: () => 'sub-1', renew: () => undefined }) }));
vi.mock('@/hooks/api/useCollectionApi', () => ({
  MQD_FORM_SCHEMA_VERSION: 'v1',
  attachMqdPhoto: vi.fn(),
  fetchMqdReport: vi.fn(),
  useCollectionWorld: () => ({ data: { bookings: [{ id: 'b-1', reference: 'QT-20260012' }], notes: [] } }),
  useCreateMqdReport: () => ({ mutateAsync: vi.fn() }),
  useUpdateMqdReport: () => ({ mutateAsync: h.update }),
  useCompleteMqdReport: () => ({ mutateAsync: h.complete }),
}));

import { MQDDialog } from './MQDDialog';

class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal('ResizeObserver', ResizeObserverStub);

const record = (over: Partial<MqdRecord> = {}): MqdRecord => ({
  id: 'm-1', orgId: 'o', number: 'HMQD-20260001', bookingId: 'b-1', phase: 'HIRE', date: '2026-12-10', hirer: 'DEF Trading LLC',
  fields: { onHireJA: 'JKL', onHireHirer: 'DEF rep', onHireHirerSign: 'true', onHireDate: '2026-12-10' },
  photoKeys: [], signedStatus: 'Pending', createdAt: '', updatedAt: '', rowVersion: 3, ...over,
} as unknown as MqdRecord);
const dto = (over: object = {}) => ({
  id: 'm-1', number: 'HMQD-20260001', bookingId: 'b-1', bookingReference: 'QT-20260012', collectionNoteId: null, phase: 'HIRE',
  reportDate: '2026-12-10', hirerName: 'DEF Trading LLC', formSchemaVersion: 'v1', fields: {}, notes: null, status: 'Draft',
  completedAt: null, completedByName: null, createdAt: '', updatedAt: '', rowVersion: 4, ...over,
});

describe('MQDDialog save and complete', () => {
  beforeEach(() => {
    h.update.mockReset().mockResolvedValue(dto());
    h.complete.mockReset().mockResolvedValue(dto({ status: 'Completed', completedAt: '2026-12-10T09:00:00Z', rowVersion: 5 }));
    h.toastSuccess.mockReset();
    h.toastError.mockReset();
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('Save stores a partly filled MQD and does not complete it', async () => {
    render(<MQDDialog open onClose={() => undefined} record={record({ fields: {} })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(h.update).toHaveBeenCalledTimes(1));
    expect(h.complete).not.toHaveBeenCalled();
    await waitFor(() => expect(h.toastSuccess).toHaveBeenCalledWith(expect.stringMatching(/saved/i)));
  });

  it('Complete asks first; cancelling saves nothing', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<MQDDialog open onClose={() => undefined} record={record()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Complete MQD' }));
    await waitFor(() => expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/cannot be edited/)));
    expect(h.update).not.toHaveBeenCalled();
    expect(h.complete).not.toHaveBeenCalled();
  });

  it('Complete saves the latest values, then locks the MQD with the saved row version', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const onSaved = vi.fn();
    render(<MQDDialog open onClose={() => undefined} record={record()} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole('button', { name: 'Complete MQD' }));
    await waitFor(() => expect(h.complete).toHaveBeenCalledTimes(1));
    expect(h.update).toHaveBeenCalledTimes(1);
    expect(h.complete).toHaveBeenCalledWith({ id: 'm-1', rowVersion: 4 });
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(onSaved.mock.calls[0][0].completed).toBe(true);
  });

  it('Complete still needs the sign-off fields', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<MQDDialog open onClose={() => undefined} record={record({ fields: {} })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Complete MQD' }));
    await screen.findByText('Hirer signature required');
    expect(h.update).not.toHaveBeenCalled();
    expect(h.complete).not.toHaveBeenCalled();
  });

  it('a completed MQD opens read-only with only Close', () => {
    render(<MQDDialog open onClose={() => undefined} record={record({ completed: true, completedByName: 'Yza Supervisor', completedAt: '2026-12-10T09:00:00Z' })} />);
    expect(screen.getByTestId('mqd-completed').textContent).toMatch(/Completed.*Yza Supervisor.*cannot be edited/);
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Complete MQD' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Close' }).some((b) => b.textContent === 'Close')).toBe(true);
    const date = document.querySelector('input[type="date"]') as HTMLInputElement;
    expect(date.closest('fieldset')?.disabled).toBe(true);
  });
});
