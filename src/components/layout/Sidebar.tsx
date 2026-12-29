import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { navGroups, getFilteredNavGroups } from '@/app/navigation';
import { useUIStore } from '@/store/uiStore';
import { useAuthStore } from '@/store/authStore';
import { useOrgStore } from '@/store/orgStore';
import { useCanManageTeam } from '@/app/useCanManageTeam';
import { ChevronDown, ChevronLeft } from 'lucide-react';

const FOLDED_KEY = 'axleops.sidebar.folded';
/** Sections the user folded, remembered on this device. */
function readFolded(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(FOLDED_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}
import { useNotifications } from '@/hooks/useQueries';
import { BrandLogo } from '@/components/common/BrandLogo';

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const collapsed = useUIStore((s) => s.sidebarCollapsed);
  const toggle = useUIStore((s) => s.toggleSidebar);
  const hasPageAccess = useAuthStore((s) => s.hasPageAccess);
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  const orgLabel = user?.orgName ?? 'Johnson Arabia';
  const getActiveApps = useOrgStore((s) => s.getActiveApps);
  const roleCanAccessApp = useOrgStore((s) => s.roleCanAccessApp);
  useOrgStore((s) => s.installedApps); // re-render when apps change
  useOrgStore((s) => s.roleApps);      // re-render when role access changes
  const activeAppIds = new Set(user ? getActiveApps(user.orgId) : []);
  // Owner / MD / Executive are admins: they see every app + workspace items.
  const isAdmin = !!user && (user.isOwner || user.role === 'Managing Director' || user.role === 'Executive Manager');
  // Departments and Members: admins and users with users.manage (the 'team' plugin).
  const teamManager = useCanManageTeam();
  // An app shows if the company activated it AND the user's role may access it.
  const isAppActive = (appId: string) =>
    activeAppIds.has(appId) &&
    (!user || roleCanAccessApp(user.orgId, user.role, appId, user.isOwner));
  const { data: notifs } = useNotifications();
  const unread = notifs?.filter((n) => !n.read).length ?? 0;

  // Filter navigation by activated apps + role→app access + admin
  const filteredGroups = getFilteredNavGroups(isAppActive, isAdmin, teamManager);
  const [folded, setFolded] = useState<Set<string>>(readFolded);
  const toggleFold = (label: string) => {
    setFolded((cur) => {
      const next = new Set(cur);
      if (next.has(label)) next.delete(label); else next.add(label);
      try { localStorage.setItem(FOLDED_KEY, JSON.stringify([...next])); } catch { /* private mode: not remembered */ }
      return next;
    });
  };
  const isActivePath = (path: string) => (path === '/' ? location.pathname === '/' : location.pathname.startsWith(path));

  return (
    <aside
      className={cn(
        'relative z-30 flex h-screen shrink-0 flex-col border-r border-border bg-card transition-[width] duration-300',
        collapsed ? 'w-[72px]' : 'w-64'
      )}
    >
      {/* Logo — AxleOps brand with the current company as subtitle */}
      <div className={cn('flex h-16 shrink-0 items-center border-b border-border px-4', collapsed && 'justify-center px-0')}>
        <BrandLogo size="sm" showText={!collapsed} subtitle={orgLabel} />
      </div>

      {/* Nav */}
      <nav aria-label="Main" className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4">
        {filteredGroups.map((group) => {
          // The section with the open page is never folded away.
          const open = collapsed || !folded.has(group.label) || group.items.some((i) => isActivePath(i.path));
          const isHome = group.label === 'Home';
          return (
          <div key={group.label} className={cn('mb-3 last:mb-0', isHome && 'mb-4')} data-testid={`nav-group-${group.label}`}>
            {!collapsed && !isHome && (
              <button
                type="button" onClick={() => toggleFold(group.label)} title={group.hint}
                aria-expanded={open}
                className="group/h flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left transition-colors hover:bg-muted/60"
              >
                {group.step ? (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">
                    {group.step}
                  </span>
                ) : (
                  <span aria-hidden className="h-5 w-5 shrink-0" />
                )}
                <span className="flex-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground group-hover/h:text-foreground">
                  {group.label}
                </span>
                <ChevronDown className={cn('h-3.5 w-3.5 text-muted-foreground/60 transition-transform', !open && '-rotate-90')} />
              </button>
            )}
            {collapsed && !isHome && (
              group.step ? (
                <div className="mx-auto mb-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary/10 text-[9px] font-bold text-primary" title={`${group.step}. ${group.label}`}>
                  {group.step}
                </div>
              ) : (
                <div aria-hidden className="mx-auto mb-2 h-px w-6 bg-border" />
              )
            )}
            {open && (
            <div className={cn('space-y-0.5', !collapsed && group.step && 'ml-[21px] border-l border-border pl-2')}>
              {group.items.map((item) => {
                const isActive =
                  item.path === '/'
                    ? location.pathname === '/'
                    : location.pathname.startsWith(item.path);
                const showBadge = item.label === 'Notifications' && unread > 0;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={onNavigate}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      'group relative flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
                      collapsed && 'justify-center px-0',
                      isActive
                        ? 'bg-primary/10 text-primary'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {isActive && (
                      <span className="absolute -left-3 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-primary" />
                    )}
                    <item.icon className={cn('h-[18px] w-[18px] shrink-0 transition-colors', isActive ? 'text-primary' : 'text-muted-foreground/80 group-hover:text-foreground')} />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                    {showBadge && (
                      <span
                        className={cn(
                          'ml-auto flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-semibold text-white',
                          collapsed && 'absolute -right-0 -top-0'
                        )}
                      >
                        {unread}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
            )}
          </div>
          );
        })}
      </nav>

      {/* Collapse toggle */}
      <button
        onClick={toggle}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        className={cn(
          'flex h-12 shrink-0 items-center gap-2 border-t border-border px-5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
          collapsed && 'justify-center px-0'
        )}
      >
        <ChevronLeft className={cn('h-4 w-4 transition-transform', collapsed && 'rotate-180')} />
        {!collapsed && <span>Collapse</span>}
      </button>
    </aside>
  );
}
