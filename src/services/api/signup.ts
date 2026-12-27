// Self sign-up API. The login is created first (Cognito in production, POST /dev/signup locally); then
// POST /signup/complete creates the company and its owner with that login's token.
import { apiRequest } from './http';

export interface SignupCompany {
  name: string;
  tradeLicense: string;
  taxRegistrationNo: string;
  address: string;
  city: string;
  /** ISO 3166-1 alpha-2, e.g. AE. */
  countryCode: string;
  phone: string;
  email: string;
  /** IANA time zone of the company, e.g. Asia/Dubai. Business dates follow it. */
  timezone: string;
}

export interface SignupCompleteBody {
  displayName: string;
  /** Local development only; production takes the email from the verified token. */
  email?: string;
  company: SignupCompany;
}

export interface SignupCompleteResponse {
  organization: { id: string; code: string; name: string };
  user: { id: string; displayName: string; email: string };
}

/** Creates the company for the login behind `token` (sent explicitly: there is no session yet). */
export function completeSignup(token: string, body: SignupCompleteBody): Promise<SignupCompleteResponse> {
  return apiRequest<SignupCompleteResponse>('/signup/complete', {
    method: 'POST', body, anonymous: true, headers: { Authorization: `Bearer ${token}` },
  });
}

/** Local development: creates the demo login and returns a token for completeSignup. */
export function devSignup(email: string, password: string): Promise<{ token: string; email: string }> {
  return apiRequest<{ token: string; email: string }>('/dev/signup', { method: 'POST', body: { email, password }, anonymous: true });
}
