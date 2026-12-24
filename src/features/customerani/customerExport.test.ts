import { describe, expect, it } from 'vitest';
import type { CustomerANI } from '@/types/customerani';
import { csvCell, customersCsv, exportFileName } from './customerExport';

const row = (over: Partial<CustomerANI> = {}): CustomerANI => ({
  id: 'c-1', fleetLogId: '', aniRavaliActive: false, customerId: 'CUST-000001', customerName: 'ABC Company LLC',
  trn: '100000000000001', address: 'Dubai', attl: 500000, contactNumber: '+971 50 200 0001', attn: 'Mr KLM',
  email: 'klm@abc.test', companyEmail: 'info@abc.test', status: 'Active', branchName: 'Dubai', createdAt: '', updatedAt: '', ...over,
} as CustomerANI);

describe('customer export', () => {
  it('quotes commas, quotes and new lines', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line1\nline2')).toBe('"line1\nline2"');
  });
  it('neutralises spreadsheet formulas', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell('+971')).toBe("'+971");
    expect(csvCell('-1')).toBe("'-1");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
  });
  it('writes a BOM, a header row and one line per customer', () => {
    const csv = customersCsv([row(), row({ id: 'c-2', customerId: 'CUST-000002', customerName: 'شركة, LLC' })]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).trimEnd().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe('Company,Company email,Contact person,Contact phone,Contact email,TRN,Address,Branch,Credit limit (AED),Status');
    expect(lines[1]).toBe("ABC Company LLC,info@abc.test,Mr KLM,'+971 50 200 0001,klm@abc.test,100000000000001,Dubai,Dubai,500000,Active");
    expect(lines[2]).toContain('"شركة, LLC"');
  });
  it('names the file with the date', () => {
    expect(exportFileName('csv', new Date('2026-03-05T10:00:00Z'))).toBe('customers-2026-03-05.csv');
    expect(exportFileName('pdf', new Date('2026-03-05T10:00:00Z'))).toBe('customers-2026-03-05.pdf');
  });
});
