// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { InspectionDto } from '@/services/api/gate';
import type { MqdRecord } from '@/types/collection';

const h = vi.hoisted(() => ({ update: vi.fn(), scan: vi.fn(), can: { write: true } }));

const insp = (over: Partial<InspectionDto>): InspectionDto => ({
  id: 'i-1', reference: 'INS-0001', machineId: 'm-1', fleetNo: 'F-001', branchId: 'br-1', bookingId: 'b-1', gateMovementId: 'gm-1',
  inspectorUserId: null, inspectionType: 'Return Intake', checklistVersion: 'v1', status: 'Pending', scheduledOn: null, startedAt: null,
  completedAt: null, overallResult: null, machineHours: null, fuelPercent: null, notes: null, holdReleasedBy: null, holdReleasedAt: null,
  holdReleaseReason: null, evidenceCount: 0, createdAt: '2026-12-20T08:00:00Z', updatedAt: '2026-12-20T08:00:00Z', rowVersion: 2, ...over,
});
const mqd = (over: Partial<MqdRecord>) => ({ id: 'q-1', number: 'MQD-0001', bookingId: 'b-1', phase: 'HIRE', completed: false, ...over }) as MqdRecord;

const INSPECTIONS = [
  insp({}), // MQD complete, Pending
  insp({ id: 'i-2', reference: 'INS-0002', machineId: 'm-2', fleetNo: 'F-002', bookingId: 'b-2', status: 'In Progress', notes: 'Washed, replaced filter' }), // MQD waiting
  insp({ id: 'i-3', reference: 'INS-0003', machineId: 'm-3', fleetNo: 'F-003', bookingId: 'b-3' }), // no MQD
  insp({ id: 'i-4', reference: 'INS-0004', machineId: 'm-4', fleetNo: 'F-004', bookingId: 'b-4', status: 'Passed', completedAt: '2026-12-21T10:30:00Z', notes: 'All good' }),
];
const MQDS = [
  mqd({}),
  mqd({ id: 'q-1c', number: 'MQD-0005', bookingId: 'b-1', phase: 'COLLECTION', completed: false }),
  mqd({ id: 'q-1h', bookingId: 'b-1', completed: true }),
  mqd({ id: 'q-2', number: 'MQD-0002', bookingId: 'b-2', completed: false }),
  // A completed COLLECTION MQD does not count while the hire has a HIRE MQD.
  mqd({ id: 'q-2c', number: 'MQD-0006', bookingId: 'b-2', phase: 'COLLECTION', completed: true }),
  mqd({ id: 'q-4', number: 'MQD-0004', bookingId: 'b-4', completed: true }),
];

vi.mock('@/components/common/ApiStatus', () => ({
  ApiSessionGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  ApiErrorNotice: ({ error }: { error: unknown }) => <div data-testid="api-error">{String((error as Error)?.message ?? error)}</div>,
}));
vi.mock('@/features/gate/QrScanner', () => ({
  QrScanner: ({ onDecode }: { onDecode: (t: string) => void }) => (
    <button type="button" onClick={() => onDecode('AXLEOPS-FLEET:org-1:m-1:F-001')}>fake camera scan</button>
  ),
}));
vi.mock('@/lib/toast-helper', () => ({ toastSuccess: vi.fn(), toastError: vi.fn() }));
vi.mock('@/hooks/useApiResources', () => ({
  useFleetMachines: () => ({
    data: [1, 2, 3, 4].map((n) => ({ id: `m-${n}`, fleetNo: `F-00${n}`, assetNumber: `A-${n}`, make: 'JLG', model: `${n}00S` })),
  }),
}));
vi.mock('@/hooks/api/useCollectionApi', () => ({
  useCollectionWorld: () => ({ data: { notes: [], mqds: MQDS }, isError: false }),
}));
vi.mock('@/hooks/api/useGateApi', () => ({
  useCan: () => h.can.write,
  useReturnIntakes: () => ({ data: INSPECTIONS, isLoading: false, isError: false }),
  useUpdateInspection: () => ({ mutateAsync: h.update, isPending: false }),
  useCompleteInspectionScan: () => ({ mutateAsync: h.scan, isPending: false, reset: vi.fn() }),
}));

