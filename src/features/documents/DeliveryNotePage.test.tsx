// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { DeliveryNoteDto } from '@/services/api/documents';

const h = vi.hoisted(() => ({ create: vi.fn(), scan: vi.fn(), mark: vi.fn(), generate: vi.fn(), update: vi.fn() }));
const dn = (over: Partial<DeliveryNoteDto>): DeliveryNoteDto => ({
  id: 'dn-1', number: 'DN-20260001', bookingId: 'b-1', bookingReference: 'QT-20260012', noteDate: '2026-12-10', deliveryAddress: 'Site',
  deliveredAt: null, receivedByName: null, driverName: 'KLM', notes: null, fleetNo: 'XYZ-007', customerName: 'DEF Trading LLC', customerCode: 'CUS-1', qtNumber: 'QT-20260012',
  qrPayload: 'AXLEOPS-DN:o:dn-1:QT-20260012:2026-12-10:XYZ-007', confirmedAt: null, confirmedByName: null, confirmationMethod: null,
  pocName: 'Ms NOP', pocPhone: '+971 50 200 0002', pocEmail: 'nop@def.test', assetNo: 'AST-007', serialNo: 'SN-7', machineMake: 'JLG',
  machineModel: '600S', agreementNo: 'QT-20260012', hireStartDate: '2026-12-10', hireEndDate: '2027-03-09',
  createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', rowVersion: 3, ...over,
});
// Driver and vehicle dropdowns read the Transport lists.
vi.mock('@/hooks/api/useTransportApi', () => ({
  useApiDrivers: () => ({ isLoading: false, data: ['Ali', 'Omar', 'KLM'].map((name, i) => ({ id: `d-${i}`, name, phone: '+971 50 000 000' + i })) }),
  useApiTransportVehicles: () => ({ isLoading: false, data: [{ id: 'v-1', registrationNo: 'ABC-1234', vehicleType: 'Low Bed' }] }),
}));
vi.mock('@/components/common/ApiStatus', () => ({
  ApiSessionGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  ApiErrorNotice: ({ error }: { error: unknown }) => <div data-testid="api-error">{String((error as Error)?.message ?? error)}</div>,
}));
vi.mock('@/features/gate/QrScanner', () => ({ QrScanner: () => null }));
vi.mock('@/lib/toast-helper', () => ({ toastSuccess: vi.fn(), toastError: vi.fn() }));
vi.mock('@/hooks/useApiResources', () => ({
  useCompanyProfile: () => ({ data: { name: 'XYZ Rentals LLC', address: 'Plot A-1', city: 'Dubai', countryCode: 'AE' } }),
}));
vi.mock('@/hooks/api/usePlannerApi', () => ({
  currentFile: () => null,
  downloadStoredFile: vi.fn(),
  fetchDeliveryNote: vi.fn(),
  useAttachSignedCopy: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useBookings: () => ({ data: [] }),
  useCreateDeliveryNote: () => ({ mutateAsync: h.create, isPending: false }),
  useConfirmDeliveryScan: () => ({ mutateAsync: h.scan, isPending: false, reset: vi.fn() }),
  useMarkDelivered: () => ({ mutateAsync: h.mark, isPending: false, reset: vi.fn() }),
  useDeliverableQuotations: () => ({
    isLoading: false,
    data: [
      {
        quotationId: 'q-1', quotationNo: 'QT-20260012', phase: 'AWAITING', customerName: 'DEF Trading LLC', fleetNo: 'XYZ-007',
        hireStartDate: '2026-12-10', hireEndDate: '2027-03-09', deliveryAddress: 'Jebel Ali site', available: true, reason: null,
      },
      {
        quotationId: 'q-2', quotationNo: 'QT-20260014', phase: 'TENDER', customerName: 'GHI Contracting LLC', fleetNo: 'XYZ-008',
        hireStartDate: '2026-12-12', hireEndDate: '2027-01-12', deliveryAddress: null, available: true, reason: null,
      },
      {
        quotationId: 'q-3', quotationNo: 'QT-20260015', phase: 'AWAITING', customerName: 'JKL Builders LLC', fleetNo: null,
        hireStartDate: null, hireEndDate: null, deliveryAddress: null, available: false, reason: 'fill in the hire agreement dates first',
      },
      {
        quotationId: 'q-4', quotationNo: 'QT-20260013', phase: 'WON', customerName: 'DEF Trading LLC', fleetNo: 'XYZ-009',
        hireStartDate: '2026-12-01', hireEndDate: '2027-01-01', deliveryAddress: null, available: false, reason: 'has delivery note DN-20260002',
      },
    ],
  }),
  useDeliveryNoteDocument: () => ({ data: null }),
  useDeliveryNotes: () => ({
    isLoading: false, isError: false,
    data: [
      dn({}),
      dn({
        id: 'dn-2', number: 'DN-20260002', qtNumber: 'QT-20260013', confirmedAt: '2026-12-10T08:30:00Z', confirmedByName: 'Yza Supervisor',
        confirmationMethod: 'QR_SCAN', deliveredAt: '2026-12-10T08:30:00Z',
      }),
    ],
  }),
  useGenerateDeliveryNotePdf: () => ({ mutateAsync: h.generate, isPending: false }),
  useSubmission: () => ({ id: () => 'sub-1', renew: () => undefined }),
  useUpdateDeliveryNote: () => ({ mutateAsync: h.update, isPending: false }),
}));

