// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';

const api = vi.hoisted(() => ({ changeOwnPassword: vi.fn(), completePasswordChange: vi.fn(), logout: vi.fn() }));
vi.mock('@/services/api/account', () => ({ changeOwnPassword: api.changeOwnPassword }));

import { ApiClientError, apiRequest } from '@/services/api/http';
import { useAuthStore, type AuthUser } from '@/store/authStore';
import { renderScreen, setSessionReady } from '@/test-support/apiScreens';
import { SetPasswordPage } from './SetPasswordPage';

const member: AuthUser = {
  name: 'Mia', email: 'mia@xyz.test', role: 'Member', branchName: 'All Branches', avatarColor: '#2563eb',
  orgId: 'org-1', orgName: 'XYZ', isOwner: false, apiUserId: 'user-1', appCodes: ['fleet'], mustChangePassword: true,
};
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

function renderPage() {
  return renderScreen(
    <Routes>
      <Route path="/set-password" element={<SetPasswordPage />} />
      <Route path="/" element={<p>HOME SCREEN</p>} />
      <Route path="/login" element={<p>LOGIN SCREEN</p>} />
    </Routes>,
    { route: '/set-password' },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  setSessionReady();
  useAuthStore.setState({ user: member, isAuthenticated: true, completePasswordChange: api.completePasswordChange });
  api.completePasswordChange.mockImplementation(async () => {
    useAuthStore.setState((s) => ({ user: s.user && { ...s.user, mustChangePassword: false } }));
  });
  api.changeOwnPassword.mockResolvedValue({ ok: true, mustChangePassword: false });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('SetPasswordPage', () => {
  it('explains the temporary password and checks the policy and the confirmation', async () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'Set your new password' })).toBeTruthy();
    expect(screen.getByText('You signed in with a temporary password. Choose your own to continue.')).toBeTruthy();
    expect(screen.getByText(/At least 10 characters, with an uppercase letter/)).toBeTruthy();

    type(/^New password/, 'short');
    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }));
    expect((await screen.findByRole('alert')).textContent).toMatch('Password: At least 10 characters.');

    type(/^New password/, 'Strong12345');
    type(/^Confirm password/, 'Strong1234');
    // Live mismatch message while typing.
    expect(screen.getByTestId('password-mismatch').textContent).toBe('The passwords do not match.');
    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }));
    expect(api.changeOwnPassword).not.toHaveBeenCalled();
  });

  it('saves the new password and continues to the landing page', async () => {
    renderPage();
    type(/^New password/, 'Strong12345');
    type(/^Confirm password/, 'Strong12345');
    expect(screen.queryByTestId('password-mismatch')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }));
    expect(await screen.findByText('HOME SCREEN')).toBeTruthy();
    expect(api.changeOwnPassword).toHaveBeenCalledWith('Strong12345');
    expect(api.completePasswordChange).toHaveBeenCalled();
  });

  it('shows the server reason for a refused password', async () => {
    api.changeOwnPassword.mockRejectedValue(new ApiClientError({
      code: 'VALIDATION_ERROR', status: 422, message: 'Check the entered values', fieldErrors: { newPassword: 'weak' },
    }));
    renderPage();
    type(/^New password/, 'Strong12345');
    type(/^Confirm password/, 'Strong12345');
    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }));
    expect((await screen.findByRole('alert')).textContent).toMatch('Use an uppercase letter, a lowercase letter and a number');
  });

  it('offers a sign out', async () => {
    useAuthStore.setState({ logout: api.logout });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(api.logout).toHaveBeenCalled();
  });

  it('a 403 PASSWORD_CHANGE_REQUIRED from any API call marks the user for /set-password', async () => {
    useAuthStore.setState({ user: { ...member, mustChangePassword: false } });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ code: 'PASSWORD_CHANGE_REQUIRED', message: 'Set a new password before you continue' }),
      { status: 403, headers: { 'Content-Type': 'application/json' } },
    )));
    await expect(apiRequest('/customers')).rejects.toMatchObject({ code: 'PASSWORD_CHANGE_REQUIRED' });
    await waitFor(() => expect(useAuthStore.getState().user?.mustChangePassword).toBe(true));
  });
});
