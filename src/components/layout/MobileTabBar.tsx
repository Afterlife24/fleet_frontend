import { NavLink } from 'react-router-dom';
import { Home, Menu, Plus, Search } from 'lucide-react';
import { useUIStore } from '@/store/uiStore';
import { cn } from '@/lib/utils';

/**
 * Phone only: the four things people reach for on site, always under the thumb.
 * Home, search, a create button and the full menu (the sidebar as a drawer).
 */
export function MobileTabBar({ onMenu }: { onMenu: () => void }) {
  const openPalette = useUIStore((s) => s.setCommandPaletteOpen);
  const item = 'flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium';
  return (
    <nav aria-label="Quick navigation" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <NavLink to="/" end className={({ isActive }) => cn(item, isActive ? 'text-primary' : 'text-muted-foreground')}>
        <Home className="h-5 w-5" /> Home
      </NavLink>
      <button type="button" onClick={() => openPalette(true)} className={cn(item, 'text-muted-foreground')}>
        <Search className="h-5 w-5" /> Search
      </button>
      <button type="button" onClick={() => openPalette(true)} aria-label="Create" className={cn(item, 'text-muted-foreground')}>
        <span className="-mt-5 flex h-11 w-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-pop"><Plus className="h-5 w-5" /></span>
        New
      </button>
      <button type="button" onClick={onMenu} className={cn(item, 'text-muted-foreground')}>
        <Menu className="h-5 w-5" /> Menu
      </button>
    </nav>
  );
}
