import { describe, expect, it } from 'vitest';
import { getFilteredNavGroups, navGroups, navItems } from './navigation';

describe('sidebar follows the rental flow', () => {
  it('orders the sections Home, 1 Sell, 2 Deliver, 3 On hire, 4 Return, 5 Bill, then Fleet, Insights, Setup', () => {
    expect(navGroups.map((g) => (g.step ? `${g.step} ${g.label}` : g.label))).toEqual([
      'Home', '1 Sell', '2 Deliver', '3 On hire', '4 Return', '5 Bill', 'Fleet', 'Insights', 'Setup',
    ]);
  });
  it('lists the pages of a step in the order the work happens', () => {
    const labels = (name: string) => navGroups.find((g) => g.label === name)!.items.map((i) => i.label);
    expect(labels('Sell')).toEqual(['Customer', 'CRM Pipeline', 'Won Quotations', 'Quotation / Hire Agreement', 'LPO']);
    expect(labels('Deliver').slice(0, 4)).toEqual(['Planner', 'Transport', 'Gate Operations', 'Delivery Notes']);
    expect(labels('Return')).toEqual(['Collection Notes', 'Inspection']);
    expect(navGroups.find((g) => g.label === 'Return')!.items.map((i) => i.path)).toContain('/inspections');
    expect(labels('Bill')).toEqual(['Invoices', 'Statement of Account', 'Payment Receipts']);
  });
  it('has no PDI page and no old inspection paths', () => {
    expect(navItems.some((i) => /PDI|PHI/.test(i.label))).toBe(false);
    expect(navItems.map((i) => i.path)).not.toContain('/inspections/phi');
    expect(navItems.map((i) => i.path)).not.toContain('/inspections/pdi');
  });
  it('places every page exactly once', () => {
    const placed = navGroups.flatMap((g) => g.items.map((i) => i.path));
    expect(new Set(placed).size).toBe(placed.length);
    for (const i of navItems) expect(placed).toContain(i.path);
  });
  it('hides apps the company has not activated, and empty sections', () => {
    const groups = getFilteredNavGroups((id) => ['customer_ani', 'crm', 'invoice'].includes(id), false);
    expect(groups.map((g) => g.label)).toEqual(['Sell', 'Bill']);
    expect(groups[0].items.map((i) => i.label)).toEqual(['Customer', 'CRM Pipeline', 'Won Quotations']);
  });
});
