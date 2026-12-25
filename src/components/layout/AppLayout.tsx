import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { findNavItem } from '@/app/navigation';
import { BRAND } from '@/constants/brand';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { NotificationDrawer } from './NotificationDrawer';
import { CommandPalette } from './CommandPalette';
import { Breadcrumbs } from './Breadcrumbs';
import { MobileTabBar } from './MobileTabBar';
import { useUIStore } from '@/store/uiStore';
import { DevFixtureBadge } from '@/components/common/ApiStatus';
import { useApiSession } from '@/services/api/session';
import { useRetainedMirrorSync } from '@/hooks/useApiResources';
import { useInvoiceMirrorSync } from '@/hooks/api/useInvoicesApi';
import { Sheet, SheetContent } from '@/components/ui/sheet';

export function AppLayout() {
  // Starts the API session (development fixture identity in dev builds) and keeps the retained screens' read copies fresh.
  useApiSession();
  useRetainedMirrorSync();
  useInvoiceMirrorSync();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  // The browser tab names the screen, and a new screen starts at the top.
  useEffect(() => {
    const label = findNavItem(pathname)?.label;
    document.title = label ? `${label} · ${BRAND.name}` : BRAND.name;
    mainRef.current?.scrollTo({ top: 0 });
  }, [pathname]);
  // Dark or light screens, as chosen in the account menu.
  const theme = useUIStore((st) => st.theme);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
    // Sign-in and sign-up pages stay light.
    return () => { document.documentElement.classList.remove('dark'); document.documentElement.style.colorScheme = ''; };
  }, [theme]);
  const closeMobileSidebar = () => setMobileSidebarOpen(false);
  const openMobileSidebar = () => setMobileSidebarOpen(true);

  return (
    <div className="flex h-screen overflow-hidden bg-background text-foreground">
      {/* Desktop Sidebar */}
      <div className="hidden lg:block">
        <Sidebar />
      </div>

      {/* Mobile Sidebar Drawer */}
      <Sheet open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
        <SheetContent side="left" className="w-64 p-0">
          <Sidebar onNavigate={closeMobileSidebar} />
        </SheetContent>
      </Sheet>

      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar onMenuClick={openMobileSidebar} />
        <main ref={mainRef} className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[1600px] px-4 pb-24 pt-5 sm:px-6 lg:px-8 lg:pb-10">
            <div className="mb-5 flex items-center justify-between gap-3">
              <Breadcrumbs />
              <DevFixtureBadge />
            </div>
            <Outlet />
          </div>
        </main>
      </div>
      <MobileTabBar onMenu={openMobileSidebar} />
      <NotificationDrawer />
      <CommandPalette />
    </div>
  );
}
