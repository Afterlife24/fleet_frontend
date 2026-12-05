// CRM details (Odoo-style opportunity fields): form state and conversion to the API patch.
import type { QuotationUpdateDto } from '@/types/api';
import type { Quotation } from '@/types/quotation';

/** Form state for the CRM details; shared by New quotation and Edit details. */
export interface CrmDetailsValue {
  probability: string;
  priority: number;
  contactName: string;
  contactPhone: string;
  expectedClosing: string;
  source: string;
  referredBy: string;
  /** Comma-separated in the form. */
  tags: string;
}

export const EMPTY_CRM_DETAILS: CrmDetailsValue = {
  probability: '', priority: 0, contactName: '', contactPhone: '', expectedClosing: '', source: '', referredBy: '', tags: '',
};

export function crmDetailsOf(q: Quotation): CrmDetailsValue {
  return {
    probability: q.probability === undefined ? '' : String(q.probability), priority: q.priority ?? 0,
    contactName: q.contactName ?? '', contactPhone: q.contactPhone ?? '', expectedClosing: q.expectedClosing ?? '',
    source: q.source ?? '', referredBy: q.referredBy ?? '', tags: (q.tags ?? []).join(', '),
  };
}

/** API fields for the CRM details (blank values clear the field). */
export function crmDetailsPatch(v: CrmDetailsValue): Pick<QuotationUpdateDto,
  'probability' | 'priority' | 'contactName' | 'contactPhone' | 'expectedClosing' | 'source' | 'referredBy' | 'tags'> {
  const text = (s: string) => (s.trim() === '' ? null : s.trim());
  return {
    probability: v.probability.trim() === '' ? null : Math.round(Number(v.probability)),
    priority: v.priority,
    contactName: text(v.contactName),
    contactPhone: text(v.contactPhone),
    expectedClosing: v.expectedClosing || null,
    source: (v.source || null) as QuotationUpdateDto['source'],
    referredBy: text(v.referredBy),
    tags: v.tags.split(',').map((t) => t.trim()).filter(Boolean),
  };
}

export function crmDetailsValid(v: CrmDetailsValue): boolean {
  if (v.probability.trim() === '') return true;
  const n = Number(v.probability);
  return Number.isFinite(n) && n >= 0 && n <= 100;
}

