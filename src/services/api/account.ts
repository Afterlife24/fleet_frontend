// The signed-in user's own account (company code check, password change) and the public password reset.
import { apiRequest } from './http';

export interface CompanyCheckResponse { ok: boolean; orgCode: string; orgName: string }

/** `POST /session/company-check`: 403 FORBIDDEN "This account does not belong to company <CODE>" on a mismatch. */
export function checkCompanyCode(companyCode: string): Promise<CompanyCheckResponse> {
  return apiRequest<CompanyCheckResponse>('/session/company-check', { method: 'POST', body: { companyCode: companyCode.trim() } });
}

/** `POST /me/password`: replaces the temporary password and clears mustChangePassword. */
export function changeOwnPassword(newPassword: string): Promise<{ ok: boolean; mustChangePassword: boolean }> {
  return apiRequest('/me/password', { method: 'POST', body: { newPassword } });
}

/** `POST /auth/forgot-password` (public). Always 200 with a generic message, whether or not the account exists. */
export function requestPasswordReset(body: { email: string; companyCode: string }): Promise<{ ok: boolean; message: string }> {
  return apiRequest('/auth/forgot-password', { method: 'POST', body, anonymous: true });
}

/**
 * `POST /auth/reset-password` (public). 422 with fieldErrors.code = 'invalid' for a wrong or expired code, and
 * fieldErrors.newPassword = 'too_short' | 'weak' for a password that fails the policy.
 */
export function resetPassword(body: { email: string; companyCode: string; code: string; newPassword: string }): Promise<{ ok: boolean; message: string }> {
  return apiRequest('/auth/reset-password', { method: 'POST', body, anonymous: true });
}
