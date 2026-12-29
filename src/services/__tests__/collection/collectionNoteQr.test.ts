import { describe, expect, it } from 'vitest';
import { COLLECTION_QR_CAPTION, collectionNoteContent } from '@/services/collectionPdf';
import { buildQrPayload } from '@/services/collectionCore';
import type { CollectionNote } from '@/types/collection';

const cn = (over: Partial<CollectionNote> = {}): CollectionNote => ({
  id: 'cn-1', orgId: 'org-1', number: 'CN-2026-0007', status: 'Scheduled', date: '2026-12-20', collectionAddress: 'Site A',
  driver: '', vehicle: '', remarks: '', machineId: 'm-1', fleetNo: 'XYZ-007', machineDescription: 'JLG 600S', serialNumber: 'SN-7',
  customerName: 'DEF', customerId: 'c-1', bookingId: 'b-1', bookingRef: 'BK-1', hireAgreementId: '', hireAgreementNo: '',
  quotationId: '', quotationNo: 'QT-1', invoiceId: '', invoiceNo: 'QT-1', site: 'Site A', missing: [], refNotes: [],
  signedStatus: 'Pending', createdAt: '', updatedAt: '', ...over,
});

describe('collection note PDF QR', () => {
  it('prints the note QR from the server with the pickup / Gate IN caption', () => {
    const qrPayload = 'AXLEOPS-CN:org-1:cn-1:CN-2026-0007:XYZ-007';
    const c = collectionNoteContent(cn({ qrPayload }));
    expect(c.qr).toBe(qrPayload);
    expect(c.qrCaption).toBe(COLLECTION_QR_CAPTION);
    expect(COLLECTION_QR_CAPTION).toBe('Scan at pickup and at Gate IN');
  });
  it('falls back to the machine QR with the fleet number for a note without a QR', () => {
    const c = collectionNoteContent(cn());
    expect(c.qr).toBe(buildQrPayload({ id: 'm-1', orgId: 'org-1', fleetNo: 'XYZ-007', assetNumber: 'XYZ-007' }));
    expect(c.qrCaption).toBe('XYZ-007');
  });
});
describe('collection note PDF content', () => {
  const company = {
    name: 'JA Rentals', address: 'Plot 5', city: 'Dubai', countryCode: 'AE', phone: '+971 4 000 0000', email: 'ops@ja.ae',
    taxRegistrationNo: '100200300', tradeLicense: 'TL-1', timezone: 'Asia/Dubai',
  };
  const at = new Date('2026-12-21T06:00:00.000Z');
  it('prints the company letterhead, title, number and footer like the delivery note', () => {
    const c = collectionNoteContent(cn(), company, at);
    expect(c.letterhead.name).toBe('JA Rentals');
    expect(c.letterhead.lines).toEqual(['Plot 5, Dubai, AE', 'Tel: +971 4 000 0000  |  Email: ops@ja.ae', 'TRN: 100200300  |  Trade Licence: TL-1']);
    expect(c.title).toBe('COLLECTION NOTE');
    expect(c.meta).toEqual([['CN No.', 'CN-2026-0007'], ['Date', '20-12-2026'], ['Status', 'Scheduled']]);
    expect(c.footer.left).toContain('Collection Note CN-2026-0007');
    expect(c.footer.generated).toBe('Generated 21-12-2026 10:00');
  });
  it('shows the info grid, equipment and remarks', () => {
    const c = collectionNoteContent(cn({ driver: 'Ali', vehicle: 'ABC-1234', hireAgreementNo: 'HA-9', scheduledCollectionAt: '2026-12-20T05:30:00.000Z' }), company, at);
    expect(c.collectFrom).toEqual([['Customer', 'DEF'], ['Site / address', 'Site A']]);
    expect(c.collectionDetails).toEqual([
      ['Quotation No.', 'QT-1'], ['Hire agreement No.', 'HA-9'], ['Booking ref', 'BK-1'],
      ['Collection date', '20-12-2026 09:30'], ['Driver', 'Ali'], ['Vehicle', 'ABC-1234'],
    ]);
    expect(c.equipment.row).toEqual(['1', 'XYZ-007', 'JLG 600S', 'SN-7', '1']);
    expect(c.remarks).toBe('-');
  });
  it('states pickup and collection with time, who and how', () => {
    const picked = collectionNoteContent(cn({ status: 'Picked Up', pickedUpAt: '2026-12-20T07:30:00.000Z', pickedUpByName: 'Sam', pickupMethod: 'QR_SCAN' }), company, at);
    expect(picked.status.lines[0]).toBe('PICKED UP 20-12-2026 11:30 by Sam (QR scan)');
    const collected = collectionNoteContent(cn({
      status: 'Collected', pickedUpAt: '2026-12-20T07:30:00.000Z', pickupMethod: 'MANUAL',
      collectedAt: '2026-12-20T10:00:00.000Z', collectedByGateRef: 'GP-0421',
    }), company, at);
    expect(collected.status.lines).toEqual([
      'COLLECTED 20-12-2026 14:00 at Gate IN, gate pass GP-0421',
      'PICKED UP 20-12-2026 11:30 (marked as picked up)',
    ]);
    expect(collectionNoteContent(cn({ status: 'Draft' })).status.heading).toBe('Draft');
  });
});
