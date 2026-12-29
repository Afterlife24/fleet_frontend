// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('@/hooks/useApiResources', () => ({
  // A complete company profile: no warning in the dialog.
  useCompanyProfile: () => ({ data: { profileComplete: true, missingProfileFields: [] } }),
  useFleetMachines: () => ({
    isLoading: false,
    data: [
      { id: 'm1', assetNumber: 'A-1', fleetNo: 'XYZ-007', make: 'JLG', model: '600S', status: 'Available' },
      { id: 'm2', assetNumber: 'A-2', fleetNo: 'XYZ-008', make: 'JLG', model: '450AJ', status: 'Breakdown' },
    ],
  }),
}));
vi.mock('@/services/quotationInvoicing', () => ({ useInvoicesForQuotation: () => ({ data: [] }) }));

import type { CustomerRecord } from '@/types/customerani';
import { NewQuotationDialog } from '../CrmShared';

class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal('ResizeObserver', ResizeObserverStub);

const customers = [
  { id: 'c1', customerId: 'CUST-1', customerName: 'DEF Trading LLC', attn: 'Ms NOP', contactNumber: '+971 50 200 0002', email: 'a@def.test', status: 'Active' },
  { id: 'c2', customerId: 'CUST-2', customerName: 'Old Customer LLC', contactNumber: '+971 4 000 0000', status: 'Active' },
] as unknown as CustomerRecord[];
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;
const create = () => screen.getByRole('button', { name: /^Create quotation$/ }) as HTMLButtonElement;
const open = (onCreate = vi.fn().mockResolvedValue({ ok: true })) => {
  render(<NewQuotationDialog open customers={customers} salesperson="Admin" onClose={() => undefined} onCreate={onCreate} />);
  return onCreate;
};
function fillRest() {
  change('Expected Revenue (AED)', '2000');
  change('Fleet', 'm1');
  change('Start date', '2026-12-10');
  change('End date', '2027-03-09');
}
afterEach(cleanup);
describe('NewQuotationDialog', () => {
  it('has no opportunity field, uses the new labels and fills the POC details from the customer', () => {
    open();
    expect(screen.queryByText(/opportunity/i)).toBeNull();
    expect(screen.queryByText('CRM details')).toBeNull();
    expect(screen.getByRole('region', { name: 'POC details' })).toBeTruthy();
    expect(screen.getByLabelText('Quotation expiry date')).toBeTruthy();
    expect(screen.queryByText(/valid until/i)).toBeNull();
    change('Customer', 'c1');
    expect(value('POC contact name')).toBe('Ms NOP');
    expect(value('POC contact phone')).toBe('+971 50 200 0002');
    expect(value('POC email')).toBe('a@def.test');
    // Another customer replaces the POC details.
    change('Customer', 'c2');
    expect(value('POC contact name')).toBe('');
    expect(value('POC contact phone')).toBe('+971 4 000 0000');
    expect(value('POC email')).toBe('');
  });
  it('sends the POC details with the quotation, including ones the user changed', async () => {
    const onCreate = open();
    change('Customer', 'c1');
    change('POC contact name', 'Mr Site Engineer');
    fillRest();
    fireEvent.click(create());
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    const draft = onCreate.mock.calls[0][0];
    expect(draft).toMatchObject({ customerId: 'c1', amount: 2000, machineId: 'm1', hireStartDate: '2026-12-10', hireEndDate: '2027-03-09' });
    expect(draft.details).toMatchObject({ contactName: 'Mr Site Engineer', contactPhone: '+971 50 200 0002', email: 'a@def.test' });
    expect(draft).not.toHaveProperty('opportunity');
  });
  it('requires the POC contact name, phone and email', () => {
    const onCreate = open();
    change('Customer', 'c2'); // no contact person or email on this older customer
    fillRest();
    expect(screen.getByText('POC contact name is required')).toBeTruthy();
    expect(screen.getByText('POC email is required')).toBeTruthy();
    change('POC contact phone', '  ');
    fireEvent.click(create());
    expect(screen.getByText('POC contact phone is required')).toBeTruthy();
    expect(onCreate).not.toHaveBeenCalled();
    change('POC email', 'not-an-email');
    expect(screen.getByText('Enter a valid email')).toBeTruthy();
  });
  it('lists what is missing on Create and refuses an end date before the start date', () => {
    const onCreate = open();
    fireEvent.click(create());
    expect(screen.getByText('Customer is required')).toBeTruthy();
    expect(screen.getByText('Fleet is required')).toBeTruthy();
    expect(screen.getByText('Enter an amount above 0')).toBeTruthy();
    expect(screen.getByText('Start date and end date are required')).toBeTruthy();
    change('Customer', 'c1');
    fillRest();
    change('End date', '2026-12-01');
    expect(screen.getByRole('alert').textContent).toMatch(/on or after the start date/);
    fireEvent.click(create());
    expect(onCreate).not.toHaveBeenCalled();
  });
  it('does not offer a fleet that cannot be hired out', () => {
    open(vi.fn());
    const options = Array.from((screen.getByLabelText('Fleet') as HTMLSelectElement).options).map((o) => o.textContent);
    expect(options.some((t) => t?.includes('XYZ-007'))).toBe(true);
    expect(options.some((t) => t?.includes('XYZ-008'))).toBe(false);
  });
});
