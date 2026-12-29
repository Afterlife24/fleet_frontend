// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { CollectionBundleDto, CollectionNoteDto } from '@/services/api/collection';
import type { CollectionNote } from '@/types/collection';

const h = vi.hoisted(() => ({ confirm: vi.fn(), reset: vi.fn(), payload: '' }));
vi.mock('@/hooks/api/useCollectionApi', () => ({
  useConfirmCollectionScan: () => ({ mutateAsync: h.confirm, isPending: false, reset: h.reset }),
}));
vi.mock('@/lib/toast-helper', () => ({ toastSuccess: vi.fn(), toastError: vi.fn() }));
// The camera is not available in jsdom: the mock offers a button that "decodes" the current payload.
vi.mock('@/features/gate/QrScanner', () => ({
  QrScanner: ({ active, onDecode }: { active: boolean; onDecode: (text: string) => void }) =>
    active ? <button type="button" onClick={() => onDecode(h.payload)}>Simulate scan</button> : null,
}));

import { ApiClientError } from '@/services/api/http';
import { ScanPickupDialog, fleetNoFromCollectionQr } from './ScanPickupDialog';

const QR = 'AXLEOPS-CN:org-1:cn-1:CN-2026-0007:XYZ-007';
const noteDto = (over: Partial<CollectionNoteDto> = {}): CollectionNoteDto => ({
  id: 'cn-1', number: 'CN-2026-0007', bookingId: 'b-1', machineId: 'm-1', branchId: 'br-1', relatedInvoiceId: null,
  noteDate: '2026-12-20', collectionAddress: 'Site A', driverName: 'Ali', vehicleText: 'ABC-1234', status: 'Picked Up',
  scheduledCollectionAt: null, pickedUpAt: '2026-12-20T07:30:00.000Z', collectedMovementId: null, collectedAt: null, closedAt: null,
  remarks: null, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-20T07:30:00Z', rowVersion: 5,
  pickedUpByName: 'Sam Supervisor', pickupMethod: 'QR_SCAN', qrPayload: QR, ...over,
});
const bundle = (over: Partial<CollectionNoteDto> = {}): CollectionBundleDto => ({
  collectionNote: noteDto(over), mqdReport: null, serviceReport: null, transportJob: null,
});
const listed = { id: 'cn-1', number: 'CN-2026-0007', customerName: 'DEF Trading LLC', fleetNo: 'XYZ-007' } as CollectionNote;
const unprocessable = (message: string) => new ApiClientError({ code: 'UNPROCESSABLE', message, status: 422, correlationId: 'c-1' });

const renderDialog = (notes?: CollectionNote[]) => {
  const onClose = vi.fn();
  render(<ScanPickupDialog open onClose={onClose} notes={notes} />);
  return { onClose };
};

beforeEach(() => {
  h.confirm.mockReset();
  h.reset.mockReset();
  h.payload = QR;
});
afterEach(cleanup);

describe('ScanPickupDialog', () => {
  it('shows the title and the scanner first, then the paste fallback', () => {
    renderDialog();
    expect(screen.getByText('Confirm pickup')).toBeTruthy();
    expect(screen.getByText('Scan the QR code on the collection note at the customer site.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Simulate scan' })).toBeTruthy();
    expect(screen.getByLabelText(/Or paste the QR text/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Confirm' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('a scan confirms the pickup and shows the note, customer, fleet, time and who', async () => {
    h.confirm.mockResolvedValue(bundle());
    renderDialog([listed]);
    fireEvent.click(screen.getByRole('button', { name: 'Simulate scan' }));
    const panel = await screen.findByTestId('pickup-confirmed');
    expect(h.confirm).toHaveBeenCalledWith(QR);
    expect(panel.textContent).toContain('CN-2026-0007');
    expect(panel.textContent).toContain('DEF Trading LLC');
    expect(panel.textContent).toContain('XYZ-007');
    expect(panel.textContent).toMatch(/Picked up .+ · Sam Supervisor/);
    expect(screen.getByRole('button', { name: 'Scan another' })).toBeTruthy();
  });

  it('a pasted QR text is trimmed and confirmed; the fleet comes from the QR when the note is not listed', async () => {
    h.confirm.mockResolvedValue(bundle());
    renderDialog();
    fireEvent.change(screen.getByLabelText(/Or paste the QR text/), { target: { value: `  ${QR}  ` } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    const panel = await screen.findByTestId('pickup-confirmed');
    expect(h.confirm).toHaveBeenCalledWith(QR);
    expect(panel.textContent).toContain('XYZ-007');
    fireEvent.click(screen.getByRole('button', { name: 'Scan another' }));
    expect(screen.queryByTestId('pickup-confirmed')).toBeNull();
    expect(screen.getByRole('button', { name: 'Simulate scan' })).toBeTruthy();
  });

  it('shows the server message when the pickup is refused', async () => {
    h.confirm.mockRejectedValue(unprocessable('Collection note CN-2026-0007 is already picked up.'));
    renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Simulate scan' }));
    const notice = await screen.findByTestId('api-error');
    expect(notice.textContent).toContain('is already picked up');
    expect(screen.queryByTestId('pickup-confirmed')).toBeNull();
  });

  it('tells the user to scan the note QR when the machine QR was scanned', async () => {
    h.payload = 'AXLEOPS-FLEET:org-1:m-1:XYZ-007';
    h.confirm.mockRejectedValue(unprocessable('This is the machine QR. Scan the QR printed on the collection note.'));
    renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Simulate scan' }));
    await waitFor(() => expect(screen.getByTestId('api-error').textContent)
      .toContain('This is the machine QR. Scan the QR printed on the collection note.'));
    expect(h.confirm).toHaveBeenCalledWith('AXLEOPS-FLEET:org-1:m-1:XYZ-007');
  });
});

describe('fleetNoFromCollectionQr', () => {
  it('reads the fleet number only from a collection note QR', () => {
    expect(fleetNoFromCollectionQr(QR)).toBe('XYZ-007');
    expect(fleetNoFromCollectionQr('AXLEOPS-FLEET:org-1:m-1:XYZ-007')).toBe('');
    expect(fleetNoFromCollectionQr('AXLEOPS-CN:org-1:cn-1')).toBe('');
  });
});
