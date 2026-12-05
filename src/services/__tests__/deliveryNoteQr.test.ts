import { describe, expect, it } from 'vitest';
import { deliveryNoteContent, deliveryNoteSnapshot } from '@/services/deliveryNotePdf';
import type { DeliveryNoteDto } from '@/services/api/documents';

const dn: DeliveryNoteDto = {
  id: 'dn-1', number: 'DN-20260001', bookingId: 'b-1', bookingReference: 'QT-20260006', noteDate: '2026-12-05',
  deliveryAddress: 'PQR site, Dubai', deliveredAt: null, receivedByName: null, driverName: 'KLM', notes: null,
  fleetNo: 'XYZ-002', customerCode: 'CUS-20260006', qrPayload: 'AXLEOPS-DN:org:dn-1:CUS-20260006:XYZ-002',
  confirmedAt: null, confirmedByName: null, createdAt: '2026-12-05T08:00:00.000Z', updatedAt: '2026-12-05T08:00:00.000Z', rowVersion: 1,
};

describe('Delivery Note QR on the PDF', () => {
  it('encodes the server payload, prints fleet and customer under it and lists the customer ID', () => {
    const content = deliveryNoteContent(deliveryNoteSnapshot(dn, undefined));
    expect(content.qr).toBe(dn.qrPayload);
    expect(content.qrCaption).toBe('XYZ-002 · CUS-20260006');
    const rows = content.sections.flatMap((s) => s.rows);
    expect(rows).toContainEqual(['Customer ID', 'CUS-20260006']);
    expect(rows).toContainEqual(['Fleet No', 'XYZ-002']);
  });
});
