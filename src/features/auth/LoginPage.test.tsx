// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';

const api = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  checkCompanyCode: vi.fn(),
  apiRequest: vi.fn(),
}));
vi.mock('@/services/api/session', async (orig) => ({
  ...(await orig<typeof import('@/services/api/session')>()),
  configuredAuthMode: () => 'development-fixture',
  signInWithPassword: api.signInWithPassword,
  signOut: api.signOut,
}));
vi.mock('@/services/api/account', () => ({ checkCompanyCode: api.checkCompanyCode }));
vi.mock('@/services/api/http', async (orig) => ({
  ...(await orig<typeof import('@/services/api/http')>()),
  apiRequest: api.apiRequest,
}));

import type { ApiSession } from '@/services/api/session';
import { useAuthStore } from '@/store/authStore';
import { renderScreen } from '@/test-support/apiScreens';
import { LoginPage } from './LoginPage';

const session = (over: Partial<ApiSession> = {}): ApiSession => ({
  user: { id: 'u-1', displayName: 'Mia Member', email: 'mia@xyz.test', isOwner: false },
  role: { code: 'dept-abc123' },
  permissions: ['company.read', 'machines.read'],
  apps: ['fleet'],
  departmentIds: ['d-1'],
  organization: { id: 'org-1', name: 'XYZ Rentals LLC', code: 'XYZ-0002' },
  branchScope: { allBranches: true, branchId: null },
  mustChangePassword: false,
  authMode: 'development-fixture',
  ...over,
});

const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

function renderLogin() {
  return renderScreen(
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/set-password" element={<p>SET PASSWORD SCREEN</p>} />
      <Route path="/" element={<p>HOME SCREEN</p>} />
    </Routes>,
    { route: '/login' },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  useAuthStore.setState({ user: null, isAuthenticated: false });
  api.signInWithPassword.mockResolvedValue(session());
  api.checkCompanyCode.mockResolvedValue({ ok: true, orgCode: 'XYZ-0002', orgName: 'XYZ Rentals LLC' });
  api.apiRequest.mockResolvedValue({ items: [{ appCode: 'fleet', active: true }] });
});
afterEach(cleanup);

describe('LoginPage', () => {
  it('signs in with email and password only: there is no company code field and no company check', async () => {
    renderLogin();
    expect(screen.queryByLabelText(/Company code/)).toBeNull();
    expect(screen.queryByText(/Company code/)).toBeNull();
    type(/^Email/, 'mia@xyz.test');
    type(/^Password/, 'Secret12345');
    fireEvent.click(screen.getByRole('button', { name: /Sign In/ }));
    expect(await screen.findByText('HOME SCREEN')).toBeTruthy();
    expect(api.signInWithPassword).toHaveBeenCalledWith('mia@xyz.test', 'Secret12345');
    expect(api.checkCompanyCode).not.toHaveBeenCalled();
    // The company comes from the account; it is remembered only to prefill Forgot password.
    expect(useAuthStore.getState().user).toMatchObject({ role: 'Member', appCodes: ['fleet'], orgCode: 'XYZ-0002', isOwner: false });
    expect(localStorage.getItem('axleops.companyCode')).toBe('XYZ-0002');
  });
  it('sends a user with a temporary password to /set-password without loading the apps', async () => {
    api.signInWithPassword.mockResolvedValue(session({ mustChangePassword: true }));
    renderLogin();
    type(/^Email/, 'mia@xyz.test');
    type(/^Password/, 'Temp-12345');
    fireEvent.click(screen.getByRole('button', { name: /Sign In/ }));
    expect(await screen.findByText('SET PASSWORD SCREEN')).toBeTruthy();
    expect(useAuthStore.getState().user?.mustChangePassword).toBe(true);
    expect(api.apiRequest).not.toHaveBeenCalled();
  });

  it('signs the owner in as owner (role code "owner")', async () => {
    api.signInWithPassword.mockResolvedValue(session({ user: { id: 'u-0', displayName: 'Olivia', isOwner: true }, role: { code: 'owner' } }));
    renderLogin();
    type(/^Email/, 'olivia@xyz.test');
    type(/^Password/, 'Secret12345');
    fireEvent.click(screen.getByRole('button', { name: /Sign In/ }));
    await waitFor(() => expect(useAuthStore.getState().isAuthenticated).toBe(true));
    expect(useAuthStore.getState().user).toMatchObject({ role: 'Managing Director', isOwner: true });
  });

  it('links "Forgot password?" to the reset page', () => {
    renderLogin();
    expect(screen.getByRole('link', { name: 'Forgot password?' }).getAttribute('href')).toBe('/forgot-password');
  });

  it('lets a demo account sign in without a company code and remembers the demo company code', async () => {
    api.signInWithPassword.mockResolvedValue(session({ user: { id: 'u-9', displayName: 'ABC', isOwner: true }, role: { code: 'managing-director' } }));
    renderLogin();
    fireEvent.click(screen.getByRole('button', { name: /Try a demo account/ }));
    fireEvent.click(screen.getByRole('button', { name: /ABC/ }));
    fireEvent.click(screen.getByRole('button', { name: /Sign In/ }));
    expect(await screen.findByText('HOME SCREEN')).toBeTruthy();
    expect(api.checkCompanyCode).not.toHaveBeenCalled();
    expect(localStorage.getItem('axleops.companyCode')).toBe('XYZ-0002');
  });
});
