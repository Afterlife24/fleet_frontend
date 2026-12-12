// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('@/hooks/useApiResources', () => ({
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

const customers = [{ id: 'c1', customerId: 'CUST-1', customerName: 'DEF Trading LLC', email: 'a@def.test', status: 'Active' }] as unknown as CustomerRecord[];
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const create = () => screen.getByRole('button', { name: /^Create$/ }) as HTMLButtonElement;

function fillBase() {
  change('Customer', 'c1');
  fireEvent.change(screen.getByPlaceholderText('e.g. ABC Company - Boom Lift Hire'), { target: { value: 'Boom lift' } });
  fireEvent.change(screen.getAllByRole('spinbutton')[0], { target: { value: '2000' } });
}

afterEach(cleanup);

describe('NewQuotationDialog fleet and hire dates', () => {
  it('keeps Create disabled until a fleet and a valid date range are chosen, then sends them', async () => {
    const onCreate = vi.fn().mockResolvedValue({ ok: true });
    render(<NewQuotationDialog open customers={customers} salesperson="Admin" onClose={() => undefined} onCreate={onCreate} />);
    fillBase();
    expect(create().disabled).toBe(true);
    change('Fleet', 'm1');
    change('Start date', '2026-12-10');
    expect(create().disabled).toBe(true);
    change('End date', '2026-12-01');
    expect(create().disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toMatch(/on or after the start date/);
    change('End date', '2027-03-09');
    expect(create().disabled).toBe(false);
    fireEvent.click(create());
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    expect(onCreate.mock.calls[0][0]).toMatchObject({
      customerId: 'c1', machineId: 'm1', hireStartDate: '2026-12-10', hireEndDate: '2027-03-09',
    });
  });

  it('does not offer a fleet that cannot be hired out', () => {
    render(<NewQuotationDialog open customers={customers} salesperson="Admin" onClose={() => undefined} onCreate={vi.fn()} />);
    const options = Array.from((screen.getByLabelText('Fleet') as HTMLSelectElement).options).map((o) => o.textContent);
    expect(options.some((t) => t?.includes('XYZ-007'))).toBe(true);
    expect(options.some((t) => t?.includes('XYZ-008'))).toBe(false);
  });
});
