import type { UserRole } from '@/store/authStore';

// Demo logins created on the server by `npm run db:seed:demo` (development-fixture auth only).
// The emails come from DEMO_USERS in server/scripts/seedDemoLib.ts.
export const DEMO_COMPANY_NAME = 'XYZ Rentals LLC';
export const DEMO_LOGIN_PASSWORD = 'Xyz@12345';

export interface DemoLogin {
  email: string;
  name: string;
  role: UserRole;
  avatarColor: string;
}

// One login for checking: the owner (Managing Director) sees every app the company has active.
// The other seeded users (DEF ... HIJ, same password) still exist on the server for role testing.
export const demoLogins: DemoLogin[] = [
  { email: 'abc@xyzrentals.test', name: 'ABC', role: 'Managing Director', avatarColor: '#0ea5e9' },
];
