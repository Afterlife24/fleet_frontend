import { useAuthStore } from '@/store/authStore';
import { useOrgStore } from '@/store/orgStore';

/** (appId) => true when the company switched the app on and the user's role may open it. Same rule as the sidebar. */
export function useCanUseApp(): (appId: string) => boolean {
  const user = useAuthStore((s) => s.user);
  const isAppActive = useOrgStore((s) => s.isAppActive);
  const roleCanAccessApp = useOrgStore((s) => s.roleCanAccessApp);
  useOrgStore((s) => s.installedApps);
  useOrgStore((s) => s.roleApps);
  return (appId: string) =>
    !!user && isAppActive(user.orgId, appId) && roleCanAccessApp(user.orgId, user.role, appId, user.isOwner);
}
