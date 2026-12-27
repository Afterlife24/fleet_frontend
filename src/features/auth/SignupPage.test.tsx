// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';

const api = vi.hoisted(() => ({
  devSignup: vi.fn(),
  completeSignup: vi.fn(),
  loginWithServer: vi.fn(),
}));
vi.mock('@/services/api/signup', () => ({ devSignup: api.devSignup, completeSignup: api.completeSignup }));
vi.mock('@/services/api/session', async (orig) => ({
  ...(await orig<typeof import('@/services/api/session')>()),
  configuredAuthMode: () => 'development-fixture',
}));

import { renderScreen } from '@/test-support/apiScreens';
import { useAuthStore } from '@/store/authStore';
import { SignupPage } from './SignupPage';

const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const progress = () => screen.getByRole('progressbar');

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ loginWithServer: api.loginWithServer });
  api.devSignup.mockResolvedValue({ token: 'dev-token', email: 'owner@abc.test' });
  api.completeSignup.mockResolvedValue({ organization: { id: 'o1', code: 'abc-1', name: 'ABC Rentals LLC' }, user: { id: 'u1' } });
  api.loginWithServer.mockResolvedValue({ success: true });
});

function fillAccount(password = 'Strong12345') {
  type(/^Your name/, 'ABC');
  type(/^Email/, 'owner@abc.test');
  type(/^Password/, password);
  type(/^Confirm password/, password);
  fireEvent.click(screen.getByRole('button', { name: /Continue/ }));
}

afterEach(cleanup);

describe('SignupPage', () => {
  it('shows the progress bar and refuses a weak password before moving on', () => {
    renderScreen(<SignupPage />);
    expect(progress().getAttribute('aria-valuenow')).toBe('50');
    fillAccount('short');
    expect(screen.getByRole('alert').textContent).toMatch(/At least 10 characters/);
    expect(screen.queryByLabelText(/^Company name/)).toBeNull();
  });

  it('requires every company field, then creates the company and signs in', async () => {
    renderScreen(<SignupPage />);
    fillAccount();
    expect(progress().getAttribute('aria-valuenow')).toBe('100');
    // The company email defaults to the account email.
    expect((screen.getByLabelText(/^Company email/) as HTMLInputElement).value).toBe('owner@abc.test');

    fireEvent.click(screen.getByRole('button', { name: /Create company/ }));
    expect(screen.getByRole('alert').textContent).toMatch(/Fill in every company field/);
    expect(api.devSignup).not.toHaveBeenCalled();

    type(/^Company name/, 'ABC Rentals LLC');
    type(/^Trade license/, 'TL-1');
    type(/^TRN/, '100000000000003');
    type(/^Address/, 'Plot 1');
    type(/^City/, 'Dubai');
    type(/^Company phone/, '+971 4 000 0000');
    fireEvent.change(screen.getByLabelText(/^Time zone/), { target: { value: 'Asia/Singapore' } });
    fireEvent.click(screen.getByRole('button', { name: /Create company/ }));

    await waitFor(() => expect(api.loginWithServer).toHaveBeenCalledWith('owner@abc.test', 'Strong12345'));
    expect(api.devSignup).toHaveBeenCalledWith('owner@abc.test', 'Strong12345');
    expect(api.completeSignup).toHaveBeenCalledWith('dev-token', {
      displayName: 'ABC', email: 'owner@abc.test',
      company: {
        name: 'ABC Rentals LLC', tradeLicense: 'TL-1', taxRegistrationNo: '100000000000003', address: 'Plot 1', city: 'Dubai',
        countryCode: 'AE', phone: '+971 4 000 0000', email: 'owner@abc.test', timezone: 'Asia/Singapore',
      },
    });
  });
});
