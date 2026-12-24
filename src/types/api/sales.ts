// Quotation, hire agreement and customer LPO contracts (Requirements 12 to 14). Money is a decimal string.
export const QUOTATION_PHASES = ['AWAITING', 'TENDER', 'LOST', 'WON'] as const;
export type QuotationPhase = (typeof QUOTATION_PHASES)[number];
export const AGREEMENT_STATUS_VALUES = ['Draft', 'Active', 'Completed', 'Cancelled'] as const;
export type AgreementStatusValue = (typeof AGREEMENT_STATUS_VALUES)[number];

export interface QuotationDto {
  id: string;
  branchId: string | null;
  customerId: string;
  quotationNo: string;
  email: string | null;
  crmHaReference: string | null;
  amount: string;
  currencyCode: string;
  phase: QuotationPhase;
  salesUserId: string | null;
  validUntil: string | null;
  lostReason: string | null;
  lostAt: string | null;
  lostBy: string | null;
  wonAt: string | null;
  notes: string | null;
  /** Chance of winning, 0-100. */
  probability: number | null;
  /** 0-3 stars. */
  priority: number;
  contactName: string | null;
  contactPhone: string | null;
  expectedClosing: string | null;
  source: QuotationSource | null;
  referredBy: string | null;
  tags: string[];
  /** Display names (read only). */
  salesUserName: string | null;
  lostByName: string | null;
  customAttributes: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  rowVersion: number;
}

/** `POST /api/v1/quotations` (requires `Idempotency-Key`). */
export interface QuotationCreateDto {
  customerId: string;
  email?: string | null;
  crmHaReference?: string | null;
  amount: string | number;
  currencyCode?: string;
  branchId?: string | null;
  salesUserId?: string | null;
  validUntil?: string | null;
  notes?: string | null;
  probability?: number | null;
  priority?: number;
  contactName?: string | null;
  contactPhone?: string | null;
  expectedClosing?: string | null;
  source?: QuotationSource | null;
  referredBy?: string | null;
  tags?: string[];
  customAttributes?: Record<string, unknown>;
  /** Fleet and hire dates (CRM New quotation); all three together. They fill the quotation's hire agreement. */
  machineId?: string;
  hireStartDate?: string;
  hireEndDate?: string;
}

/** Where the enquiry came from (same list as the server). */
export const QUOTATION_SOURCES = ['Website', 'Referral', 'Phone', 'Email', 'Walk-in', 'Tender portal', 'Repeat customer', 'Other'] as const;
export type QuotationSource = (typeof QUOTATION_SOURCES)[number];

/** `PATCH /api/v1/quotations/:id` (requires `If-Match`). */
export type QuotationUpdateDto = Partial<QuotationCreateDto>;

export interface QuotationPhaseChangeDto {
  toPhase: QuotationPhase;
  reason?: string;
}

export interface PhaseHistoryDto {
  id: string;
  quotationId: string;
  fromPhase: QuotationPhase | null;
  toPhase: QuotationPhase;
  actorUserId: string | null;
  actorName: string | null;
  reason: string | null;
  source: string;
  occurredAt: string;
}

/** Detail fields are null while the agreement is the quotation's automatic blank Draft. */
export interface HireAgreementDto {
  id: string;
  quotationId: string;
  customerId: string;
  agreementNo: string;
  agreementDate: string;
  status: AgreementStatusValue;
  issuerSnapshot: Record<string, unknown>;
  customerSnapshot: Record<string, unknown>;
  equipmentName: string | null;
  equipmentModel: string | null;
  serialNumber: string | null;
  /** The fleet (machine) the agreement is for, when chosen from the fleet list. */
  machineId?: string | null;
  quantity: number;
  capacity: string;
  workingHeight: string;
  deliveryLocation: string | null;
  hireStartDate: string | null;
  hireEndDate: string | null;
  hireDuration: string;
  monthlyRental: string | null;
  transportationCharges: string | null;
  subtotal: string | null;
  vatAmount: string | null;
  totalAmount: string | null;
  paymentTerms: string | null;
  paymentTermDays: number;
  securityDeposit: string;
  paymentMethod: string | null;
  sentAt: string | null;
  receivedAt: string | null;
  crmHaReference: string | null;
  createdAt: string;
  updatedAt: string;
  rowVersion: number;
}

/** `POST /api/v1/hire-agreements` (requires `Idempotency-Key`). Totals and snapshots are computed by the server. */
export interface HireAgreementCreateDto {
  quotationId: string;
  customerId: string;
  agreementDate?: string;
  status?: AgreementStatusValue;
  equipmentName: string;
  equipmentModel: string;
  serialNumber: string;
  machineId?: string | null;
  quantity?: number;
  capacity?: string;
  workingHeight?: string;
  deliveryLocation: string;
  hireStartDate: string;
  hireEndDate: string;
  hireDuration?: string;
  monthlyRental: string | number;
  transportationCharges?: string | number;
  paymentTerms: string;
  paymentTermDays?: number;
  securityDeposit?: string | number;
  paymentMethod: string;
}

/** `PATCH /api/v1/hire-agreements/:id` (requires `If-Match`). */
export type HireAgreementUpdateDto = Partial<Omit<HireAgreementCreateDto, 'quotationId' | 'customerId'>>;

export interface CustomerLpoDto {
  id: string;
  quotationId: string;
  hireAgreementId: string | null;
  customerId: string;
  lpoNo: string;
  receivedOn: string;
  validUntil: string | null;
  amount: string | null;
  currencyCode: string;
  /** The attached LPO file (PDF, PNG or JPEG); download through `/files/:id/content`. */
  fileId: string | null;
  fileName: string | null;
  fileContentType: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  rowVersion: number;
}

/** `POST /api/v1/customer-lpos` (requires `Idempotency-Key`). */
export interface CustomerLpoCreateDto {
  quotationId: string;
  customerId: string;
  hireAgreementId?: string | null;
  lpoNo: string;
  receivedOn: string;
  validUntil?: string | null;
  amount?: string | number | null;
  currencyCode?: string;
  fileId?: string | null;
  notes?: string | null;
}

/** `PATCH /api/v1/customer-lpos/:id` (requires `If-Match`). */
export type CustomerLpoUpdateDto = Partial<Omit<CustomerLpoCreateDto, 'quotationId' | 'customerId'>>;
