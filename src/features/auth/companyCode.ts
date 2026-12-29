// The company code (e.g. XYZ-0002) of the last successful sign-in on this device, so the sign-in and
// forgot-password forms can fill it in. Only the code is kept; it is not a secret.
const KEY = 'axleops.companyCode';

export function rememberedCompanyCode(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export function rememberCompanyCode(code: string | null | undefined): void {
  const clean = (code ?? '').trim().toUpperCase();
  if (!clean) return;
  try {
    localStorage.setItem(KEY, clean);
  } catch {
    /* private mode: not remembered */
  }
}

/** Upper-cases and trims what the user typed (codes are compared case-insensitively by the server). */
export function normalizeCompanyCode(code: string): string {
  return code.trim().toUpperCase();
}
