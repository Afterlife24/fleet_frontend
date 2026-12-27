// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';

vi.mock('@/lib/toast-helper', () => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
  toastWarning: vi.fn(),
}));
const api = vi.hoisted(() => ({
  quotations: { list: vi.fn() },
  customers: { list: vi.fn() },
  agreements: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn() },
  branches: { list: vi.fn() },
}));
vi.mock('@/services/api/quotations', () => ({ quotationsApi: api.quotations }));
vi.mock('@/services/api/customers', () => ({ customersApi: api.customers }));
vi.mock('@/services/api/hireAgreements', () => ({ hireAgreementsApi: api.agreements }));
vi.mock('@/services/api/company', () => ({ branchesApi: api.branches }));
// Fleet dropdown on the agreement.
vi.mock('@/hooks/useApiResources', async (orig) => ({
  ...(await orig<typeof import('@/hooks/useApiResources')>()),
  useFleetMachines: () => ({ isLoading: false, data: [{ id: 'm-7', assetNumber: 'AST-007', fleetNo: 'XYZ-007', make: 'JLG', model: '600S', serialNumber: 'SN-007' }] }),
}));

import { toastError, toastSuccess } from '@/lib/toast-helper';
import { HireAgreementPage } from './HireAgreementPage';
import { useAuthStore, JA_ORG_ID } from '@/store/authStore';
import { useOrgStore } from '@/store/orgStore';
import { useBookingStore } from '@/store/bookingStore';
import type { Booking } from '@/types/booking';
import {
  agreementDto, branchDto, customerDto, page, quotationDto, renderScreen, setSessionReady, staleError, unavailableError,
} from '@/test-support/apiScreens';

const AGREEMENT_NO = 'HA-2026-ha1';

async function openAgreement() {
  const cell = await screen.findByText(AGREEMENT_NO);
  fireEvent.click(within(cell.closest('tr') as HTMLElement).getByRole('button', { name: 'Edit' }));
  await screen.findByText(`Editing ${AGREEMENT_NO}`);
}

