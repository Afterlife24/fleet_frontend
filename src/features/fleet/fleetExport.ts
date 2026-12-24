// Fleet list export: CSV (for Excel) and PDF (A4 landscape table), built on the shared table export.
import type { Machine } from '@/types/machine';
import type { LicenseDto } from '@/services/api/licenses';
import { datedFileName, tablePdf, toCsv, type ExportColumn } from '@/utils/tableExport';

/** The fleet's current certificate (latest uploaded license), if any. */
export type LicenseLookup = (machineId: string) => Pick<LicenseDto, 'tpcId'> | undefined;

const num = (v: number | null | undefined) => (v === null || v === undefined || Number.isNaN(v) ? '' : String(v));

export function fleetExportColumns(license: LicenseLookup): ExportColumn<Machine>[] {
  return [
    { header: 'Fleet No', value: (m) => m.fleetNo ?? m.assetNumber, width: 1 },
    { header: 'Asset No', value: (m) => m.assetNumber, width: 1 },
    { header: 'Serial No', value: (m) => m.serialNumber, width: 1.1 },
    { header: 'Make / Model', value: (m) => `${m.make} ${m.model}`.trim(), width: 1.5 },
    { header: 'Category', value: (m) => m.category, width: 1.1 },
    { header: 'Power', value: (m) => m.powerSource ?? '', width: 0.7 },
    { header: 'Year', value: (m) => (m.year ? String(m.year) : ''), width: 0.5 },
    { header: 'Hours', value: (m) => num(m.hoursOperated), width: 0.6 },
    { header: 'Branch', value: (m) => m.branchName, width: 1 },
    { header: 'Location', value: (m) => m.location, width: 1.2 },
    { header: 'Status', value: (m) => m.status, width: 0.8 },
    { header: 'Customer', value: (m) => m.currentCustomer ?? '', width: 1.2 },
    { header: 'TPC ID', value: (m) => license(m.id)?.tpcId ?? '', width: 0.9 },
    { header: 'TPC expiry', value: (m) => m.tpcExpiryDate ?? '', width: 0.8 },
    { header: 'TPC supplier', value: (m) => m.tpcSupplier ?? '', width: 1 },
  ];
}

export const fleetCsv = (rows: readonly Machine[], license: LicenseLookup): string => toCsv(rows, fleetExportColumns(license));

export const fleetPdf = (
  rows: readonly Machine[], license: LicenseLookup, meta: { companyName: string; generatedAt?: Date },
): Promise<Blob> => tablePdf(rows, fleetExportColumns(license), { title: 'Fleet', noun: ['machine', 'machines'], ...meta });

/** e.g. fleet-2026-12-22.csv */
export const fleetFileName = (ext: 'csv' | 'pdf', today: Date = new Date()): string => datedFileName('fleet', ext, today);