import { ReturnInspectionsPage } from './ReturnInspectionsPage';
import { mqdForBooking } from './returnInspection';

class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal('ResizeObserver', ResizeObserverStub);

const row = (ref: string) => screen.getByText(ref).closest('tr') as HTMLElement;
const tableRefs = () => screen.queryAllByText(/^INS-000\d$/).map((e) => e.textContent);
const chip = (label: string) => within(screen.getByRole('group', { name: 'Quick filters' })).getByRole('button', { name: new RegExp(`^${label}`) });

describe('Inspection page', () => {
  beforeEach(() => { h.update.mockReset(); h.scan.mockReset(); h.can.write = true; });
  afterEach(cleanup);

  it('lists the return inspections with fleet, MQD state and Pending / Done labels', () => {
    render(<ReturnInspectionsPage />);
    expect(screen.getByRole('heading', { name: 'Inspection' })).toBeTruthy();
    const headers = screen.getAllByRole('columnheader').map((c) => c.textContent?.trim());
    expect(headers).toEqual(expect.arrayContaining(['Reference', 'Fleet', 'Arrived', 'MQD', 'Status', 'Notes']));
    expect(within(row('INS-0001')).getByText('F-001')).toBeTruthy();
    expect(within(row('INS-0001')).getByText('JLG 100S')).toBeTruthy();
    expect(within(row('INS-0001')).getByText('Complete')).toBeTruthy();
    expect(within(row('INS-0001')).getByText('Pending')).toBeTruthy();
    expect(within(row('INS-0002')).getByText('Waiting for Off Hire').closest('a')?.getAttribute('href')).toBe('/mqd');
    expect(within(row('INS-0002')).getByText('Pending')).toBeTruthy();
    expect(within(row('INS-0003')).getByText('No MQD')).toBeTruthy();
    expect(within(row('INS-0004')).getByText('Done')).toBeTruthy();
    expect(within(row('INS-0004')).getByText('All good')).toBeTruthy();
  });

  it('filters Pending, Done and MQD not complete', () => {
    render(<ReturnInspectionsPage />);
    fireEvent.click(chip('Pending'));
    expect(tableRefs()).toEqual(['INS-0001', 'INS-0002', 'INS-0003']);
    fireEvent.click(chip('Done'));
    expect(tableRefs()).toEqual(['INS-0004']);
    fireEvent.click(chip('MQD not complete'));
    expect(tableRefs()).toEqual(['INS-0002', 'INS-0003']);
  });

  it('saves the notes with the row version', async () => {
    h.update.mockResolvedValue(insp({ notes: 'Cleaned bucket' }));
    render(<ReturnInspectionsPage />);
    fireEvent.click(row('INS-0001'));
    const detail = screen.getByTestId('inspection-detail');
    const notes = within(detail).getByLabelText('Notes and remarks');
    expect(notes.getAttribute('placeholder')).toBe('Cleaning, repairs, parts replaced, anything found');
    fireEvent.change(notes, { target: { value: 'Cleaned bucket' } });
    fireEvent.click(within(detail).getByRole('button', { name: 'Save notes' }));
    await waitFor(() => expect(h.update).toHaveBeenCalledWith({ id: 'i-1', rowVersion: 2, patch: { notes: 'Cleaned bucket' } }));
    expect(within(detail).getByRole('button', { name: /Scan machine QR to finish/ }).hasAttribute('disabled')).toBe(false);
  });

  it('cannot finish while the MQD is not complete, and says why', () => {
    render(<ReturnInspectionsPage />);
    fireEvent.click(row('INS-0002'));
    let detail = screen.getByTestId('inspection-detail');
    expect(within(detail).getByRole('button', { name: /Scan machine QR to finish/ }).hasAttribute('disabled')).toBe(true);
    expect(within(detail).getByTestId('finish-hint').textContent).toContain('MQD MQD-0002 is waiting for the Off Hire photos and details');
    expect(within(detail).getByText('Open MQD').getAttribute('href')).toBe('/mqd');
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(row('INS-0003'));
    detail = screen.getByTestId('inspection-detail');
    expect(within(detail).getByRole('button', { name: /Scan machine QR to finish/ }).hasAttribute('disabled')).toBe(true);
    expect(within(detail).getByTestId('finish-hint').textContent).toContain('There is no MQD for this hire');
  });

  it('shows a done inspection read-only with its completed time', () => {
    render(<ReturnInspectionsPage />);
    fireEvent.click(row('INS-0004'));
    const detail = screen.getByTestId('inspection-detail');
    expect((within(detail).getByLabelText('Notes and remarks') as HTMLTextAreaElement).disabled).toBe(true);
    expect(within(detail).queryByRole('button', { name: 'Save notes' })).toBeNull();
    expect(within(detail).queryByRole('button', { name: /Scan machine QR to finish/ })).toBeNull();
    expect(within(detail).getByText(/Inspection done on/)).toBeTruthy();
  });

  it('finishes from the detail with the typed notes and shows the machine Available', async () => {
    h.scan.mockResolvedValue({
      inspection: insp({ status: 'Passed' }),
      machine: { id: 'm-1', fleetNo: 'F-001', operationalStatus: 'Available', readinessStatus: 'READY' },
    });
    render(<ReturnInspectionsPage />);
    fireEvent.click(row('INS-0001'));
    const detail = screen.getByTestId('inspection-detail');
    fireEvent.change(within(detail).getByLabelText('Notes and remarks'), { target: { value: 'Greased pins' } });
    fireEvent.click(within(detail).getByRole('button', { name: /Scan machine QR to finish/ }));
    const dialog = await screen.findByTestId('finish-inspection-dialog');
    expect(within(dialog).getByText('Finish inspection')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'fake camera scan' }));
    await waitFor(() => expect(h.scan).toHaveBeenCalledWith({ payload: 'AXLEOPS-FLEET:org-1:m-1:F-001', notes: 'Greased pins' }));
    const done = await screen.findByTestId('inspection-done');
    expect(done.textContent).toContain('F-001 is Available');
    expect(done.textContent).toContain('Inspection INS-0001 done');
  });

  it('header scan sends no notes and shows the server refusal; Scan another starts again', async () => {
    h.scan.mockRejectedValueOnce(new Error('Complete the MQD first: MQD MQD-0002 is waiting for the Off Hire photos and details'));
    render(<ReturnInspectionsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Scan machine QR/ }));
    const dialog = await screen.findByTestId('finish-inspection-dialog');
    fireEvent.change(within(dialog).getByLabelText('Or paste the QR text'), { target: { value: ' AXLEOPS-FLEET:org-1:m-2:F-002 ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Finish' }));
    await waitFor(() => expect(h.scan).toHaveBeenCalledWith({ payload: 'AXLEOPS-FLEET:org-1:m-2:F-002' }));
    expect((await within(dialog).findByTestId('api-error')).textContent)
      .toBe('Complete the MQD first: MQD MQD-0002 is waiting for the Off Hire photos and details');
    expect(screen.queryByTestId('inspection-done')).toBeNull();

    h.scan.mockResolvedValueOnce({
      inspection: insp({ id: 'i-9', reference: 'INS-0009', status: 'Passed' }),
      machine: { id: 'm-9', fleetNo: 'F-009', operationalStatus: 'Available', readinessStatus: 'READY' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'fake camera scan' }));
    expect((await screen.findByTestId('inspection-done')).textContent).toContain('F-009 is Available');
    fireEvent.click(screen.getByRole('button', { name: 'Scan another' }));
    expect(screen.queryByTestId('inspection-done')).toBeNull();
    expect(screen.getByLabelText('Or paste the QR text')).toBeTruthy();
  });
});

describe('mqdForBooking', () => {
  it('uses the hire MQD, or any completed MQD of the booking when there is no hire MQD', () => {
    expect(mqdForBooking(null, MQDS).state).toBe('none');
    expect(mqdForBooking('b-1', MQDS).state).toBe('complete');
    expect(mqdForBooking('b-2', MQDS)).toEqual({ state: 'waiting', number: 'MQD-0002' });
    expect(mqdForBooking('b-5', [mqd({ bookingId: 'b-5', phase: undefined, completed: true, number: 'MQD-0009' })]))
      .toEqual({ state: 'complete', number: 'MQD-0009' });
    expect(mqdForBooking('b-6', [mqd({ bookingId: 'b-6', phase: 'COLLECTION', completed: false })]).state).toBe('waiting');
  });
});
