import { useAuthStore, type AuthUser } from '@/store/authStore';
import { useSessionStore } from '@/services/api/session';

/** Owner, Managing Director or Executive Manager: Apps, Settings and everything else of the workspace. */
export function isWorkspaceAdmin(user: AuthUser | null | undefined): boolean {
  return !!user && (user.isOwner || user.role === 'Managing Director' || user.role === 'Executive Manager');
}

/**
 * May open Departments and Members: a workspace admin, or a user whose departments give users.manage
 * (the 'team' plugin). Same rule as the server (users.manage on /departments and /users).
 */
export function canManageTeam(user: AuthUser | null | undefined, sessionPermissions: readonly string[] = []): boolean {
  if (!user) return false;
  if (isWorkspaceAdmin(user)) return true;
  return (user.permissions ?? []).includes('users.manage') || sessionPermissions.includes('users.manage');
}

export function useCanManageTeam(): boolean {
  const user = useAuthStore((s) => s.user);
  const permissions = useSessionStore((s) => s.session?.permissions);
  return canManageTeam(user, permissions ?? []);
}
