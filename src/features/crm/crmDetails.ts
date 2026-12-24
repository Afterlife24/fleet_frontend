// Quotation details: the POC (point of contact at the customer) and the sales details. Form state shared by
// New quotation and Edit details, and its conversion to the API patch.
import type { QuotationUpdateDto } from '@/types/api';
import type { CustomerANI } from '@/types/customerani';
import type { Quotation } from '@/types/quotation';

export interface CrmDetailsValue {
  /** POC details. Name, phone and email are required. */
  contactName: string;
  contactPhone: string;
  email: string;
  /** Sales details. */
  probability: string;
  priority: number;
  expectedClosing: string;
  source: string;
  referredBy: string;
  /** Comma-separated in the form. */
  tags: string;
}

export const EMPTY_CRM_DETAILS: CrmDetailsValue = {
  contactName: '', contactPhone: '', email: '',
  probability: '', priority: 0, expectedClosing: '', source: '', referredBy: '', tags: '',
};

export const POC_LABELS = {
  contactName: 'POC contact name',
  contactPhone: 'POC contact phone',
  email: 'POC email',
} as const;

/** The POC details a customer was created with: contact person, contact phone and email. */
export function pocFromCustomer(c: Pick<CustomerANI, 'attn' | 'contactNumber' | 'email'> | undefined): Pick<CrmDetailsValue, 'contactName' | 'contactPhone' | 'email'> {
  return { contactName: c?.attn?.trim() ?? '', contactPhone: c?.contactNumber?.trim() ?? '', email: c?.email?.trim() ?? '' };
}

export function crmDetailsOf(q: Quotation): CrmDetailsValue {
  return {
    contactName: q.contactName ?? '', contactPhone: q.contactPhone ?? '', email: q.email ?? '',
    probability: q.probability === undefined ? '' : String(q.probability), priority: q.priority ?? 0,
    expectedClosing: q.expectedClosing ?? '', source: q.source ?? '', referredBy: q.referredBy ?? '',
    tags: (q.tags ?? []).join(', '),
  };
}

/** API fields for the details (blank optional values clear the field). */
export function crmDetailsPatch(v: CrmDetailsValue): Pick<QuotationUpdateDto,
  'email' | 'probability' | 'priority' | 'contactName' | 'contactPhone' | 'expectedClosing' | 'source' | 'referredBy' | 'tags'> {
  const text = (s: string) => (s.trim() === '' ? null : s.trim());
  return {
    contactName: text(v.contactName),
    contactPhone: text(v.contactPhone),
    email: text(v.email),
    probability: v.probability.trim() === '' ? null : Math.round(Number(v.probability)),
    priority: v.priority,
    expectedClosing: v.expectedClosing || null,
    source: (v.source || null) as QuotationUpdateDto['source'],
    referredBy: text(v.referredBy),
    tags: v.tags.split(',').map((t) => t.trim()).filter(Boolean),
  };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Field errors for the POC details: name, phone and email required, and the email well formed. */
export function pocErrors(v: Pick<CrmDetailsValue, 'contactName' | 'contactPhone' | 'email'>): Partial<Record<'contactName' | 'contactPhone' | 'email', string>> {
  const out: Partial<Record<'contactName' | 'contactPhone' | 'email', string>> = {};
  if (!v.contactName.trim()) out.contactName = `${POC_LABELS.contactName} is required`;
  if (!v.contactPhone.trim()) out.contactPhone = `${POC_LABELS.contactPhone} is required`;
  if (!v.email.trim()) out.email = `${POC_LABELS.email} is required`;
  else if (!EMAIL.test(v.email.trim())) out.email = 'Enter a valid email';
  return out;
}

export function probabilityValid(v: Pick<CrmDetailsValue, 'probability'>): boolean {
  if (v.probability.trim() === '') return true;
  const n = Number(v.probability);
  return Number.isFinite(n) && n >= 0 && n <= 100;
}

/** Everything needed to save: valid POC details and a probability of 0 to 100 (or none). */
export function crmDetailsValid(v: CrmDetailsValue): boolean {
  return probabilityValid(v) && Object.keys(pocErrors(v)).length === 0;
}
