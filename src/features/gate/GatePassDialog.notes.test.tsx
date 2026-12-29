// @vitest-environment jsdom
import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';

const toasts = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), warning: vi.fn() }));
// Driver and vehicle dropdowns read the Transport lists.
vi.mock('@/hooks/api/useTransportApi', () => ({
  useApiDrivers: () => ({ isLoading: false, data: ['Ali', 'Omar', 'KLM'].map((name, i) => ({ id: `d-${i}`, name, phone: '+971 50 000 000' + i })) }),
  useApiTransportVehicles: () => ({ isLoading: false, data: [{ id: 'v-1', registrationNo: 'ABC-1234', vehicleType: 'Low Bed' }] }),
}));vi.mock('@/lib/toast-helper', () => ({
  toastSuccess: toasts.success, toastError: toasts.error, toastWarning: toasts.warning, toastInfo: vi.fn(),
}));

const state = vi.hoisted(() => ({ scanPayload: 'AXLEOPS-FLEET:org-1:m-1:F-1', machines: [] as unknown[] }));
const api = vi.hoisted(() => ({
  gate: { list: vi.fn(), get: vi.fn(), create: vi.fn(), approve: vi.fn(), cancel: vi.fn(), complete: vi.fn(), resolveQr: vi.fn() },
  inspections: { list: vi.fn(), get: vi.fn() },
  bookings: { list: vi.fn(), get: vi.fn() },
  evidence: { list: vi.fn(), create: vi.fn() },
}));
vi.mock('@/services/api/gate', () => ({ gateApi: api.gate, inspectionsApi: api.inspections }));
vi.mock('@/services/api/bookings', () => ({ bookingsApi: api.bookings }));
vi.mock('@/services/api/documents', () => ({ documentsApi: { generate: vi.fn() }, evidenceApi: api.evidence }));
vi.mock('@/services/api/files', () => ({ filesApi: { upload: vi.fn(), get: vi.fn() } }));
vi.mock('@/services/gatePassPdf', () => ({ gatePassPdf: vi.fn() }));
vi.mock('@/hooks/useApiResources', async (orig) => ({
  ...(await orig<typeof import('@/hooks/useApiResources')>()),
  useFleetMachines: () => ({ data: state.machines, isLoading: false }),
}));

// The camera is not available in jsdom: the mock offers a button that "decodes" the current payload.
vi.mock('./QrScanner', () => ({
  QrScanner: ({ active, onDecode }: { active: boolean; onDecode: (text: string) => void }) =>
    active ? <button type="button" onClick={() => onDecode(state.scanPayload)}>Simulate scan</button> : null,
}));

// Radix Select cannot be driven in jsdom (pointer capture, portals). A native <select> keeps the same contract and
// the aria-label of the trigger.
vi.mock('@/components/ui/select', () => {
  type Props = { value?: string; onValueChange?: (v: string) => void; children?: ReactNode };
  const Trigger = (props: { 'aria-label'?: string; children?: ReactNode }) => (props.children ? null : null);
  const Content = ({ children }: { children?: ReactNode }) => <>{children}</>;
  const Item = ({ value, children, disabled }: { value: string; children?: ReactNode; disabled?: boolean }) => (
    <option value={value} disabled={disabled}>{children}</option>
  );
  const Select = ({ value, onValueChange, children }: Props) => {
    const parts = Children.toArray(children).filter(isValidElement) as ReactElement<{ 'aria-label'?: string; children?: ReactNode }>[];
    const trigger = parts.find((c) => c.type === Trigger);
    const content = parts.find((c) => c.type === Content);
    return (
      <select aria-label={trigger?.props['aria-label']} value={value ?? ''} onChange={(e) => onValueChange?.(e.target.value)}>
        <option value="" />
        {content?.props.children}
      </select>
    );
  };
  return { Select, SelectTrigger: Trigger, SelectContent: Content, SelectItem: Item, SelectValue: () => null };
});

