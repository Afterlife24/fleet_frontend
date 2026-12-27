// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AgreementIncompleteNotice } from './AgreementIncompleteNotice';

afterEach(cleanup);

describe('AgreementIncompleteNotice', () => {
  it('names the missing fields in plain words and links to that quotation’s agreement', () => {
    render(
      <MemoryRouter>
        <AgreementIncompleteNotice quotationId="q-16" quotationNo="QT-20260016" missing={['deliveryLocation', 'monthlyRental', 'paymentMethod']} />
      </MemoryRouter>,
    );
    expect(screen.getByText('The hire agreement for QT-20260016 is not filled in yet')).toBeTruthy();
    for (const label of ['Delivery location', 'Monthly rental', 'Payment method']) expect(screen.getByText(label)).toBeTruthy();
    expect(screen.queryByText(/missing_in_agreement/)).toBeNull();
    expect(screen.queryByText(/deliveryLocation/)).toBeNull();
    const link = screen.getByRole('link', { name: /Fill in the hire agreement/ });
    expect(link.getAttribute('href')).toBe('/docs/quotation?quotation=q-16&missing=deliveryLocation%2CmonthlyRental%2CpaymentMethod');
  });
});
