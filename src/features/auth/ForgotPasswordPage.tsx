import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, CheckCircle2, KeyRound, Loader2, Mail } from 'lucide-react';
import { BRAND } from '@/constants/brand';
import { requestPasswordReset, resetPassword } from '@/services/api/account';
import { ApiClientError } from '@/services/api/http';
import { cn } from '@/lib/utils';
import { AuthShell } from './AuthShell';
import { AUTH_INPUT } from './authStyles';
import { normalizeCompanyCode, rememberCompanyCode, rememberedCompanyCode } from './companyCode';
import { AUTH_BUTTON, AuthError, PasswordFields, newPasswordProblem, serverPasswordProblem } from './PasswordFields';

type Step = 'request' | 'reset' | 'done';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GRADIENT = { background: `linear-gradient(135deg, ${BRAND.colors.primary}, ${BRAND.colors.accent})` };

function errorMessage(err: unknown): string {
  if (err instanceof ApiClientError) return serverPasswordProblem(err.fieldErrors.newPassword) ?? err.message;
  return 'Something went wrong. Please try again.';
}

/**
 * Public password reset: 1) company code + email -> "Send code" (POST /auth/forgot-password, always the same
 * answer); 2) the 6-digit code from the email + a new password -> "Reset password" (POST /auth/reset-password).
 * Local development prints the code in the backend console.
 */
export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('request');
  const [companyCode, setCompanyCode] = useState(rememberedCompanyCode);
  const [email, setEmail] = useState('');
  const [notice, setNotice] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const sendCode = async () => {
    const companyCodeClean = normalizeCompanyCode(companyCode);
    if (!companyCodeClean) { setError('Enter your company code.'); return; }
    if (!EMAIL_RE.test(email.trim())) { setError('Enter a valid email address.'); return; }
    setError('');
    setBusy(true);
    try {
      const res = await requestPasswordReset({ email: email.trim().toLowerCase(), companyCode: companyCodeClean });
      setNotice(res.message);
      setCode('');
      setStep('reset');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const submitReset = async () => {
    if (!/^\d{6}$/.test(code.trim())) { setError('Enter the 6-digit code from the email.'); return; }
    const problem = newPasswordProblem(password, confirm);
    if (problem) { setError(problem); return; }
    setError('');
    setBusy(true);
    try {
      const companyCodeClean = normalizeCompanyCode(companyCode);
      await resetPassword({ email: email.trim().toLowerCase(), companyCode: companyCodeClean, code: code.trim(), newPassword: password });
      rememberCompanyCode(companyCodeClean);
      setStep('done');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void (step === 'request' ? sendCode() : submitReset());
  };

  if (step === 'done') {
    return (
      <AuthShell>
        <div className="text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
          <h2 className="mt-3 text-2xl font-semibold tracking-tight text-foreground">Password changed</h2>
          <p className="mt-2 text-sm text-muted-foreground">Your password has been changed. Sign in with the new password.</p>
          <button type="button" className={cn(AUTH_BUTTON, 'mt-6')} style={GRADIENT} onClick={() => navigate('/login', { state: { email: email.trim().toLowerCase() } })}>
            Back to sign in
          </button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="mb-6 text-center">
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">Reset your password</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {step === 'request' ? 'We will email you a code to set a new password.' : 'Enter the code from the email and choose a new password.'}
        </p>
      </div>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {step === 'request' ? (
          <>
            <div className="space-y-1.5">
              <label htmlFor="fp-company" className="text-sm font-medium text-foreground">Company code</label>
              <div className="relative">
                <Building2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input id="fp-company" value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} placeholder="e.g. XYZ-0002"
                  autoCapitalize="characters" className={cn(AUTH_INPUT, 'uppercase placeholder:normal-case')} />
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="fp-email" className="text-sm font-medium text-foreground">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input id="fp-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com"
                  autoComplete="email" className={AUTH_INPUT} />
              </div>
            </div>
            <button type="submit" disabled={busy} className={AUTH_BUTTON} style={GRADIENT}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send code'}
            </button>
          </>
        ) : (
          <>
            {notice && (
              <div role="status" className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2.5 text-sm text-sky-800 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-300">
                {notice}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Company <span className="font-mono font-semibold">{normalizeCompanyCode(companyCode)}</span> · {email.trim().toLowerCase()}
            </p>
            <div className="space-y-1.5">
              <label htmlFor="fp-code" className="text-sm font-medium text-foreground">6-digit code</label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input id="fp-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  inputMode="numeric" autoComplete="one-time-code" placeholder="123456" className={cn(AUTH_INPUT, 'tracking-[0.3em]')} />
              </div>
            </div>
            <PasswordFields idPrefix="fp" password={password} confirm={confirm} onPassword={setPassword} onConfirm={setConfirm} />
            <button type="submit" disabled={busy} className={AUTH_BUTTON} style={GRADIENT}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Reset password'}
            </button>
            <div className="flex items-center justify-between text-xs">
              <button type="button" disabled={busy} onClick={() => void sendCode()} className="font-semibold text-primary hover:underline disabled:opacity-60">
                Send a new code
              </button>
              <button type="button" onClick={() => { setStep('request'); setError(''); }} className="text-muted-foreground hover:text-foreground">
                Change email or company
              </button>
            </div>
          </>
        )}
        <AuthError message={error} />
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Remembered it? <Link to="/login" className="font-semibold text-primary hover:underline">Back to sign in</Link>
      </p>
    </AuthShell>
  );
}
