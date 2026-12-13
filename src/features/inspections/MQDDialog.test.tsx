// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { MqdRecord } from '@/types/collection';
const h = vi.hoisted(() => ({
  update: vi.fn(), complete: vi.fn(), toastSuccess: vi.fn(), toastError: vi.fn(),
  evidence: [] as { id: string; fileId: string; photoRole: string }[],
}));
vi.mock('@/lib/toast-helper', () => ({ toastSuccess: h.toastSuccess, toastError: h.toastError }));
vi.mock('@/hooks/useApiResources', () => ({ useSubmission: () => ({ id: () => 'sub-1', renew: () => undefined }) }));
vi.mock('@/hooks/api/useCollectionApi', () => ({
  MQD_FORM_SCHEMA_VERSION: 'v1',
  attachMqdPhoto: vi.fn(),
  fetchMqdReport: vi.fn(),
  openStoredFile: vi.fn(),
  useMqdEvidence: () => ({ data: { items: h.evidence }, refetch: vi.fn() }),
  useCollectionWorld: () => ({ data: { bookings: [{ id: 'b-1', reference: 'QT-20260012' }], notes: [] } }),
  useCreateMqdReport: () => ({ mutateAsync: vi.fn() }),
  useUpdateMqdReport: () => ({ mutateAsync: h.update }),
  useCompleteMqdReport: () => ({ mutateAsync: h.complete }),
}));
import { MQDDialog } from './MQDDialog';
class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal('ResizeObserver', ResizeObserverStub);
const ON_HIRE = { onHireJA: 'JKL', onHireHirer: 'DEF rep', onHireHirerSign: 'true', onHireDate: '2026-12-10' };
/** An MQD whose On Hire was saved (and locked): the Off Hire stage. */
const offHireRecord = (over: Partial<MqdRecord> = {}) => record({ fields: { ...ON_HIRE, onHireSaved: 'true' }, ...over });
const record = (over: Partial<MqdRecord> = {}): MqdRecord => ({
  id: 'm-1', orgId: 'o', number: 'HMQD-20260001', bookingId: 'b-1', phase: 'HIRE', date: '2026-12-10', hirer: 'DEF Trading LLC',
  fields: { ...ON_HIRE },
  photoKeys: [], signedStatus: 'Pending', createdAt: '', updatedAt: '', rowVersion: 3, ...over,
} as unknown as MqdRecord);
const dto = (over: object = {}) => ({
  id: 'm-1', number: 'HMQD-20260001', bookingId: 'b-1', bookingReference: 'QT-20260012', collectionNoteId: null, phase: 'HIRE',
  reportDate: '2026-12-10', hirerName: 'DEF Trading LLC', formSchemaVersion: 'v1', fields: {}, notes: null, status: 'Draft',
  completedAt: null, completedByName: null, createdAt: '', updatedAt: '', rowVersion: 4, ...over,
});
describe('MQDDialog On Hire, Off Hire and Complete', () => {
  beforeEach(() => {
    h.update.mockReset().mockResolvedValue(dto());
    h.complete.mockReset().mockResolvedValue(dto({ status: 'Completed', completedAt: '2026-12-10T09:00:00Z', rowVersion: 5 }));
    h.toastSuccess.mockReset();
    h.toastError.mockReset();
    h.evidence.length = 0;
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });
  it('before On Hire is saved there is no Complete button and no Off Hire block', () => {
    render(<MQDDialog open onClose={() => undefined} record={record()} />);
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Complete MQD' })).toBeNull();
    expect(screen.queryByTestId('mqd-offhire')).toBeNull();
  });
  it('the first Save asks, stores On Hire, then locks it with onHireSaved', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const onSaved = vi.fn();
    render(<MQDDialog open onClose={() => undefined} record={record()} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(h.update).toHaveBeenCalledTimes(2));
    expect(h.update.mock.calls[0][0].patch.fields.onHireSaved).toBeUndefined();
    expect(h.update.mock.calls[1][0]).toMatchObject({ id: 'm-1', rowVersion: 4 });
    expect(h.update.mock.calls[1][0].patch.fields.onHireSaved).toBe('true');
    expect(h.complete).not.toHaveBeenCalled();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });
  it('cancelling the lock confirmation saves nothing', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<MQDDialog open onClose={() => undefined} record={record()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(window.confirm).toHaveBeenCalled());
    expect(h.update).not.toHaveBeenCalled();
  });
  it('the first Save needs the On Hire details', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<MQDDialog open onClose={() => undefined} record={record({ fields: {} })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Hirer signature required');
    expect(h.update).not.toHaveBeenCalled();
  });
  it('once On Hire is saved: On Hire is read-only, stored photos are view-only, Off Hire opens', () => {
    h.evidence.push({ id: 'e1', fileId: 'f1', photoRole: 'photoBodyLeft' });
    render(<MQDDialog open onClose={() => undefined} record={offHireRecord()} />);
    const date = document.querySelector('input[type="date"]') as HTMLInputElement;
    expect(date.closest('fieldset')?.disabled).toBe(true);
    expect(screen.getAllByRole('button', { name: /View photo/ })).toHaveLength(1);
    expect(screen.getByTestId('mqd-offhire')).toBeTruthy();
    // 10 Off Hire pickers (the On Hire ones are replaced by View / No photo)
    expect(document.querySelectorAll('input[type="file"]:not([disabled])')).toHaveLength(10);
  });
  it('Save in the Off Hire stage stores values without completing or touching On Hire', async () => {
    render(<MQDDialog open onClose={() => undefined} record={offHireRecord()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(h.update).toHaveBeenCalledTimes(1));
    expect(h.update.mock.calls[0][0].patch.fields.onHireSaved).toBe('true');
    expect(h.complete).not.toHaveBeenCalled();
    await waitFor(() => expect(h.toastSuccess).toHaveBeenCalledWith(expect.stringMatching(/saved/i)));
  });
  it('Complete needs at least one Off Hire image', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<MQDDialog open onClose={() => undefined} record={offHireRecord()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Complete MQD' }));
    await waitFor(() => expect(h.toastError).toHaveBeenCalledWith(expect.stringMatching(/Off Hire image/)));
    expect(confirm).not.toHaveBeenCalled();
    expect(h.update).not.toHaveBeenCalled();
    expect(h.complete).not.toHaveBeenCalled();
  });
  it('Complete asks first; cancelling saves nothing', async () => {
    h.evidence.push({ id: 'e2', fileId: 'f2', photoRole: 'off_photoBodyLeft' });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<MQDDialog open onClose={() => undefined} record={offHireRecord()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Complete MQD' }));
    await waitFor(() => expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/cannot be edited/)));
    expect(h.update).not.toHaveBeenCalled();
    expect(h.complete).not.toHaveBeenCalled();
  });
  it('Complete saves the latest values, then locks the MQD with the saved row version', async () => {
    h.evidence.push({ id: 'e2', fileId: 'f2', photoRole: 'off_photoBodyLeft' });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const onSaved = vi.fn();
    render(<MQDDialog open onClose={() => undefined} record={offHireRecord()} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole('button', { name: 'Complete MQD' }));
    await waitFor(() => expect(h.complete).toHaveBeenCalledTimes(1));
    expect(h.update).toHaveBeenCalledTimes(1);
    expect(h.complete).toHaveBeenCalledWith({ id: 'm-1', rowVersion: 4 });
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(onSaved.mock.calls[0][0].completed).toBe(true);
  });
  it('a completed MQD opens read-only with only Close', () => {
    render(<MQDDialog open onClose={() => undefined} record={offHireRecord({ completed: true, completedByName: 'Yza Supervisor', completedAt: '2026-12-10T09:00:00Z' })} />);
    expect(screen.getByTestId('mqd-completed').textContent).toMatch(/Completed.*Yza Supervisor.*cannot be edited/);
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Complete MQD' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Close' }).some((b) => b.textContent === 'Close')).toBe(true);
    const date = document.querySelector('input[type="date"]') as HTMLInputElement;
    expect(date.closest('fieldset')?.disabled).toBe(true);
    expect(document.querySelectorAll('input[type="file"]:not([disabled])')).toHaveLength(0);
  });
});
