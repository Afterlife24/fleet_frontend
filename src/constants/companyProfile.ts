import type { CompanyProfileField } from '@/types/api';

/** Labels for the company profile fields (same names as Settings → Company Profile). */
export const COMPANY_PROFILE_FIELD_LABELS: Record<CompanyProfileField, string> = {
  name: 'Company name',
  tradeLicense: 'Trade license no.',
  taxRegistrationNo: 'TRN',
  address: 'Address',
  city: 'City',
  countryCode: 'Country',
  phone: 'Phone',
  email: 'Company email',
};

/** Countries offered in sign-up and Settings (ISO 3166-1 alpha-2). GCC first. */
export const COUNTRIES: { code: string; name: string }[] = [
  { code: 'AE', name: 'United Arab Emirates' },
  { code: 'SA', name: 'Saudi Arabia' },
  { code: 'QA', name: 'Qatar' },
  { code: 'OM', name: 'Oman' },
  { code: 'BH', name: 'Bahrain' },
  { code: 'KW', name: 'Kuwait' },
  { code: 'IN', name: 'India' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'US', name: 'United States' },
];

/** Same rule as the sign-in service: 10+ characters with an uppercase letter, a lowercase letter and a digit. */
export function passwordProblem(p: string): string | null {
  if (p.length < 10) return 'At least 10 characters';
  if (!/[A-Z]/.test(p) || !/[a-z]/.test(p) || !/[0-9]/.test(p)) return 'Use an uppercase letter, a lowercase letter and a number';
  return null;
}

/** All IANA time zones the browser knows (e.g. Asia/Dubai), with include added when the browser lacks it. */
export function timeZoneOptions(include?: string): string[] {
  const all = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
  const list = all.includes('UTC') ? [...all] : ['UTC', ...all];
  if (include && !list.includes(include)) list.unshift(include);
  return list;
}

/** The browser's zone, used only as the starting suggestion on sign-up. Falls back to Asia/Dubai. */
export function suggestedTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Dubai';
  } catch {
    return 'Asia/Dubai';
  }
}
