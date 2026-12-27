import { describe, expect, it } from 'vitest';
import { ApiClientError } from '@/services/api/http';
import { agreementFieldEmpty, agreementFixLink, missingAgreementFields } from './agreementGaps';

describe('agreement gaps', () => {
  it('reads the missing fields from the server error, and nothing from other errors', () => {
    const err = new ApiClientError({
      status: 422, code: 'BUSINESS_RULE' as never, message: 'x', correlationId: 'c',
      fieldErrors: { paymentMethod: 'missing_in_agreement', deliveryLocation: 'missing_in_agreement', other: 'invalid' },
    });
    expect(missingAgreementFields(err)).toEqual(['deliveryLocation', 'paymentMethod']);
    expect(missingAgreementFields(new Error('boom'))).toEqual([]);
    expect(missingAgreementFields(null)).toEqual([]);
  });
  it('links to the agreement of the quotation with the fields to highlight', () => {
    expect(agreementFixLink('q-1', ['monthlyRental', 'paymentTerms'])).toBe('/docs/quotation?quotation=q-1&missing=monthlyRental%2CpaymentTerms');
  });
  it('treats blanks and zero amounts as empty', () => {
    expect([null, '', '  ', 0, '0', '0.00'].every(agreementFieldEmpty)).toBe(true);
    expect([500, '500', 'Dubai', 'Cheque'].some(agreementFieldEmpty)).toBe(false);
  });
});
