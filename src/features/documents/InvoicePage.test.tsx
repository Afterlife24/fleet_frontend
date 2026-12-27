// @vitest-environment jsdom
// Invoice screen: a Won quotation whose hire agreement is not filled in shows a plain warning with a link to fix it,
// never the raw server field codes. Other errors keep the usual error notice.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { ApiClientError } from '@/services/api/http';

vi.mock('@/lib/toast-helper', () => ({ toastSuccess: vi.fn(), toastError: vi.fn(), toastInfo: vi.fn(), toastWarning: vi.fn() }));

const state = vi.hoisted(() => ({ prefill: { isError: false, isFetching: false, data: undefined as unknown, error: null as unknown } }));
vi.mock('@/hooks/api/useInvoicesApi', async (orig) => ({
  ...(await orig<typeof import('@/hooks/api/useInvoicesApi')>()),
  useInvoices: () => ({ isLoading: false, isError: false, data: [], refetch: vi.fn() }),
  useInvoicePermission: () => true,
  useInvoicePrefill: (quotationId: string) => (quotationId ? state.prefill : { isError: false, isFetching: false, data: undefined, error: null }),
}));
vi.mock('@/hooks/useApiResources', async (orig) => ({
  ...(await orig<typeof import('@/hooks/useApiResources')>()),
  useCrmData: () => ({
    isLoading: false,
    data: {
      quotations: [
        { id: 'q-16', number: 'QT-20260016', customerName: 'ABC Company LLC', phase: 'Won' },
        { id: 'q-17', number: 'QT-20260017', customerName: 'DEF Trading LLC', phase: 'Won' },
      ],
      agreements: [],
      quotationCustomerIds: new Map(),
    },
  }),
}));

import { InvoicePage } from './InvoicePage';
import { renderScreen, setSessionReady } from '@/test-support/apiScreens';

const ALL = ['deliveryLocation', 'monthlyRental', 'transportationCharges', 'paymentTerms', 'paymentMethod'];
const agreementNotFilled = (fields = ALL) => new ApiClientError({
  status: 422, code: 'BUSINESS_RULE' as never, correlationId: 'fed92f18',
  message: 'Hire agreement QT-20260016 is not filled in. Missing: Delivery location, Monthly rental, Transportation charges, Payment terms, Payment method. Open Quotation / Hire Agreement, fill these in and save, then create the invoice again.',
  fieldErrors: Object.fromEntries(fields.map((f) => [f, 'missing_in_agreement'])),
});

async function chooseQuotation(id: string) {
  fireEvent.click(await screen.findByRole('button', { name: /New Invoice/ }));
  fireEvent.change(screen.getByLabelText('Won quotation'), { target: { value: id } });
}

describe('InvoicePage: hire agreement not filled in', () => {
  beforeEach(() => {
    setSessionReady();
    state.prefill = { isError: false, isFetching: false, data: undefined, error: null };
  });
  afterEach(cleanup);

  it('shows the plain warning with every missing field instead of the raw error', async () => {
    state.prefill = { isError: true, isFetching: false, data: undefined, error: agreementNotFilled() };
    renderScreen(<InvoicePage />);
    await chooseQuotation('q-16');
    const notice = await screen.findByTestId('agreement-incomplete');
    expect(notice.textContent).toContain('The hire agreement for QT-20260016 is not filled in yet');
    for (const label of ['Delivery location', 'Monthly rental', 'Transportation charges', 'Payment terms', 'Payment method']) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.queryByText(/missing_in_agreement/)).toBeNull();
    expect(screen.queryByText(/deliveryLocation/)).toBeNull();
    expect(screen.queryByTestId('api-error')).toBeNull();
  });

  it('links to the hire agreement of that quotation with the missing fields', async () => {
    state.prefill = { isError: true, isFetching: false, data: undefined, error: agreementNotFilled(['monthlyRental', 'paymentMethod']) };
    renderScreen(<InvoicePage />);
    await chooseQuotation('q-16');
    const link = await screen.findByRole('link', { name: /Fill in the hire agreement/ });
    expect(link.getAttribute('href')).toBe('/docs/quotation?quotation=q-16&missing=monthlyRental%2CpaymentMethod');
  });

  it('names the quotation that was chosen', async () => {
    state.prefill = { isError: true, isFetching: false, data: undefined, error: agreementNotFilled() };
    renderScreen(<InvoicePage />);
    await chooseQuotation('q-17');
    expect((await screen.findByTestId('agreement-incomplete')).textContent).toContain('for QT-20260017');
    expect(screen.getByRole('link', { name: /Fill in the hire agreement/ }).getAttribute('href')).toContain('quotation=q-17');
  });

  it('keeps the usual error notice for any other error', async () => {
    state.prefill = {
      isError: true, isFetching: false, data: undefined,
      error: new ApiClientError({ status: 422, code: 'BUSINESS_RULE' as never, message: 'The hire period is already fully invoiced, so there is nothing left to bill', fieldErrors: { periodStart: 'nothing_to_bill' } }),
    };
    renderScreen(<InvoicePage />);
    await chooseQuotation('q-16');
    expect((await screen.findByTestId('api-error')).textContent).toContain('already fully invoiced');
    expect(screen.queryByTestId('agreement-incomplete')).toBeNull();
  });

  it('shows no warning before a quotation is chosen', async () => {
    renderScreen(<InvoicePage />);
    fireEvent.click(await screen.findByRole('button', { name: /New Invoice/ }));
    expect(screen.getByText('Choose a Won quotation to prepare the invoice.')).toBeTruthy();
    expect(screen.queryByTestId('agreement-incomplete')).toBeNull();
  });
});