import { useSessionStore } from '@/services/api/session';
import type { GatePassDto, ResolveQrDto } from '@/services/api/gate';
import type { BookingDto } from '@/services/api/bookings';
import { page, renderScreen, setSessionReady } from '@/test-support/apiScreens';
import { GatePassDialog } from './GatePassDialog';

const TS = '2026-01-10T08:00:00.000Z';
const machine = { id: 'm-1', fleetNo: 'F-1', assetNo: 'A-1', branchId: 'b-1', operationalStatus: 'Available', readinessStatus: 'READY', currentLocation: 'Yard', active: true, rowVersion: 1 };
const resolved = (over: Partial<ResolveQrDto> = {}): ResolveQrDto => ({
  kind: 'FLEET', machine, pass: null, openPasses: [], candidateBooking: null, candidateCollectionNote: null, manualSelectionRequired: false, ...over,
});
const createdPass = { id: 'gp-1', reference: 'GP-2026-0001' } as GatePassDto;
const booking = (id: string, over: Partial<BookingDto> = {}): BookingDto => ({
  id, reference: `BK-${id}`, branchId: 'b-1', branchName: 'Dubai', machineId: 'm-1', assetNo: 'A-1', fleetNo: 'F-1', machineModel: 'JLG',
  customerId: 'c-1', customerName: 'ABC Co', hireAgreementId: null, agreementNo: null, lpoId: null, startDate: '2026-01-01',
  endDate: '2026-02-01', status: 'On Hire', deliveryAddress: 'x', contactPhone: '', operatorRequired: false, dailyRate: '1', totalValue: '1',
  quoted: false, haSent: false, haReceived: false, reserved: false, onHireAt: TS, departedAt: TS, offHireRequestedAt: null,
  collectedAt: null, returnedAt: null, physicallyOccupied: true, notes: null, createdAt: TS, updatedAt: TS, rowVersion: 1, ...over,
});

function setPermissions(permissions: string[]) {
  useSessionStore.setState((s) => ({ session: s.session ? { ...s.session, permissions } : s.session }));
}
const renderDialog = () => {
  const onClose = vi.fn();
  const onOpenPass = vi.fn();
  renderScreen(<GatePassDialog open onClose={onClose} onOpenPass={onOpenPass} />);
  return { onClose, onOpenPass };
};
async function scan() {
  fireEvent.click(await screen.findByRole('button', { name: 'Simulate scan' }));
  return screen.findByTestId('scan-result');
}
function fillDriverAndDestination(destination = 'Customer site') {
  fireEvent.change(screen.getByLabelText(/Driver/), { target: { value: 'Ali' } });
  fireEvent.change(screen.getByLabelText(/Destination/), { target: { value: destination } });
}
const createButton = () => screen.getByRole('button', { name: 'Create Gate Pass' }) as HTMLButtonElement;

beforeEach(() => {
  vi.clearAllMocks();
  setSessionReady();
  setPermissions(['gate.read', 'gate.write']);
  state.scanPayload = 'AXLEOPS-FLEET:org-1:m-1:F-1';
  state.machines = [{ id: 'm-1', fleetNo: 'F-1', assetNumber: 'A-1', make: 'JLG', model: '660SJ' }];
  api.gate.resolveQr.mockResolvedValue(resolved());
  api.gate.create.mockResolvedValue(createdPass);
  api.bookings.list.mockResolvedValue(page([booking('1')]));
  api.evidence.list.mockResolvedValue({ items: [] });
});
afterEach(cleanup);


const gateBooking = (id: string, over: Record<string, unknown> = {}) => ({
  id, reference: `BK-${id}`, machineId: 'm-1', branchId: 'b-1', customerId: 'c-1', status: 'On Hire', startDate: '2026-01-01',
  endDate: '2026-02-01', departedAt: TS, returnedAt: null, rowVersion: 1, ...over,
});
const CN_QR = 'AXLEOPS-CN:org-1:cn-1:CN-2026-0007:F-1';
const DN_QR = 'AXLEOPS-DN:org-1:dn-1:QT-1:2026-01-01:F-1';

