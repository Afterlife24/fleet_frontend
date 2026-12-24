// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';

const api = vi.hoisted(() => ({ company: { get: vi.fn(), update: vi.fn() } }));
vi.mock('@/services/api/company', async (orig) => ({
  ...(await orig<typeof import('@/services/api/company')>()),
  companyApi: api.company,
}));

import { renderScreen, setSessionReady } from '@/test-support/apiScreens';
import { CompanyProfileWarning } from './CompanyProfileWarning';

const company = (over: Record<string, unknown> = {}) => ({
  id: 'o1', code: 'abc', name: 'ABC Rentals LLC', tradeLicense: 'TL-1', taxRegistrationNo: '1', address: 'Plot 1', city: 'Dubai',
  countryCode: 'AE', phone: '+971', email: 'info@abc.test', timezone: 'Asia/Dubai', currencyCode: 'AED', vatRate: 0.05,
  status: 'ACTIVE', gatingRules: {}, profileComplete: true, missingProfileFields: [], updatedAt: '', rowVersion: 1, ...over,
});

beforeEach(() => { vi.clearAllMocks(); setSessionReady(); });
afterEach(cleanup);

describe('CompanyProfileWarning', () => {
  it('lists the missing fields and links to Settings when the profile is incomplete', async () => {
    api.company.get.mockResolvedValue(company({ profileComplete: false, missingProfileFields: ['tradeLicense', 'city'] }));
    renderScreen(<CompanyProfileWarning />);
    const warning = await screen.findByTestId('company-profile-warning');
    expect(warning.textContent).toMatch(/Set up your company profile first/);
    expect(warning.textContent).toMatch(/Trade license no\., City/);
    expect(screen.getByRole('link', { name: 'Open Settings' }).getAttribute('href')).toBe('/settings');
  });

  it('shows nothing when the profile is complete', async () => {
    api.company.get.mockResolvedValue(company());
    renderScreen(<CompanyProfileWarning />);
    await waitFor(() => expect(api.company.get).toHaveBeenCalled());
    expect(screen.queryByTestId('company-profile-warning')).toBeNull();
  });
});
