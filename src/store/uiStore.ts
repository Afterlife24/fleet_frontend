import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'light' | 'dark';
export type Density = 'comfortable' | 'compact';
interface UIState {
  sidebarCollapsed: boolean;
  /** Light or dark screens; saved per browser. */
  theme: Theme;
  /** Row height of tables: compact shows more rows, comfortable is easier on a tablet. */
  density: Density;
  setTheme: (t: Theme) => void;
  setDensity: (d: Density) => void;
  notificationDrawerOpen: boolean;
  commandPaletteOpen: boolean;
  toggleSidebar: () => void;
  setSidebarCollapsed: (v: boolean) => void;
  openNotificationDrawer: () => void;
  closeNotificationDrawer: () => void;
  setCommandPaletteOpen: (v: boolean) => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      theme: 'light',
      density: 'comfortable',
      setTheme: (theme) => set({ theme }),
      setDensity: (density) => set({ density }),
      notificationDrawerOpen: false,
      commandPaletteOpen: false,
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),
      openNotificationDrawer: () => set({ notificationDrawerOpen: true }),
      closeNotificationDrawer: () => set({ notificationDrawerOpen: false }),
      setCommandPaletteOpen: (v) => set({ commandPaletteOpen: v }),
    }),
    {
      name: 'fleet-ui',
      // Only preferences survive a reload; drawers and the palette always start closed.
      partialize: (s) => ({ sidebarCollapsed: s.sidebarCollapsed, theme: s.theme, density: s.density }),
    }
  )
);
