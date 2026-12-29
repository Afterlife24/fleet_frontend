import { describe, expect, it } from 'vitest';
import { getFilteredNavGroups, navGroups, navItems } from './navigation';
import { canManageTeam } from './useCanManageTeam';
import type { AuthUser } from '@/store/authStore';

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

describe('Setup: Departments and Members', () => {
  const setupLabels = (isAdmin: boolean, team?: boolean) =>
    (getFilteredNavGroups(() => false, isAdmin, team).find((g) => g.label === 'Setup')?.items ?? []).map((i) => `${i.label} ${i.path}`);

  it('replaces the single Team item with Departments and Members', () => {
    const setup = navGroups.find((g) => g.label === 'Setup')!.items.map((i) => i.label);
    expect(setup).toEqual(['Branches', 'Apps', 'Departments', 'Members', 'Settings']);
    expect(setup).not.toContain('Team');
  });

  it('shows them to admins, and to members with users.manage without Apps or Settings', () => {
    expect(setupLabels(true)).toEqual(['Apps /apps', 'Departments /team/departments', 'Members /team/members', 'Settings /settings']);
    expect(setupLabels(false, true)).toEqual(['Departments /team/departments', 'Members /team/members']);
    expect(setupLabels(false, false)).toEqual([]);
  });

  it('may manage the team: owner and admins, or users.manage from the session or sign-in', () => {
    const base: AuthUser = {
      name: 'M', email: 'm@x.test', role: 'Member', branchName: '', avatarColor: '', orgId: 'o', orgName: 'O', isOwner: false,
    };
    expect(canManageTeam(null)).toBe(false);
    expect(canManageTeam(base)).toBe(false);
    expect(canManageTeam({ ...base, isOwner: true })).toBe(true);
    expect(canManageTeam({ ...base, permissions: ['users.manage'] })).toBe(true);
    expect(canManageTeam(base, ['users.manage'])).toBe(true);
  });
});
