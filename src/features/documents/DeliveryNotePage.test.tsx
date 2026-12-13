// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { DeliveryNoteDto } from '@/services/api/documents';

const h = vi.hoisted(() => ({ create: vi.fn(), scan: vi.fn() }));
const dn = (over: Partial<DeliveryNoteDto>): DeliveryNoteDto => ({
  id: 'dn-1', number: 'DN-20260001', bookingId: 'b-1', bookingReference: 'QT-20260012', noteDate: '2026-12-10', deliveryAddress: 'Site',
  deliveredAt: null, receivedByName: null, driverName: 'KLM', notes: null, fleetNo: 'XYZ-007', customerName: 'DEF Trading LLC', customerCode: 'CUS-1', qtNumber: 'QT-20260012',
  qrPayload: 'AXLEOPS-DN:o:dn-1:QT-20260012:2026-12-10:XYZ-007', confirmedAt: null, confirmedByName: null,
  createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', rowVersion: 1, ...over,
});
// Driver and vehicle dropdowns read the Transport lists.
vi.mock('@/hooks/api/useTransportApi', () => ({
  useApiDrivers: () => ({ isLoading: false, data: ['Ali', 'Omar', 'KLM'].map((name, i) => ({ id: `d-${i}`, name, phone: '+971 50 000 000' + i })) }),
  useApiTransportVehicles: () => ({ isLoading: false, data: [{ id: 'v-1', registrationNo: 'ABC-1234', vehicleType: 'Low Bed' }] }),
}));vi.mock('@/components/common/ApiStatus', () => ({
  ApiSessionGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  ApiErrorNotice: () => null,
}));
vi.mock('@/features/gate/QrScanner', () => ({ QrScanner: () => null }));
vi.mock('@/lib/toast-helper', () => ({ toastSuccess: vi.fn(), toastError: vi.fn() }));
vi.mock('@/hooks/api/usePlannerApi', () => ({
  currentFile: () => null,
  downloadStoredFile: vi.fn(),
  fetchDeliveryNote: vi.fn(),
  useAttachSignedCopy: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useBookings: () => ({ data: [] }),
  useCreateDeliveryNote: () => ({ mutateAsync: h.create, isPending: false }),
  useConfirmDeliveryScan: () => ({ mutateAsync: h.scan, isPending: false, reset: vi.fn() }),
  useDeliverableQuotations: () => ({
    isLoading: false,
    data: [{
      quotationId: 'q-1', quotationNo: 'QT-20260012', phase: 'AWAITING', customerName: 'DEF Trading LLC', fleetNo: 'XYZ-007',
      hireStartDate: '2026-12-10', hireEndDate: '2027-03-09', deliveryAddress: 'Jebel Ali site',
    }],
  }),
  useDeliveryNoteDocument: () => ({ data: null }),
  useDeliveryNotes: () => ({
    isLoading: false, isError: false,
    data: [
      dn({}),
      dn({ id: 'dn-2', number: 'DN-20260002', qtNumber: 'QT-20260013', confirmedAt: '2026-12-10T08:30:00Z', confirmedByName: 'Yza Supervisor' }),
    ],
  }),
  useGenerateDeliveryNotePdf: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSubmission: () => ({ id: () => 'sub-1', renew: () => undefined }),
  useUpdateDeliveryNote: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

import { DeliveryNotePage } from './DeliveryNotePage';

class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal('ResizeObserver', ResizeObserverStub);

describe('Delivery Note page', () => {
  beforeEach(() => { h.create.mockReset(); h.scan.mockReset(); });
  afterEach(cleanup);

  it('lists the QT number and a single Delivered column (Pending, or Delivered with date and name); no Confirmed column', () => {
    render(<DeliveryNotePage />);
    const headers = screen.getAllByRole('columnheader').map((c) => c.textContent?.trim());
    expect(headers).toContain('QT number');
    expect(headers).toContain('Delivered');
    expect(headers).not.toContain('Confirmed');
    expect(screen.getByText('QT-20260013')).toBeTruthy();
    expect(screen.getByText('Pending')).toBeTruthy();
    expect(screen.getByText(/Delivered · 2026-12-10 · Yza Supervisor/)).toBeTruthy();
  });

  it('creates from a quotation: the delivery date fills in from the hire start date and the request carries the quotation id', async () => {
    h.create.mockResolvedValue({ id: 'dn-9', number: 'DN-20260009' });
    render(<DeliveryNotePage />);
    fireEvent.click(screen.getByRole('button', { name: /New Delivery Note/ }));
    const dialog = await screen.findByRole('dialog');
    const create = within(dialog).getByRole('button', { name: 'Create Delivery Note' }) as HTMLButtonElement;
    expect(create.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText(/Quotation/), { target: { value: 'q-1' } });
    expect((within(dialog).getByLabelText('Delivery date') as HTMLInputElement).value).toBe('2026-12-10');
    expect(within(dialog).getByText(/Must be the hire start date \(10-12-2026\)/)).toBeTruthy();
    expect((within(dialog).getByLabelText('Delivery address') as HTMLInputElement).value).toBe('Jebel Ali site');
    fireEvent.click(create);
    await waitFor(() => expect(h.create).toHaveBeenCalledTimes(1));
    expect(h.create.mock.calls[0][0].body).toMatchObject({ quotationId: 'q-1', noteDate: '2026-12-10', deliveryAddress: 'Jebel Ali site' });
    expect(h.create.mock.calls[0][0].body).not.toHaveProperty('bookingId');
  });

  it('labels the signed copy as optional', async () => {
    render(<DeliveryNotePage />);
    fireEvent.click(screen.getByText('DN-20260001'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('(optional)')).toBeTruthy();
    expect(within(dialog).queryByLabelText('Delivered at')).toBeNull();
  });
});
