import { describe, expect, it, vi } from 'vitest';
vi.mock('@/hooks/api/useCollectionApi', () => ({}));
vi.mock('@/services/collectionPdf', () => ({}));
vi.mock('@/hooks/useApiResources', () => ({}));
import { pickupText } from './CollectionDetail';

describe('pickupText', () => {
  const at = '2026-12-20T07:30:00.000Z';
  it('says who picked it up and how', () => {
    expect(pickupText({ pickedUpAt: at, pickedUpByName: 'Sam', pickupMethod: 'QR_SCAN' })).toMatch(/^Picked up .+ by Sam \(QR scan\)$/);
    expect(pickupText({ pickedUpAt: at, pickedUpByName: 'Ali', pickupMethod: 'MANUAL' })).toMatch(/^Picked up .+ by Ali \(marked as picked up\)$/);
  });
  it('leaves out what is not known', () => {
    expect(pickupText({ pickedUpAt: at })).toMatch(/^Picked up [^()]+$/);
    expect(pickupText({})).toBe('');
  });
});
