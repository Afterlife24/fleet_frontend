import type { BaseEntity, ISODate } from './common';

export type QuotationPhase = 'Awaiting' | 'Tender' | 'Lost' | 'Won';
export const PHASES: readonly QuotationPhase[] = ['Awaiting', 'Tender', 'Lost', 'Won'];

export interface PhaseHistoryEntry {
  id: string;
  timestamp: ISODate;
  user: string;
  /** null for the creation entry */
  fromPhase: QuotationPhase | null;
  toPhase: QuotationPhase;
  /** Lost reason or reopen reason */
  reason?: string;
}

export interface Quotation extends BaseEntity {
  orgId: string;
  number: string;
  /** One per company. A repeat quotation from the same company reuses it. */
  hireAgreementNo: string;
  email?: string;
  customerId: string;
  customerName: string;
  amount: number;
  currency: string;
  phase: QuotationPhase;
  lostReason?: string;
  lostAt?: ISODate;
  lostBy?: string;
  salesRep?: string;
  /** Quotation expiry date. */
  validUntil?: ISODate;
  notes?: string;
  /** Sales details. */
  probability?: number;
  /** 0-3 stars. */
  priority?: number;
  /** POC (point of contact at the customer): name, phone and `email`. */
  contactName?: string;
  contactPhone?: string;
  expectedClosing?: ISODate;
  source?: string;
  referredBy?: string;
  tags?: string[];
  history: PhaseHistoryEntry[];
}

export type QuotationDraft = Pick<Quotation, 'customerName' | 'amount'> &
  Partial<Pick<Quotation, 'customerId' | 'hireAgreementNo' | 'email' | 'currency' | 'salesRep' | 'validUntil' | 'notes'>>;

export const DEFAULT_LOST_REASONS = [
  'Price too high',
  'Competitor chosen',
  'Project cancelled',
  'No response',
  'Other',
] as const;
