import { LayoutGrid, Users, Settings, Network } from 'lucide-react';
import { APPS, type AppDef } from '@/constants/apps';

export interface NavItem {
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  /** The sidebar section: a step of the rental flow, or Fleet, Insights, Setup. */
  group: string;
  appId: string;
}

// Build the flat list of nav items from the app registry. Each app contributes
// one nav item per page it owns (paths/labels), tagged with its app id so the
// sidebar can show it only when the company has activated that app.
function itemsFromApps(): NavItem[] {
  const items: NavItem[] = [];
  for (const app of APPS) {
    app.paths.forEach((path, i) => {
      items.push({
        label: app.labels[i] ?? app.name,
        path,
        icon: app.icon,
        group: app.category,
        appId: app.id,
      });
    });
  }
  return items;
}

export const navItems: NavItem[] = itemsFromApps();

/** appId of the Departments and Members items: shown to admins and to users who may manage the team. */
export const TEAM_ITEM = '__team__';

// Fixed workspace items — always in the sidebar, never activatable.
// Apps (manage modules), Team (members), Roles & Users, Settings.
export const WORKSPACE_ITEMS: NavItem[] = [
  { label: 'Apps', path: '/apps', icon: LayoutGrid, group: 'Workspace', appId: '__workspace__' },
  // Team management: the owner and members with users.manage (the 'team' department capability).
  { label: 'Departments', path: '/team/departments', icon: Network, group: 'Workspace', appId: TEAM_ITEM },
  { label: 'Members', path: '/team/members', icon: Users, group: 'Workspace', appId: TEAM_ITEM },
  { label: 'Settings', path: '/settings', icon: Settings, group: 'Workspace', appId: '__workspace__' },
];

export interface NavGroup {
  label: string;
  /** Step number in the rental flow (1 Sell … 5 Bill); none for Home, Fleet, Insights and Setup. */
  step?: number;
  /** What happens in this step, shown as the heading's tooltip. */
  hint: string;
  items: NavItem[];
}

/**
 * The sidebar follows the rental flow, in the order the work happens:
 *   Home → 1 Sell → 2 Deliver → 3 On hire → 4 Return → 5 Bill, then Fleet, Insights and Setup.
 * Within a step the pages are in flow order (e.g. Customer → CRM → Quotation → LPO), not alphabetical.
 * Paths of an app not listed here fall into Insights, so a new app is never lost from the sidebar.
 */
const flowSections: { label: string; step?: number; hint: string; paths: string[] }[] = [
  { label: 'Home', hint: 'Overview', paths: ['/'] },
  { label: 'Sell', step: 1, hint: 'Customer, pipeline, quotation and the customer LPO', paths: ['/customer-ani', '/crm', '/crm/won', '/docs/quotation', '/docs/lpo'] },
  { label: 'Deliver', step: 2, hint: 'Plan the booking, check the machine, transport it out and deliver', paths: ['/planner', '/transport', '/gate', '/docs/delivery-note'] },
  { label: 'On hire', step: 3, hint: 'Machine at the customer site: condition record, checks and breakdowns', paths: ['/mqd', '/mandatory-checks', '/breakdowns', '/cross-hire', '/tracking', '/trucks', '/board', '/map'] },
  { label: 'Return', step: 4, hint: 'Collect the machine and inspect it back in the yard', paths: ['/docs/collection-note', '/inspections'] },
  { label: 'Bill', step: 5, hint: 'Invoice, statement of account and payments', paths: ['/docs/invoice', '/docs/soa', '/docs/payment-receipt'] },
  { label: 'Fleet', hint: 'Machines, models and the workshop', paths: ['/fleet', '/models', '/workshop', '/job-cards'] },
  { label: 'Insights', hint: 'Reports and performance', paths: ['/overview', '/reports', '/reports/tripbase', '/sales-portal', '/statistics', '/six-sigma'] },
  { label: 'Setup', hint: 'Company setup', paths: ['/branches'] },
];

function buildGroups(): NavGroup[] {
  const placed = new Set<string>();
  const groups: NavGroup[] = flowSections.map((g) => {
    const items = g.paths
      .map((p) => navItems.find((i) => i.path === p))
      .filter((i): i is NavItem => !!i)
      .map((i) => ({ ...i, group: g.label }));
    items.forEach((i) => placed.add(i.path));
    return { label: g.label, step: g.step, hint: g.hint, items };
  });
  const rest = navItems.filter((i) => !placed.has(i.path)).map((i) => ({ ...i, group: 'Insights' }));
  groups.find((g) => g.label === 'Insights')!.items.push(...rest);
  const setup = groups.find((g) => g.label === 'Setup')!;
  setup.items.push(...WORKSPACE_ITEMS.map((i) => ({ ...i, group: 'Setup' })));
  return groups;
}

export const navGroups: NavGroup[] = buildGroups();

/**
 * Filter the sidebar:
 *  - App items show only when the company has ACTIVATED that app AND the user's
 *    role can access the page.
 *  - Workspace items (Apps, Team, Roles & Users, Settings) are always shown,
 *    subject only to role access (Apps is available to everyone).
 */
export function getFilteredNavGroups(
  isAppActive: (appId: string) => boolean,
  isAdmin: boolean,
  /** Owner or users.manage: Departments and Members. Defaults to isAdmin. */
  canManageTeam: boolean = isAdmin,
): NavGroup[] {
  return navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        // Workspace items (Apps, Team, Settings) are ADMIN-ONLY. Regular
        // employees never see them — they only get the apps assigned to them.
        if (item.appId === '__workspace__') return isAdmin;
        if (item.appId === TEAM_ITEM) return canManageTeam;
        // App visibility is driven solely by: company activated it AND the
        // user's role is allowed it (both folded into isAppActive).
        return isAppActive(item.appId);
      }),
    }))
    .filter((group) => group.items.length > 0);
}

export function findNavItem(path: string): NavItem | undefined {
  return [...navItems, ...WORKSPACE_ITEMS].find((n) => n.path === path) ||
    navItems.find((n) => path.startsWith(n.path) && n.path !== '/');
}

export function appOf(path: string): AppDef | undefined {
  const item = navItems.find((n) => n.path === path);
  return item ? APPS.find((a) => a.id === item.appId) : undefined;
}
