import { describe, expect, it } from 'vitest';
import { collectionNoteFromDto } from '../collectionMappers';
import type { CollectionNoteDto } from '../collection';

const dto = (over: Partial<CollectionNoteDto> = {}): CollectionNoteDto => ({
  id: 'cn-1', number: 'CN-2026-0007', bookingId: 'b-1', machineId: 'm-1', branchId: 'br-1', relatedInvoiceId: null,
  noteDate: '2026-12-20', collectionAddress: 'Al Quoz', driverName: 'Ali', vehicleText: 'DXB-A-1', status: 'Scheduled',
  scheduledCollectionAt: null, pickedUpAt: null, collectedMovementId: null, collectedAt: null, closedAt: null, remarks: null,
  createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', rowVersion: 2, ...over,
});

describe('collection note mapping: pickup and QR', () => {
  it('maps who picked it up, how, and the QR printed on the note', () => {
    const n = collectionNoteFromDto(dto({
      status: 'Picked Up', pickedUpAt: '2026-12-20T07:30:00Z', pickedUpByName: 'Sam Driver', pickupMethod: 'QR_SCAN',
      qrPayload: 'AXLEOPS-CN:org:cn-1:CN-2026-0007:XYZ-007',
    }), { orgId: 'org', bookings: new Map() });
    expect(n).toMatchObject({
      status: 'Picked Up', pickedUpAt: '2026-12-20T07:30:00Z', pickedUpByName: 'Sam Driver', pickupMethod: 'QR_SCAN',
      qrPayload: 'AXLEOPS-CN:org:cn-1:CN-2026-0007:XYZ-007',
    });
  });
  it('leaves them empty for a note that is not picked up, and for older servers that do not send them', () => {
    const n = collectionNoteFromDto(dto({ pickedUpByName: null, pickupMethod: null }), { orgId: 'org', bookings: new Map() });
    expect(n.pickedUpByName).toBeUndefined();
    expect(n.pickupMethod).toBeUndefined();
    expect(collectionNoteFromDto(dto(), { orgId: 'org', bookings: new Map() }).qrPayload).toBeUndefined();
  });
});
