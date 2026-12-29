// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// Driver and vehicle dropdowns read the Transport lists.
vi.mock('@/hooks/api/useTransportApi', () => ({
  useApiDrivers: () => ({ isLoading: false, data: ['Ali', 'Omar', 'KLM'].map((name, i) => ({ id: `d-${i}`, name, phone: '+971 50 000 000' + i })) }),
  useApiTransportVehicles: () => ({ isLoading: false, data: [{ id: 'v-1', registrationNo: 'ABC-1234', vehicleType: 'Low Bed' }] }),
}));
const pdf = vi.hoisted(() => ({ collectionNotePdf: vi.fn(), downloadBlob: vi.fn() }));
vi.mock('@/services/collectionPdf', () => pdf);
const company = { name: 'JA Rentals', address: 'Plot 5', city: 'Dubai', countryCode: 'AE', phone: '+971 4 000 0000', email: 'ops@ja.ae', taxRegistrationNo: '100', tradeLicense: 'TL-1' };
vi.mock('@/hooks/useApiResources', () => ({ useCompanyProfile: () => ({ data: company }) }));
vi.mock('@/lib/toast-helper', () => ({ toastError: vi.fn(), toastSuccess: vi.fn() }));

let notes: unknown[] = [];
const pickedUp = vi.fn();
const cancel = vi.fn();
const update = vi.fn();
vi.mock('@/hooks/api/useCollectionApi', () => ({
  useCollectionNotes: () => ({ data: notes, isLoading: false, refetch: vi.fn() }),
  useOwnerDocuments: () => ({ data: [] }),
  useUpdateCollectionNote: () => ({ mutate: update, isPending: false }),
  useMarkPickedUp: () => ({ mutate: pickedUp, isPending: false }),
  useCancelCollection: () => ({ mutate: cancel, isPending: false }),
  useAttachSignedCopy: () => ({ mutate: vi.fn(), isPending: false }),
  useStoreGeneratedPdf: () => ({ mutate: vi.fn(), isPending: false }),
  activeSignedCopy: () => undefined,
  docSnapshot: (d: unknown) => d,
  fetchCollectionNote: vi.fn(),
  openStoredFile: vi.fn(),
}));

import { CollectionDetail } from './CollectionDetail';
import type { CollectionNote, CollectionStatus } from '@/types/collection';

function note(status: CollectionStatus, extra: Partial<CollectionNote> = {}): CollectionNote {
  return {
    id: 'cn-1',
    orgId: 'org-ja',
    number: 'CN-2026-0001',
    status,
    date: '2026-11-01',
    collectionAddress: 'Site A',
    driver: '',
    vehicle: '',
    remarks: '',
    customerName: 'ACME',
    machineId: 'mc-1',
    fleetNo: 'J101',
    serialNumber: 'SN1',
    machineDescription: 'Excavator',
    bookingRef: 'BK-1',
    hireAgreementNo: '',
    quotationNo: '',
    invoiceNo: '',
    site: '',
    missing: [],
    refNotes: [],
    signedStatus: 'Pending',
    rowVersion: 4,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...extra,
  } as unknown as CollectionNote;
}

function renderNote(n: CollectionNote) {
  notes = [n];
  return render(
    <MemoryRouter>
      <CollectionDetail noteId={n.id} />
    </MemoryRouter>,
  );
}

describe('CollectionDetail actions', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    notes = [];
    pickedUp.mockReset();
    cancel.mockReset();
    update.mockReset();
  });

  it('Draft and Scheduled notes can be picked up and cancelled', () => {
    for (const s of ['Draft', 'Scheduled'] as const) {
      const { unmount } = renderNote(note(s));
      expect(screen.getByRole('button', { name: /Mark Picked Up/ })).toBeTruthy();
      expect(screen.getByRole('button', { name: /Cancel collection/ })).toBeTruthy();
      unmount();
    }
  });

  it('Picked Up sends the row version to the picked-up action (not a gate receipt)', () => {
    renderNote(note('Scheduled'));
    fireEvent.click(screen.getByRole('button', { name: /Mark Picked Up/ }));
    expect(pickedUp.mock.calls[0][0]).toEqual({ id: 'cn-1', rowVersion: 4 });
    expect(screen.getByText(/Picked Up records the truck pickup only/)).toBeTruthy();
  });

  it('cancel needs a reason', () => {
    renderNote(note('Draft'));
    fireEvent.click(screen.getByRole('button', { name: /Cancel collection/ }));
    const confirm = screen.getByRole('button', { name: 'Confirm cancel' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Reason for cancelling'), { target: { value: 'Customer extended' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm cancel' }));
    expect(cancel.mock.calls[0][0]).toEqual({ id: 'cn-1', rowVersion: 4, reason: 'Customer extended' });
  });

  it('a Picked Up note cannot be picked up again but can be cancelled', () => {
    renderNote(note('Picked Up', { pickedUpAt: '2026-11-02T08:00:00.000Z' }));
    expect(screen.queryByRole('button', { name: /Mark Picked Up/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Cancel collection/ })).toBeTruthy();
    expect(screen.getByTestId('cn-status-badge').textContent).toBe('Picked Up');
  });

  it.each<CollectionStatus>(['Collected', 'Closed', 'Cancelled'])('%s is read-only', (s) => {
    renderNote(note(s));
    expect(screen.queryByRole('button', { name: /Mark Picked Up/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Cancel collection/ })).toBeNull();
    expect((screen.getByLabelText('Remarks') as HTMLTextAreaElement).disabled).toBe(true);
  });

  it('shows the collected time and a link to /gate for a collected note', () => {
    renderNote(note('Collected', { collectedAt: '2026-11-28T10:20:00.000Z' }));
    const row = screen.getByTestId('cn-collected-at-gate');
    expect(row.querySelector('a')?.getAttribute('href')).toBe('/gate');
  });

  it('Save sends only the changed fields with the row version', () => {
    renderNote(note('Draft'));
    fireEvent.change(screen.getByLabelText('Remarks'), { target: { value: 'updated' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(update.mock.calls[0][0]).toEqual({ id: 'cn-1', rowVersion: 4, patch: { remarks: 'updated' } });
  });
});

describe('CollectionDetail view page', () => {
  afterEach(() => cleanup());
  it('shows neither the machine QR nor the linked documents', () => {
    renderNote(note('Scheduled', { mqdId: 'm-1', tpsId: 't-1' } as Partial<CollectionNote>));
    expect(screen.queryByText('Machine QR')).toBeNull();
    expect(screen.queryByText('Linked documents')).toBeNull();
    expect(screen.queryByRole('link', { name: /Third-Party Services/ })).toBeNull();
    expect(document.querySelector('img[alt*="QR" i], canvas, svg[data-testid="qr"]')).toBeNull();
  });
  it('still prints the machine QR on the PDF', async () => {
    pdf.collectionNotePdf.mockResolvedValue(new Blob(['%PDF']));
    renderNote(note('Scheduled'));
    fireEvent.click(screen.getByRole('button', { name: /Download PDF/ }));
    await vi.waitFor(() => expect(pdf.collectionNotePdf).toHaveBeenCalledTimes(1));
    expect(pdf.collectionNotePdf.mock.calls[0][1]).toMatchObject({ id: 'mc-1', fleetNo: 'J101', serialNumber: 'SN1' });
    expect(pdf.collectionNotePdf.mock.calls[0][2]).toBe(company);
  });
});