describe('HireAgreementPage (API)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ user: null } as never);
    useOrgStore.getState().activateApp(JA_ORG_ID, 'crm');
    useBookingStore.setState({ userBookings: [] });
    setSessionReady();
    api.customers.list.mockResolvedValue(page([customerDto()]));
    api.quotations.list.mockResolvedValue(page([quotationDto('q1', 'WON'), quotationDto('q2', 'AWAITING')]));
    api.agreements.list.mockResolvedValue(page([agreementDto('ha1', 'q2')]));
    api.branches.list.mockResolvedValue(page([branchDto('b-1', 'Dubai HQ')]));
  });

  afterEach(() => {
    cleanup();
  });

  it('shows a loading state while the agreements load', () => {
    api.agreements.list.mockReturnValue(new Promise(() => {}));
    const { container } = renderScreen(<HireAgreementPage />);
    expect(container.querySelector('.animate-spin')).toBeTruthy();
  });

  it('lists the agreements read from the API', async () => {
    renderScreen(<HireAgreementPage />);
    expect(await screen.findByText(AGREEMENT_NO)).toBeTruthy();
    expect(screen.getByText('AED 1,260.00')).toBeTruthy();
  });

  it('has no New Agreement button: agreements are created with their quotation in CRM', async () => {
    renderScreen(<HireAgreementPage />);
    expect(await screen.findByText(AGREEMENT_NO)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /New Agreement/i })).toBeNull();
    expect(screen.queryByText(/New Agreement/i)).toBeNull();
    expect(screen.getByText(/created with it in CRM/)).toBeTruthy();
    cleanup();
    api.agreements.list.mockResolvedValue(page([]));
    renderScreen(<HireAgreementPage />);
    expect(await screen.findByText(/Create a quotation in CRM: its hire agreement is created with it/)).toBeTruthy();
  });
  it('shows the quotation and the customer of the agreement, read only', async () => {
    renderScreen(<HireAgreementPage />);
    await openAgreement();
    await waitFor(() => expect(screen.getByTestId('agreement-quotation').textContent).toContain('QT-2026-q2'));
    expect(screen.getByTestId('agreement-quotation').querySelector('select')).toBeNull();
    expect(screen.getByTestId('agreement-customer-name').textContent).toBe('ABC Company LLC');
    expect(screen.getByTestId('agreement-customer-name').querySelector('select, input')).toBeNull();
    expect(screen.getByTestId('agreement-customer-id').textContent).toBe('CUST-000125');
    expect(screen.getByTestId('agreement-total').textContent).toBe('1,260.00'); // the server's totals
  });
  it('shows a notice when CRM is inactive', async () => {
    useOrgStore.getState().deactivateApp(JA_ORG_ID, 'crm');
    renderScreen(<HireAgreementPage />);
    await openAgreement();
    expect(screen.getByText('CRM app is inactive')).toBeTruthy();
  });
  it('fills the equipment from the chosen fleet, offers payment methods as a list, and saves the fleet id', async () => {
    api.agreements.list.mockResolvedValue(page([agreementDto('ha1', 'q2', { paymentMethod: 'Bank transfer' })]));
    api.agreements.update.mockResolvedValue(agreementDto('ha1', 'q2', { rowVersion: 3 }));
    renderScreen(<HireAgreementPage />);
    await openAgreement();
    fireEvent.change(screen.getByLabelText('Fleet'), { target: { value: 'm-7' } });
    const serial = screen.getByPlaceholderText('Serial Number') as HTMLInputElement;
    expect(serial.value).toBe('SN-007');
    expect(serial.readOnly).toBe(true);
    expect((screen.getByPlaceholderText('Equipment Model') as HTMLInputElement).value).toBe('600S');
    const method = screen.getByLabelText('Payment Method') as HTMLSelectElement;
    expect(Array.from(method.options).map((o) => o.value)).toEqual(['', 'Bank transfer', 'Cheque', 'Cash', 'Card', 'Credit']);
    fireEvent.change(method, { target: { value: 'Cheque' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.agreements.update).toHaveBeenCalledTimes(1));
    expect(api.agreements.update.mock.calls[0][2]).toMatchObject({
      machineId: 'm-7', equipmentName: 'JLG', equipmentModel: '600S', serialNumber: 'SN-007', paymentMethod: 'Cheque',
    });
    expect(api.agreements.create).not.toHaveBeenCalled();
    expect(toastSuccess).toHaveBeenCalledWith('Agreement saved');
  });
  it('sends the row version as the update precondition and shows the server totals after the save', async () => {
    api.agreements.update.mockResolvedValue(agreementDto('ha1', 'q2', { rowVersion: 3, totalAmount: '2100.00' }));
    renderScreen(<HireAgreementPage />);
    await openAgreement();
    fireEvent.change(screen.getByPlaceholderText('Equipment Name'), { target: { value: 'Scissor Lift' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.agreements.update).toHaveBeenCalledTimes(1));
    const [id, rowVersion, patch] = api.agreements.update.mock.calls[0];
    expect([id, rowVersion]).toEqual(['ha1', 2]);
    expect(patch).toMatchObject({ equipmentName: 'Scissor Lift' });
    expect(patch).not.toHaveProperty('totalAmount');
    await waitFor(() => expect(screen.getByTestId('agreement-total').textContent).toBe('2,100.00'));
  });

  it('on 409 STALE_VERSION offers a reload that keeps what the user typed', async () => {
    api.agreements.update.mockRejectedValueOnce(staleError());
    api.agreements.get.mockResolvedValue(agreementDto('ha1', 'q2', { rowVersion: 7 }));
    renderScreen(<HireAgreementPage />);
    await openAgreement();
    fireEvent.change(screen.getByPlaceholderText('Equipment Name'), { target: { value: 'My edit' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText(/changed by someone else/i);
    fireEvent.click(screen.getByRole('button', { name: /reload latest/i }));
    await waitFor(() => expect(screen.queryByTestId('api-error')).toBeNull());
    expect((screen.getByPlaceholderText('Equipment Name') as HTMLInputElement).value).toBe('My edit');

    api.agreements.update.mockResolvedValue(agreementDto('ha1', 'q2', { rowVersion: 8 }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.agreements.update).toHaveBeenCalledTimes(2));
    expect(api.agreements.update.mock.calls[1].slice(0, 2)).toEqual(['ha1', 7]);
  });

  it('cancels (never deletes) an agreement with If-Match', async () => {
    api.agreements.update.mockResolvedValue(agreementDto('ha1', 'q2', { status: 'Cancelled', rowVersion: 3 }));
    renderScreen(<HireAgreementPage />);
    const cell = await screen.findByText(AGREEMENT_NO);
    const buttons = within(cell.closest('tr') as HTMLElement).getAllByRole('button');
    fireEvent.click(buttons[buttons.length - 1]);
    // Asks first, in the app's confirmation dialog; nothing changes until it is confirmed.
    const dialog = await screen.findByTestId('confirm-dialog');
    expect(dialog.textContent).toContain(`Cancel agreement ${AGREEMENT_NO}?`);
    expect(api.agreements.update).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel agreement' }));
    await waitFor(() => expect(api.agreements.update).toHaveBeenCalledTimes(1));
    expect(api.agreements.update.mock.calls[0]).toEqual(['ha1', 2, { status: 'Cancelled' }]);
  });

  it('shows the referencing bookings and does not cancel when planner bookings use the agreement', async () => {
    useBookingStore.setState({
      userBookings: [
        { id: 'bk-user-1', reference: 'BK-2025-0001', hireAgreementId: 'ha1' } as Booking,
        { id: 'bk-user-2', reference: 'BK-2025-0002', hireAgreementId: 'ha1' } as Booking,
      ],
    });
    renderScreen(<HireAgreementPage />);
    const cell = await screen.findByText(AGREEMENT_NO);
    const buttons = within(cell.closest('tr') as HTMLElement).getAllByRole('button');
    fireEvent.click(buttons[buttons.length - 1]);
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith('Cannot delete: used by bookings BK-2025-0001, BK-2025-0002'),
    );
    expect(api.agreements.update).not.toHaveBeenCalled();
  });

  it('shows the service-unavailable message naming /api/v1 and no agreements on 503', async () => {
    api.agreements.list.mockRejectedValue(unavailableError());
    renderScreen(<HireAgreementPage />);
    const err = await screen.findByTestId('api-error');
    expect(err.textContent).toContain('/api/v1');
    expect(screen.queryByText(AGREEMENT_NO)).toBeNull();
  });

  // Opened from the invoice screen's "Fill in the hire agreement" button.
  describe('link from the invoice screen', () => {
    const ALL = 'deliveryLocation,monthlyRental,transportationCharges,paymentTerms,paymentMethod';
    const emptyAgreement = (over = {}) => agreementDto('ha1', 'q2', {
      deliveryLocation: '', monthlyRental: '0.00', transportationCharges: '0.00', paymentTerms: '', paymentMethod: '', ...over,
    });
    const rowInput = (label: string) => within(screen.getByText(label).closest('tr') as HTMLElement).getByRole('textbox') as HTMLInputElement;
    const highlighted = () => document.querySelectorAll('.ring-amber-400');

    it('opens the agreement of the linked quotation and highlights every missing field', async () => {
      api.agreements.list.mockResolvedValue(page([emptyAgreement()]));
      renderScreen(<HireAgreementPage />, { route: `/docs/quotation?quotation=q2&missing=${ALL}` });
      await screen.findByText(`Editing ${AGREEMENT_NO}`);
      const guide = screen.getByTestId('agreement-fill-guide');
      expect(guide.textContent).toContain('Fill in the highlighted fields, then press Save');
      expect(guide.textContent).toContain('Delivery location, Monthly rental, Transportation charges, Payment terms, Payment method');
      expect(highlighted().length).toBe(5);
    });

    it('updates the list as fields are filled in, and offers the invoice after the save', async () => {
      api.agreements.list.mockResolvedValue(page([emptyAgreement()]));
      api.agreements.update.mockResolvedValue(agreementDto('ha1', 'q2', { rowVersion: 3 }));
      renderScreen(<HireAgreementPage />, { route: `/docs/quotation?quotation=q2&missing=${ALL}` });
      await screen.findByText(`Editing ${AGREEMENT_NO}`);
      fireEvent.change(rowInput('Delivery Location'), { target: { value: 'Site B, Dubai' } });
      expect(screen.getByTestId('agreement-fill-guide').textContent).not.toContain('Delivery location');
      expect(highlighted().length).toBe(4);
      const [monthly, transport] = screen.getAllByDisplayValue('0');
      fireEvent.change(monthly, { target: { value: '5000' } });
      fireEvent.change(transport, { target: { value: '300' } });
      fireEvent.change(rowInput('Payment Terms'), { target: { value: '30 Days' } });
      fireEvent.change(screen.getByLabelText('Payment Method'), { target: { value: 'Cheque' } });
      expect(highlighted().length).toBe(0);
      expect(screen.getByTestId('agreement-fill-guide').textContent).toContain('Press Save, then create the invoice');
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(api.agreements.update).toHaveBeenCalledTimes(1));
      expect(api.agreements.update.mock.calls[0][2]).toMatchObject({
        deliveryLocation: 'Site B, Dubai', monthlyRental: '5000', transportationCharges: '300', paymentTerms: '30 Days', paymentMethod: 'Cheque',
      });
      expect(await screen.findByText('The agreement is complete. You can create the invoice now.')).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Go to Invoices' }).getAttribute('href')).toBe('/docs/invoice');
    });

    it('highlights only the fields the link names', async () => {
      api.agreements.list.mockResolvedValue(page([emptyAgreement({ deliveryLocation: 'Site A' })]));
      renderScreen(<HireAgreementPage />, { route: '/docs/quotation?quotation=q2&missing=paymentMethod' });
      await screen.findByText(`Editing ${AGREEMENT_NO}`);
      expect(highlighted().length).toBe(1);
      expect(screen.getByTestId('agreement-fill-guide').textContent).toContain('Needed for the invoice: Payment method.');
    });

    it('says so when the linked quotation has no agreement, and stays on the list', async () => {
      renderScreen(<HireAgreementPage />, { route: '/docs/quotation?quotation=nope&missing=paymentMethod' });
      await screen.findByText(AGREEMENT_NO);
      await waitFor(() => expect(toastError).toHaveBeenCalledWith('No hire agreement found for this quotation.'));
      expect(screen.queryByTestId('agreement-fill-guide')).toBeNull();
    });

    it('opens normally (no guide, nothing highlighted) from the list', async () => {
      api.agreements.list.mockResolvedValue(page([emptyAgreement()]));
      renderScreen(<HireAgreementPage />);
      await openAgreement();
      expect(screen.queryByTestId('agreement-fill-guide')).toBeNull();
      expect(highlighted().length).toBe(0);
    });
  });
});