import { DeliveryNotePage } from './DeliveryNotePage';

class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal('ResizeObserver', ResizeObserverStub);

const today = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
};
const row = (number: string) => screen.getByText(number).closest('tr') as HTMLElement;

describe('Delivery Note page', () => {
  beforeEach(() => { Object.values(h).forEach((f) => f.mockReset()); });
  afterEach(cleanup);

  it('lists the QT number, customer and a Delivered column: a Mark as delivered button, or Delivered with date and name', () => {
    render(<DeliveryNotePage />);
    const headers = screen.getAllByRole('columnheader').map((c) => c.textContent?.trim());
    expect(headers).toEqual(expect.arrayContaining(['QT number', 'Customer', 'Delivered']));
    expect(headers).not.toContain('Confirmed');
    expect(within(row('DN-20260001')).getByRole('button', { name: /Mark as delivered/ })).toBeTruthy();
    expect(within(row('DN-20260002')).queryByRole('button', { name: /Mark as delivered/ })).toBeNull();
    expect(screen.getByText(/Delivered · 10-12-2026 · Yza Supervisor/)).toBeTruthy();
  });

  it('asks for confirmation naming the company and the date; Cancel changes nothing', () => {
    render(<DeliveryNotePage />);
    fireEvent.click(within(row('DN-20260001')).getByRole('button', { name: /Mark as delivered/ }));
    const dialog = screen.getByTestId('mark-delivered-dialog');
    expect(within(dialog).getByTestId('mark-delivered-message').textContent).toBe(
      `To DEF Trading LLC, on ${today()}, we are marking delivery note DN-20260001 as delivered.`,
    );
    expect(within(dialog).getByText(/Fleet XYZ-007 goes On Hire and quotation QT-20260012 is Won/)).toBeTruthy();
    // The note's delivery date (10-12-2026) is not today, so it is pointed out.
    expect(within(dialog).getByTestId('mark-delivered-date-note').textContent).toContain('10-12-2026');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByTestId('mark-delivered-dialog')).toBeNull();
    expect(h.mark).not.toHaveBeenCalled();
  });

  it('on Confirm marks the note delivered with its row version; a refused mark keeps the popup with the error', async () => {
    h.mark.mockRejectedValueOnce(new Error('The machine readiness is BLOCKED'));
    render(<DeliveryNotePage />);
    fireEvent.click(within(row('DN-20260001')).getByRole('button', { name: /Mark as delivered/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect((await screen.findByTestId('api-error')).textContent).toContain('BLOCKED');
    expect(screen.getByTestId('mark-delivered-dialog')).toBeTruthy();
    h.mark.mockResolvedValueOnce(dn({ confirmedAt: '2026-12-24T09:00:00Z', confirmationMethod: 'MANUAL' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByTestId('mark-delivered-dialog')).toBeNull());
    expect(h.mark).toHaveBeenLastCalledWith({ id: 'dn-1', rowVersion: 3 });
  });

  it('offers Mark as delivered in the delivery note panel too', () => {
    render(<DeliveryNotePage />);
    fireEvent.click(screen.getByText('DN-20260001'));
    fireEvent.click(within(screen.getByTestId('dn-confirmation')).getByRole('button', { name: /Mark as delivered/ }));
    expect(screen.getByTestId('mark-delivered-message').textContent).toContain('DN-20260001');
  });

  it('lists every quotation except Lost ones, disables those that are not ready, and says the quotation will be Won', async () => {
    h.create.mockResolvedValue({ id: 'dn-9', number: 'DN-20260009' });
    render(<DeliveryNotePage />);
    fireEvent.click(screen.getByRole('button', { name: /New Delivery Note/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/any stage except Lost/)).toBeTruthy();
    const select = within(dialog).getByLabelText(/Quotation/) as HTMLSelectElement;
    const opts = Array.from(select.options).slice(1).map((o) => ({ text: o.textContent?.replace(/\s+/g, ' ').trim(), disabled: o.disabled }));
    expect(opts).toEqual([
      { text: 'QT-20260012 · DEF Trading LLC · XYZ-007 · Awaiting', disabled: false },
      { text: 'QT-20260014 · GHI Contracting LLC · XYZ-008 · Tender', disabled: false },
      { text: 'QT-20260015 · JKL Builders LLC · Awaiting (fill in the hire agreement dates first)', disabled: true },
      { text: 'QT-20260013 · DEF Trading LLC · XYZ-009 · Won (has delivery note DN-20260002)', disabled: true },
    ]);
    const create = within(dialog).getByRole('button', { name: 'Create Delivery Note' }) as HTMLButtonElement;
    expect(create.disabled).toBe(true);
    fireEvent.change(select, { target: { value: 'q-2' } });
    expect(within(dialog).getByTestId('dn-will-win').textContent).toBe('Quotation QT-20260014 will be marked as Won.');
    expect((within(dialog).getByLabelText('Delivery date') as HTMLInputElement).value).toBe('2026-12-12');
    expect(within(dialog).getByText(/Must be the hire start date \(12-12-2026\)/)).toBeTruthy();
    fireEvent.click(create);
    await waitFor(() => expect(h.create).toHaveBeenCalledTimes(1));
    expect(h.create.mock.calls[0][0].body).toMatchObject({ quotationId: 'q-2', noteDate: '2026-12-12' });
    expect(h.create.mock.calls[0][0].body).not.toHaveProperty('bookingId');
  });

  it('fills the delivery address from the quotation and creates with it', async () => {
    h.create.mockResolvedValue({ id: 'dn-9', number: 'DN-20260009' });
    render(<DeliveryNotePage />);
    fireEvent.click(screen.getByRole('button', { name: /New Delivery Note/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Quotation/), { target: { value: 'q-1' } });
    expect((within(dialog).getByLabelText('Delivery address') as HTMLInputElement).value).toBe('Jebel Ali site');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create Delivery Note' }));
    await waitFor(() => expect(h.create).toHaveBeenCalledTimes(1));
    expect(h.create.mock.calls[0][0].body).toMatchObject({ quotationId: 'q-1', noteDate: '2026-12-10', deliveryAddress: 'Jebel Ali site' });
  });

  it('generates the PDF with the company profile, and labels the signed copy as optional', async () => {
    h.update.mockResolvedValue(dn({ rowVersion: 4 }));
    h.generate.mockResolvedValue({});
    render(<DeliveryNotePage />);
    fireEvent.click(screen.getByText('DN-20260001'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('(optional)')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Generate PDF' }));
    await waitFor(() => expect(h.generate).toHaveBeenCalledTimes(1));
    expect(h.generate.mock.calls[0][0]).toMatchObject({ dn: { rowVersion: 4 }, company: { name: 'XYZ Rentals LLC' } });
  });
});
