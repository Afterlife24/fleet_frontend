import { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { passwordProblem } from '@/constants/companyProfile';
import { cn } from '@/lib/utils';
import { AUTH_INPUT } from './authStyles';

export const PASSWORD_POLICY_HINT = 'At least 10 characters, with an uppercase letter, a lowercase letter and a number.';

/** What is wrong with a new password and its confirmation, or null when both are fine. */
export function newPasswordProblem(password: string, confirm: string): string | null {
  const p = passwordProblem(password);
  if (p) return `Password: ${p}.`;
  if (password !== confirm) return 'The passwords do not match.';
  return null;
}

/** The server's reason for refusing a new password (fieldErrors.newPassword), in words. */
export function serverPasswordProblem(code: string | undefined): string | null {
  if (code === 'too_short') return 'Password: At least 10 characters.';
  if (code === 'weak') return 'Password: Use an uppercase letter, a lowercase letter and a number.';
  return null;
}

/** "New password" and "Confirm password" with the policy hint and a live mismatch message. */
export function PasswordFields({
  password, confirm, onPassword, onConfirm, idPrefix = 'new',
}: {
  password: string;
  confirm: string;
  onPassword: (v: string) => void;
  onConfirm: (v: string) => void;
  idPrefix?: string;
}) {
  const [show, setShow] = useState(false);
  const mismatch = confirm !== '' && password !== confirm;
  return (
    <>
      <div className="space-y-1.5">
        <label htmlFor={`${idPrefix}-password`} className="text-sm font-medium text-foreground">New password</label>
        <div className="relative">
          <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input id={`${idPrefix}-password`} type={show ? 'text' : 'password'} value={password} autoComplete="new-password" required
            onChange={(e) => onPassword(e.target.value)} className={cn(AUTH_INPUT, 'pr-9')} aria-describedby={`${idPrefix}-password-hint`} />
          <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded text-muted-foreground hover:text-foreground">
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <p id={`${idPrefix}-password-hint`} className="text-xs text-muted-foreground">{PASSWORD_POLICY_HINT}</p>
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`${idPrefix}-confirm`} className="text-sm font-medium text-foreground">Confirm password</label>
        <div className="relative">
          <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input id={`${idPrefix}-confirm`} type={show ? 'text' : 'password'} value={confirm} autoComplete="new-password" required
            onChange={(e) => onConfirm(e.target.value)} aria-invalid={mismatch}
            className={cn(AUTH_INPUT, mismatch && 'border-rose-400 focus-visible:border-rose-500')} />
        </div>
        {mismatch && <p className="text-xs font-medium text-rose-600" data-testid="password-mismatch">The passwords do not match.</p>}
      </div>
    </>
  );
}

/** Red message box used under the auth forms. */
export function AuthError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-400">
      {message}
    </div>
  );
}

/** The gradient primary button of the auth pages. */
export const AUTH_BUTTON =
  'flex h-11 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold text-white shadow-md shadow-primary/25 transition-[opacity,transform] hover:opacity-95 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25 disabled:opacity-60';
