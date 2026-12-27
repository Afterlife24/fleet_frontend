// @vitest-environment jsdom
// Sign-in and sign-up say "Sign up", never "Create company" / "New company", locally and on the live site (Cognito).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';

const mode = vi.hoisted(() => ({ value: 'development-fixture' as 'development-fixture' | 'oidc' }));
const cognito = vi.hoisted(() => ({
  cognitoConfig: vi.fn(() => ({ region: 'eu-west-1', clientId: 'client' })),
  cognitoSignUp: vi.fn(),
  cognitoConfirmSignUp: vi.fn(),
  cognitoIdToken: vi.fn(),
  cognitoResendCode: vi.fn(),
}));
vi.mock('@/services/api/session', async (orig) => ({
  ...(await orig<typeof import('@/services/api/session')>()),
  configuredAuthMode: () => mode.value,
}));
vi.mock('@/services/api/cognito', async (orig) => ({ ...(await orig<typeof import('@/services/api/cognito')>()), ...cognito }));
vi.mock('@/services/api/signup', () => ({ devSignup: vi.fn(), completeSignup: vi.fn() }));

import { renderScreen } from '@/test-support/apiScreens';
import { LoginPage } from './LoginPage';
import { SignupPage } from './SignupPage';

const OLD_WORDING = /create (your |a )?company|new company\?|create an account|verify and create/i;
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

function fillAccountAndCompany() {
  type(/^Your name/, 'ABC');
  type(/^Email/, 'owner@abc.test');
  type(/^Password/, 'Strong12345');
  type(/^Confirm password/, 'Strong12345');
  fireEvent.click(screen.getByRole('button', { name: /Continue/ }));
  type(/^Company name/, 'ABC Rentals LLC');
  type(/^Trade license/, 'TL-1');
  type(/^TRN/, '100000000000003');
  type(/^Address/, 'Plot 1');
  type(/^City/, 'Dubai');
  type(/^Company phone/, '+971 4 000 0000');
}

beforeEach(() => {
  vi.clearAllMocks();
  mode.value = 'development-fixture';
});
afterEach(cleanup);

describe.each(['development-fixture', 'oidc'] as const)('sign-in page wording (%s)', (m) => {
  it('offers "Sign up" to people without an account, linking to the sign-up page', () => {
    mode.value = m;
    renderScreen(<LoginPage />);
    expect(screen.getByText(/Don.t have an account\?/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sign up' }).getAttribute('href')).toBe('/signup');
    expect(document.body.textContent).not.toMatch(OLD_WORDING);
  });
});

describe('sign-up page wording', () => {
  it('is titled "Sign up" and its button says "Sign up" (local)', () => {
    renderScreen(<SignupPage />);
    expect(screen.getByRole('heading', { name: 'Sign up' })).toBeTruthy();
    fillAccountAndCompany();
    expect(screen.getByRole('button', { name: /^Sign up/ })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(OLD_WORDING);
  });

  it('says "Sign up" and then "Verify and sign up" on the live site (Cognito email code)', async () => {
    mode.value = 'oidc';
    cognito.cognitoSignUp.mockResolvedValue(undefined);
    renderScreen(<SignupPage />);
    expect(screen.getByRole('heading', { name: 'Sign up' })).toBeTruthy();
    fillAccountAndCompany();
    fireEvent.click(screen.getByRole('button', { name: /^Sign up/ }));
    await waitFor(() => expect(cognito.cognitoSignUp).toHaveBeenCalledWith('owner@abc.test', 'Strong12345'));
    expect(await screen.findByRole('button', { name: /Verify and sign up/ })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(OLD_WORDING);
  });
});
