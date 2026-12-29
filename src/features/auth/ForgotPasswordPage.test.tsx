// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';

const api = vi.hoisted(() => ({ requestPasswordReset: vi.fn(), resetPassword: vi.fn() }));
vi.mock('@/services/api/account', () => api);

import { ApiClientError } from '@/services/api/http';
import { renderScreen } from '@/test-support/apiScreens';
import { ForgotPasswordPage } from './ForgotPasswordPage';
import { LoginPage } from './LoginPage';

const GENERIC = 'If the account exists, we have emailed a code to it.';
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

function renderPage() {
  return renderScreen(
    <Routes>
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/login" element={<LoginPage />} />
    </Routes>,
    { route: '/forgot-password' },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem('axleops.companyCode', 'XYZ-0002');
  api.requestPasswordReset.mockResolvedValue({ ok: true, message: GENERIC });
  api.resetPassword.mockResolvedValue({ ok: true, message: 'Password changed' });
});
afterEach(cleanup);

describe('ForgotPasswordPage', () => {
  it('sends a code, refuses a wrong code, then resets the password and goes back to sign in', async () => {
    renderPage();
    // Step 1: the company code comes from this device.
    expect((screen.getByLabelText(/^Company code/) as HTMLInputElement).value).toBe('XYZ-0002');
    type(/^Email/, 'Mia@XYZ.test');
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
    await waitFor(() => expect(api.requestPasswordReset).toHaveBeenCalledWith({ email: 'mia@xyz.test', companyCode: 'XYZ-0002' }));

    // Step 2: the generic message, the code and the new password.
    expect((await screen.findByRole('status')).textContent).toBe(GENERIC);
    api.resetPassword.mockRejectedValueOnce(new ApiClientError({
      code: 'VALIDATION_ERROR', status: 422, message: 'The code is wrong or has expired', fieldErrors: { code: 'invalid' },
    }));
    type(/^6-digit code/, '111111');
    type(/^New password/, 'Strong12345');
    type(/^Confirm password/, 'Strong12345');
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    expect((await screen.findByRole('alert')).textContent).toMatch('The code is wrong or has expired');
    expect(api.resetPassword).toHaveBeenCalledWith({ email: 'mia@xyz.test', companyCode: 'XYZ-0002', code: '111111', newPassword: 'Strong12345' });

    // "Send a new code" asks again with the same email and company.
    fireEvent.click(screen.getByRole('button', { name: 'Send a new code' }));
    await waitFor(() => expect(api.requestPasswordReset).toHaveBeenCalledTimes(2));

    type(/^6-digit code/, '654321');
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(await screen.findByText('Your password has been changed. Sign in with the new password.')).toBeTruthy();
    expect(api.resetPassword).toHaveBeenLastCalledWith(expect.objectContaining({ code: '654321' }));

    // Back to sign in keeps the email.
    fireEvent.click(screen.getByRole('button', { name: 'Back to sign in' }));
    // Sign in asks only for email and password; the company code is kept on this device for the next reset.
    expect(await screen.findByLabelText(/^Email/)).toBeTruthy();
    expect(screen.queryByLabelText(/Company code/)).toBeNull();
    expect((screen.getByLabelText(/^Email/) as HTMLInputElement).value).toBe('mia@xyz.test');
  });

  it('checks the new password before calling the server', async () => {
    renderPage();
    type(/^Email/, 'mia@xyz.test');
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
    await screen.findByRole('status');
    type(/^6-digit code/, '123456');
    type(/^New password/, 'weakpassword1');
    type(/^Confirm password/, 'weakpassword1');
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    expect((await screen.findByRole('alert')).textContent).toMatch('Use an uppercase letter');
    expect(api.resetPassword).not.toHaveBeenCalled();
  });
});
