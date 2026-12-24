// Customer list export: CSV (for Excel) and PDF (A4 landscape table), built on the shared table export.
import type { CustomerANI } from '@/types/customerani';
import { csvCell, datedFileName, tablePdf, toCsv, type ExportColumn } from '@/utils/tableExport';

export { csvCell };

export const CUSTOMER_EXPORT_COLUMNS: ExportColumn<CustomerANI>[] = [
  { header: 'Company', value: (c) => c.customerName, width: 1.8 },
  { header: 'Company email', value: (c) => c.companyEmail ?? '', width: 1.6 },
  { header: 'Contact person', value: (c) => c.attn ?? '', width: 1.3 },
  { header: 'Contact phone', value: (c) => c.contactNumber, width: 1.2 },
  { header: 'Contact email', value: (c) => c.email ?? '', width: 1.6 },
  { header: 'TRN', value: (c) => c.trn, width: 1.2 },
  { header: 'Address', value: (c) => c.address, width: 2 },
  { header: 'Branch', value: (c) => c.branchName, width: 1 },
  { header: 'Credit limit (AED)', value: (c) => String(c.attl ?? 0), width: 1 },
  { header: 'Status', value: (c) => c.status, width: 0.8 },
];

export const customersCsv = (rows: readonly CustomerANI[]): string => toCsv(rows, CUSTOMER_EXPORT_COLUMNS);

/** File name with today's date, e.g. customers-2026-12-22.csv */
export const exportFileName = (ext: 'csv' | 'pdf', today: Date = new Date()): string => datedFileName('customers', ext, today);

export const customersPdf = (rows: readonly CustomerANI[], meta: { companyName: string; generatedAt?: Date }): Promise<Blob> =>
  tablePdf(rows, CUSTOMER_EXPORT_COLUMNS, { title: 'Customers', noun: ['customer', 'customers'], ...meta });
