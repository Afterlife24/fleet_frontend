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
