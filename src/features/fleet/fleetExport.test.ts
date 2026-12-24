import { describe, expect, it } from 'vitest';
import type { Machine } from '@/types/machine';
import { fleetCsv, fleetFileName, fleetPdf } from './fleetExport';

const machine = (over: Partial<Machine> = {}): Machine => ({
  id: 'm-1', assetNumber: 'AST-001', fleetNo: 'XYZ-001', serialNumber: 'SN-1', make: 'JLG', model: '600AJ', category: 'Articulating Boom',
  status: 'Available', branchId: 'b-1', branchName: 'Dubai Yard', powerSource: 'Diesel', platformHeight: 18, workingHeight: 20, capacity: 230,
  year: 2022, hoursOperated: 1250, location: 'Al Quoz', tpcExpiryDate: '2027-06-30', tpcSupplier: 'ABC Inspection',
  lastInspection: '', nextInspection: '', nextPHI: '', nextMandatory: '', documents: [], repairHistory: [], timeline: [],
  createdAt: '', updatedAt: '', ...over,
} as Machine);

describe('fleet export', () => {
  it('writes one CSV line per machine with the current certificate TPC ID', () => {
    const csv = fleetCsv([machine(), machine({ id: 'm-2', fleetNo: undefined, assetNumber: 'AST-002', tpcExpiryDate: undefined, currentCustomer: 'ABC, LLC' })],
      (id) => (id === 'm-1' ? { tpcId: 'TPC-001' } : undefined));
    const lines = csv.slice(1).trimEnd().split('\r\n');
    expect(lines[0]).toBe('Fleet No,Asset No,Serial No,Make / Model,Category,Power,Year,Hours,Branch,Location,Status,Customer,TPC ID,TPC expiry,TPC supplier');
    expect(lines[1]).toBe('XYZ-001,AST-001,SN-1,JLG 600AJ,Articulating Boom,Diesel,2022,1250,Dubai Yard,Al Quoz,Available,,TPC-001,2027-06-30,ABC Inspection');
    // No fleet number falls back to the asset number; no certificate leaves TPC ID and expiry empty.
    expect(lines[2]).toBe('AST-002,AST-002,SN-1,JLG 600AJ,Articulating Boom,Diesel,2022,1250,Dubai Yard,Al Quoz,Available,"ABC, LLC",,,ABC Inspection');
  });
  it('builds a PDF that pages long lists', async () => {
    const rows = Array.from({ length: 80 }, (_, i) => machine({ id: `m-${i}`, fleetNo: `XYZ-${i}` }));
    const blob = await fleetPdf(rows, () => undefined, { companyName: 'XYZ Rentals LLC', generatedAt: new Date('2026-12-24T08:00:00Z') });
    const text = new TextDecoder('latin1').decode(new Uint8Array(await blob.arrayBuffer()));
    expect(text.startsWith('%PDF-')).toBe(true);
    expect((text.match(/\/Type \/Page\b/g) ?? []).length).toBeGreaterThan(1);
  });
  it('names the file with the date', () => {
    expect(fleetFileName('pdf', new Date('2026-03-05T10:00:00Z'))).toBe('fleet-2026-03-05.pdf');
  });
});