describe('GatePassDialog collection and delivery note QR', () => {
  it('a collection note QR pre-selects a customer return IN with the note booking and sends the note QR', async () => {
    state.scanPayload = CN_QR;
    api.gate.resolveQr.mockResolvedValue(resolved({
      kind: 'COLLECTION_NOTE', suggestedDirection: 'IN', candidateBooking: gateBooking('1'),
      candidateCollectionNote: { id: 'cn-1', number: 'CN-2026-0007', bookingId: '1', machineId: 'm-1', status: 'Picked Up', scheduledCollectionAt: null, rowVersion: 2 },
    }));
    api.bookings.list.mockResolvedValue(page([booking('1'), booking('2')]));
    const { onOpenPass } = renderDialog();
    const result = await scan();
    expect(screen.getByTestId('scan-source').textContent).toContain('Collection note CN-2026-0007 scanned');
    expect(result.textContent).toContain('F-1');
    expect((screen.getByLabelText('Movement purpose') as HTMLSelectElement).value).toBe('CUSTOMER_RETURN');
    expect(screen.getByText('IN', { selector: 'strong' })).toBeTruthy();
    await waitFor(() => expect((screen.getByLabelText('Booking') as HTMLSelectElement).value).toBe('1'));
    // Only the note's booking can be chosen.
    expect(screen.queryByRole('option', { name: /BK-2/ })).toBeNull();
    expect((screen.getByLabelText(/Destination/) as HTMLInputElement).value).toBe('Yard');
    fireEvent.change(screen.getByLabelText(/Driver/), { target: { value: 'Ali' } });
    fireEvent.click(createButton());
    await waitFor(() => expect(api.gate.create).toHaveBeenCalledTimes(1));
    expect(api.gate.create.mock.calls[0][0]).toMatchObject({
      captureMethod: 'QR', qrPayload: CN_QR, direction: 'IN', movementPurpose: 'CUSTOMER_RETURN',
      machineId: 'm-1', bookingId: '1', collectionNoteId: 'cn-1',
    });
    await waitFor(() => expect(onOpenPass).toHaveBeenCalledWith('gp-1'));
  });

  it('a delivery note QR pre-selects a customer hire OUT with the note booking', async () => {
    state.scanPayload = DN_QR;
    api.gate.resolveQr.mockResolvedValue(resolved({
      kind: 'DELIVERY_NOTE', suggestedDirection: 'OUT', candidateBooking: gateBooking('3', { status: 'Approved', departedAt: null }),
    }));
    api.bookings.list.mockResolvedValue(page([booking('3', { status: 'Approved', departedAt: null, onHireAt: null, physicallyOccupied: false })]));
    renderDialog();
    await scan();
    expect(screen.getByTestId('scan-source').textContent).toContain('Delivery note scanned');
    expect((screen.getByLabelText('Movement purpose') as HTMLSelectElement).value).toBe('CUSTOMER_HIRE');
    expect(screen.getByText('OUT', { selector: 'strong' })).toBeTruthy();
    await waitFor(() => expect((screen.getByLabelText('Booking') as HTMLSelectElement).value).toBe('3'));
    fillDriverAndDestination('Customer site');
    fireEvent.click(createButton());
    await waitFor(() => expect(api.gate.create).toHaveBeenCalledTimes(1));
    expect(api.gate.create.mock.calls[0][0]).toMatchObject({
      captureMethod: 'QR', qrPayload: DN_QR, direction: 'OUT', movementPurpose: 'CUSTOMER_HIRE', machineId: 'm-1', bookingId: '3', collectionNoteId: null,
    });
  });

  it('shows the PHI machine status as Inspection', async () => {
    api.gate.resolveQr.mockResolvedValue(resolved({ machine: { ...machine, operationalStatus: 'PHI' } }));
    renderDialog();
    const result = await scan();
    expect(result.textContent).toContain('Inspection');
    expect(result.textContent).not.toContain('PHI');
  });
});
