import { describe, expect, it } from 'vitest';
import { deliveryNoteLayout, deliveryNotePdf, deliveryNoteSnapshot } from '@/services/deliveryNotePdf';
import type { DeliveryNoteDto } from '@/services/api/documents';

const dn: DeliveryNoteDto = {
  id: 'dn-1', number: 'DN-20260001', bookingId: 'b-1', bookingReference: 'QT-20260006', noteDate: '2026-12-05',
  deliveryAddress: 'PQR site, Dubai', deliveredAt: null, receivedByName: null, driverName: 'KLM', notes: null,
  fleetNo: 'XYZ-002', customerName: 'ABC Company LLC', customerCode: 'CUS-20260006', qtNumber: 'QT-20260006',
  qrPayload: 'AXLEOPS-DN:org:dn-1:QT-20260006:2026-12-05:XYZ-002',
  confirmedAt: null, confirmedByName: null, confirmationMethod: null,
  pocName: 'Mr KLM', pocPhone: '+971 50 200 0001', pocEmail: 'klm@abc.test', assetNo: 'AST-002', serialNo: 'SN-AB-19E-002',
  machineMake: 'ABC Lifts', machineModel: 'AB-19E', agreementNo: 'QT-20260006', hireStartDate: '2026-12-05', hireEndDate: '2027-06-03',
  createdAt: '2026-12-05T08:00:00.000Z', updatedAt: '2026-12-05T08:00:00.000Z', rowVersion: 1,
};
const company = {
  name: 'XYZ Rentals LLC', address: 'Plot A-1, Industrial Area 1', city: 'Dubai', countryCode: 'AE', phone: '+971 4 300 0000',
  email: 'info@xyz.test', taxRegistrationNo: '100000000000003', tradeLicense: 'TL-1',
};

describe('Delivery Note PDF', () => {
  it('encodes the server payload and prints customer, QT number and fleet under the QR', () => {
    const l = deliveryNoteLayout(deliveryNoteSnapshot(dn, company));
    expect(l.qr).toBe(dn.qrPayload);
    expect(l.qrCaption).toBe('ABC Company LLC \u00B7 QT-20260006 \u00B7 XYZ-002');
  });
  it('has the company letterhead, the POC, the hire details and the equipment table', () => {
    const l = deliveryNoteLayout(deliveryNoteSnapshot(dn, company));
    expect(l.letterhead).toEqual({
      name: 'XYZ Rentals LLC',
      lines: ['Plot A-1, Industrial Area 1, Dubai, AE', 'Tel: +971 4 300 0000  |  Email: info@xyz.test', 'TRN: 100000000000003  |  Trade Licence: TL-1'],
    });
    expect(l.meta).toEqual([['DN No.', 'DN-20260001'], ['Date', '05-12-2026'], ['Quotation No.', 'QT-20260006']]);
    expect(l.deliverTo).toEqual(expect.arrayContaining([
      ['Customer', 'ABC Company LLC'], ['Customer ID', 'CUS-20260006'], ['POC contact name', 'Mr KLM'],
      ['POC contact phone', '+971 50 200 0001'], ['POC email', 'klm@abc.test'], ['Delivery address', 'PQR site, Dubai'],
    ]));
    expect(l.hireDetails).toEqual(expect.arrayContaining([['Hire period', '05-12-2026 to 03-06-2027'], ['Driver', 'KLM'], ['Received by', '-']]));
    expect(l.equipment.row).toEqual(['1', 'XYZ-002', 'AST-002', 'ABC Lifts AB-19E', 'SN-AB-19E-002', '1']);
    expect(l.signatures).toEqual(['Delivered by (Driver)', 'Received by (Customer)', 'For XYZ Rentals LLC']);
  });
  it('shows the scan instruction while pending, and the delivered stamp with who and how once delivered', () => {
    expect(deliveryNoteLayout(deliveryNoteSnapshot(dn, company)).status).toEqual({
      delivered: false, text: 'Site Supervisor: scan this code at the site to confirm the delivery and start the hire.',
    });
    const delivered = { ...dn, deliveredAt: '2026-12-05T09:15:00.000Z', confirmedAt: '2026-12-05T09:15:00.000Z', confirmedByName: 'ABC', confirmationMethod: 'MANUAL' as const };
    expect(deliveryNoteLayout(deliveryNoteSnapshot(delivered, company)).status).toEqual({
      delivered: true, text: 'DELIVERED 05-12-2026 09:15 by ABC (marked as delivered)',
    });
  });
  it('prints dashes, not blanks, when the company profile or POC is missing', () => {
    const l = deliveryNoteLayout(deliveryNoteSnapshot({ ...dn, pocName: null, pocEmail: null }, undefined));
    expect(l.letterhead).toEqual({ name: '-', lines: [] });
    expect(l.deliverTo).toEqual(expect.arrayContaining([['POC contact name', '-'], ['POC email', '-']]));
  });
  it('renders a one-page A4 PDF', async () => {
    const blob = await deliveryNotePdf(deliveryNoteSnapshot({ ...dn, notes: 'Deliver to gate 3. Call the POC 30 minutes before arrival.' }, company));
    const text = new TextDecoder('latin1').decode(new Uint8Array(await blob.arrayBuffer()));
    expect(text.startsWith('%PDF-')).toBe(true);
    expect((text.match(/\/Type \/Page\b/g) ?? []).length).toBe(1);
  });
});
