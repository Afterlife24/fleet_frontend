// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { CollectionNote, MqdRecord } from '@/types/collection';
import { collectionMqdFor } from './collectionMqd';

const data = vi.hoisted(() => ({ notes: [] as unknown[], mqds: [] as unknown[] }));
vi.mock('@/components/common/ApiStatus', () => ({
  ApiSessionGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  ApiErrorNotice: () => null,
}));
vi.mock('@/hooks/api/useCollectionApi', () => ({
  useCollectionNotes: () => ({ data: data.notes, isLoading: false, isError: false, refetch: vi.fn() }),
  useMqdReports: () => ({ data: data.mqds }),
}));
vi.mock('@/features/collection/CollectionDetail', () => ({ CollectionDetail: () => <div data-testid="cn-detail" /> }));
vi.mock('@/features/collection/InitiateDialog', () => ({ InitiateDialog: () => null }));
import { CollectionNotePage } from './CollectionNotePage';

const note = (id: string, bookingId: string): CollectionNote => ({
  id, orgId: 'o', number: `CN-${id}`, status: 'Scheduled', date: '2026-12-20', bookingId, bookingRef: `BK-${id}`, invoiceNo: `QT-${id}`,
  remarks: '', collectionAddress: '', driver: '', vehicle: '', customerName: 'ABC', machineId: 'm', fleetNo: 'XYZ-1', serialNumber: 'S',
  missing: [], refNotes: [], createdAt: '', updatedAt: '',
} as unknown as CollectionNote);
const mqd = (id: string, bookingId: string, over: Partial<MqdRecord> = {}): MqdRecord => ({
  id, number: `HMQD-${id}`, bookingId, phase: 'HIRE', fields: { onHireSaved: 'true' }, completed: false, ...over,
} as unknown as MqdRecord);

function Where() {
  const loc = useLocation();
  return <div data-testid="where">{loc.pathname}{loc.search}</div>;
}
const renderPage = () => render(
  <MemoryRouter initialEntries={['/docs/collection-note']}>
    <Routes>
      <Route path="/docs/collection-note" element={<CollectionNotePage />} />
      <Route path="/mqd" element={<Where />} />
    </Routes>
  </MemoryRouter>,
);
const row = (text: string) => screen.getByText(text).closest('tr') as HTMLElement;

describe('Collection notes: MQD columns', () => {
  afterEach(cleanup);
  it('shows the On Hire MQD of each quotation with a link and its status', () => {
    data.notes = [note('1', 'b-1'), note('2', 'b-2'), note('3', 'b-3')];
    data.mqds = [
      mqd('A', 'b-1'),
      mqd('B', 'b-2', { completed: true }),
      mqd('C', 'b-3', { phase: 'COLLECTION' } as Partial<MqdRecord>), // a collection MQD is not the one shown
    ];
    renderPage();
    const headers = screen.getAllByRole('columnheader').map((c) => c.textContent?.trim());
    expect(headers).toEqual(expect.arrayContaining(['MQD', 'MQD status']));
    expect(within(row('QT-1')).getByRole('link', { name: 'Open MQD HMQD-A' }).getAttribute('href')).toBe('/mqd?id=A');
    expect(within(row('QT-1')).getByText('Incomplete')).toBeTruthy();
    expect(within(row('QT-1')).getByText('Off Hire photos and details to add')).toBeTruthy();
    expect(within(row('QT-2')).getByRole('link', { name: 'Open MQD HMQD-B' })).toBeTruthy();
    expect(within(row('QT-2')).getByText('Completed')).toBeTruthy();
    expect(within(row('QT-3')).getByText('No MQD yet')).toBeTruthy();
  });
  it('the MQD link opens that MQD on the MQD screen, not the collection note', () => {
    data.notes = [note('1', 'b-1')];
    data.mqds = [mqd('A', 'b-1')];
    renderPage();
    fireEvent.click(screen.getByRole('link', { name: 'Open MQD HMQD-A' }));
    expect(screen.getByTestId('where').textContent).toBe('/mqd?id=A');
  });
});

describe('collectionMqdFor', () => {
  it('reports what is left on an incomplete MQD', () => {
    expect(collectionMqdFor({ bookingId: 'b' }, [mqd('A', 'b', { fields: {} })])).toMatchObject({ status: 'Incomplete', detail: 'On Hire not saved yet' });
    expect(collectionMqdFor({ bookingId: 'b' }, [mqd('A', 'b')])).toMatchObject({ status: 'Incomplete', detail: 'Off Hire photos and details to add' });
    expect(collectionMqdFor({ bookingId: 'b' }, [mqd('A', 'b', { completed: true })])).toMatchObject({ status: 'Completed', completed: true });
    expect(collectionMqdFor({ bookingId: 'x' }, [mqd('A', 'b')])).toBeNull();
  });
});
