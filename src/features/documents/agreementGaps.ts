import { describeApiError } from '@/components/common/ApiStatus';

/** Hire agreement fields an invoice needs; the server names them in `fieldErrors` as `missing_in_agreement`. */
export const AGREEMENT_FIELD_LABELS: Record<string, string> = {
  deliveryLocation: 'Delivery location',
  monthlyRental: 'Monthly rental',
  transportationCharges: 'Transportation charges',
  paymentTerms: 'Payment terms',
  paymentMethod: 'Payment method',
};

/** The agreement fields the server says are missing, in a stable order; [] for any other error. */
export function missingAgreementFields(err: unknown): string[] {
  if (err == null) return [];
  const fe = describeApiError(err).fieldErrors ?? {};
  return Object.keys(AGREEMENT_FIELD_LABELS).filter((k) => fe[k] === 'missing_in_agreement')
    .concat(Object.keys(fe).filter((k) => fe[k] === 'missing_in_agreement' && !(k in AGREEMENT_FIELD_LABELS)));
}

/** Link to the quotation's hire agreement, opened with the missing fields highlighted. */
export function agreementFixLink(quotationId: string, missing: string[]): string {
  const q = new URLSearchParams({ quotation: quotationId });
  if (missing.length) q.set('missing', missing.join(','));
  return `/docs/quotation?${q.toString()}`;
}

/** Whether an agreement field still has no usable value (empty text, or 0 for an amount). */
export function agreementFieldEmpty(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === 'number') return !(value > 0);
  const s = String(value).trim();
  return s === '' || (/^-?\d+(\.\d+)?$/.test(s) && Number(s) <= 0);
}
