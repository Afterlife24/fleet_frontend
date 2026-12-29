// @vitest-environment jsdom
// Ctrl/⌘+K search: real records of the company, create actions of the apps the user may use, keyboard navigation.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const allowed = vi.hoisted(() => ({ apps: new Set<string>(['fleet', 'crm', 'customer_ani', 'invoice']) }));
vi.mock('@/app/useCanUseApp', () => ({ useCanUseApp: () => (id: string) => allowed.apps.has(id) }));
vi.mock('@/app/useCanManageTeam', () => ({ useCanManageTeam: () => false }));
vi.mock('@/hooks/useApiResources', () => ({
  useFleetMachines: () => ({ data: [{ id: 'm1', fleetNo: 'FL-1024', assetNumber: 'A-1', make: 'JLG', model: '660SJ', status: 'Available', location: 'Yard' }] }),
  useCustomerRecords: () => ({ data: [{ id: 'c1', customerName: 'ABC Company LLC', attn: 'Ms NOP', companyEmail: 'info@abc.test' }] }),
  useCrmData: () => ({ data: { quotations: [{ id: 'q1', number: 'QT-20260016', customerName: 'ABC Company LLC', phase: 'Won', hireAgreementNo: 'HA-1' }], agreements: [] } }),
}));
vi.mock('@/hooks/api/useInvoicesApi', () => ({ useInvoices: () => ({ data: [] }) }));

import { CommandPalette } from './CommandPalette';
import { useUIStore } from '@/store/uiStore';
import { useAuthStore } from '@/store/authStore';

function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}{l.search}</p>; }
const renderPalette = () => render(
  <MemoryRouter><Routes><Route path="*" element={<><CommandPalette /><Where /></>} /></Routes></MemoryRouter>,
);
const box = () => screen.getByRole('combobox', { name: 'Search and commands' });

beforeEach(() => {
  // jsdom has no scrolling; the palette scrolls the selected row into view.
  Element.prototype.scrollIntoView = vi.fn();
  allowed.apps = new Set(['fleet', 'crm', 'customer_ani', 'invoice']);
  useUIStore.setState({ commandPaletteOpen: false });
  useAuthStore.setState({ user: { name: 'ABC', role: 'Managing Director', isOwner: true, orgId: 'o1' } as never });
});
afterEach(cleanup);

describe('CommandPalette', () => {
  it('opens with Ctrl+K (and ⌘+K) from anywhere and closes again', () => {
    renderPalette();
    expect(screen.queryByRole('combobox')).toBeNull();
    act(() => { fireEvent.keyDown(window, { key: 'k', ctrlKey: true }); });
    expect(box()).toBeTruthy();
    act(() => { fireEvent.keyDown(window, { key: 'k', metaKey: true }); });
    expect(useUIStore.getState().commandPaletteOpen).toBe(false);
  });

  it('lists the create actions of the apps the user may use, and none of the others', () => {
    renderPalette();
    act(() => { useUIStore.setState({ commandPaletteOpen: true }); });
    expect(screen.getByText('New quotation')).toBeTruthy();
    expect(screen.getByText('Add machine')).toBeTruthy();
    expect(screen.queryByText('New delivery note')).toBeNull(); // delivery_note not allowed
  });

  it('finds real records by fleet number, customer and quotation number', () => {
    renderPalette();
    act(() => { useUIStore.setState({ commandPaletteOpen: true }); });
    fireEvent.change(box(), { target: { value: 'fl-1024' } });
    expect(screen.getByText('FL-1024')).toBeTruthy();
    fireEvent.change(box(), { target: { value: 'QT-20260016' } });
    expect(screen.getByText('QT-20260016')).toBeTruthy();
    fireEvent.change(box(), { target: { value: 'ABC Company' } });
    expect(screen.getAllByText('ABC Company LLC').length).toBeGreaterThan(0);
    fireEvent.change(box(), { target: { value: 'zzz-nothing' } });
    expect(screen.getByText(/No results for/)).toBeTruthy();
  });

  it('opens the record with Enter and closes the palette', () => {
    renderPalette();
    act(() => { useUIStore.setState({ commandPaletteOpen: true }); });
    fireEvent.change(box(), { target: { value: 'FL-1024' } });
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(screen.getByTestId('where').textContent).toBe('/fleet?id=m1');
    expect(useUIStore.getState().commandPaletteOpen).toBe(false);
  });

  it('moves with the arrow keys', () => {
    renderPalette();
    act(() => { useUIStore.setState({ commandPaletteOpen: true }); });
    const first = screen.getAllByRole('option')[0];
    expect(first.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(box(), { key: 'ArrowDown' });
    expect(screen.getAllByRole('option')[1].getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(box(), { key: 'ArrowUp' });
    expect(screen.getAllByRole('option')[0].getAttribute('aria-selected')).toBe('true');
  });

  it("hides another app's records when the app is not allowed", () => {
    allowed.apps = new Set(['crm']);
    renderPalette();
    act(() => { useUIStore.setState({ commandPaletteOpen: true }); });
    fireEvent.change(box(), { target: { value: 'FL-1024' } });
    expect(screen.queryByText('FL-1024')).toBeNull();
  });
});
