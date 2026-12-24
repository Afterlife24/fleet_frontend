import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuthStore, getLandingPage } from '@/store/authStore';
import { configuredAuthMode } from '@/services/api/session';
import { ApiClientError } from '@/services/api/http';
import {
  CognitoError, cognitoConfig, cognitoConfirmSignUp, cognitoIdToken, cognitoResendCode, cognitoSignUp,
} from '@/services/api/cognito';
import { completeSignup, devSignup, type SignupCompany } from '@/services/api/signup';
import { COUNTRIES, passwordProblem } from '@/constants/companyProfile';
import { BRAND } from '@/constants/brand';
import { BrandLogo } from '@/components/common/BrandLogo';
import { cn } from '@/lib/utils';
import {
  AlertCircle, ArrowLeft, ArrowRight, Building2, Eye, EyeOff, FileBadge, Hash, Loader2, Lock, Mail, MapPin, Phone,
  ShieldCheck, User as UserIcon,
} from 'lucide-react';

type Step = 'account' | 'company' | 'verify';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const EMPTY_COMPANY: SignupCompany = {
  name: '', tradeLicense: '', taxRegistrationNo: '', address: '', city: '', countryCode: 'AE', phone: '', email: '',
};

const inputClass =
  'h-11 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60';

/** A readable message for a sign-up failure from Cognito or the API. */
function signupError(err: unknown): string {
  if (err instanceof CognitoError) {
    switch (err.code) {
      case 'UsernameExistsException': return 'An account with this email already exists. Sign in instead.';
      case 'InvalidPasswordException': return 'The password does not meet the rules: 10+ characters with upper and lower case letters and a number.';
      case 'CodeMismatchException': return 'That code is not correct. Check the email and try again.';
      case 'ExpiredCodeException': return 'That code has expired. Send a new code.';
      case 'LimitExceededException':
      case 'TooManyRequestsException': return 'Too many attempts. Wait a few minutes and try again.';
      case 'NotAuthorizedException': return 'An account with this email already exists with another password. Sign in instead.';
      default: return err.message;
    }
  }
  if (err instanceof ApiClientError) {
    if (err.fieldErrors?.email === 'duplicate') return 'An account with this email already exists. Sign in instead.';
    return err.message;
  }
  return 'Sign-up failed. Please try again.';
}

/**
 * Self sign-up for a new company (SaaS). Steps: account, company profile (every field mandatory), email
 * verification (production only). Production uses Cognito (sign-up, emailed code); local development uses
 * POST /dev/signup. In both, POST /signup/complete then creates the company and its owner on the server.
 */
export function SignupPage() {
  const navigate = useNavigate();
  const loginWithServer = useAuthStore((s) => s.loginWithServer);
  const production = configuredAuthMode() === 'oidc';
  const steps: { id: Step; label: string }[] = [
    { id: 'account', label: 'Account' },
    { id: 'company', label: 'Company profile' },
    ...(production ? [{ id: 'verify' as const, label: 'Verify email' }] : []),
  ];

  const [step, setStep] = useState<Step>('account');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [company, setCompany] = useState<SignupCompany>(EMPTY_COMPANY);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  if (production && !cognitoConfig()) {
    return <Shell><p className="text-center text-sm text-muted-foreground">Sign-up is not configured for this site.</p></Shell>;
  }

  const stepIndex = steps.findIndex((s) => s.id === step);
  const setField = (k: keyof SignupCompany, v: string) => setCompany((c) => ({ ...c, [k]: v }));

  const accountProblem = (): string | null => {
    if (!displayName.trim()) return 'Enter your name.';
    if (!EMAIL_RE.test(email.trim())) return 'Enter a valid email address.';
    const p = passwordProblem(password);
    if (p) return `Password: ${p}.`;
    if (password !== confirm) return 'The passwords do not match.';
    return null;
  };
  const companyProblem = (): string | null => {
    const c = company;
    if (![c.name, c.tradeLicense, c.taxRegistrationNo, c.address, c.city, c.phone].every((v) => v.trim())) return 'Fill in every company field.';
    if (!/^[A-Z]{2}$/.test(c.countryCode)) return 'Choose a country.';
    if (!EMAIL_RE.test(c.email.trim())) return 'Enter a valid company email.';
    return null;
  };

  const body = () => ({ displayName: displayName.trim(), company: { ...company, email: company.email.trim() } });

  /** Creates the company with the new login's token, then signs in and opens the app. */
  const finish = async (token: string) => {
    try {
      await completeSignup(token, production ? body() : { ...body(), email: email.trim() });
    } catch (err) {
      // Already created (for example a retried request): just sign in.
      if (!(err instanceof ApiClientError && err.fieldErrors?.account === 'already_registered')) throw err;
    }
    const result = await loginWithServer(email, password);
    if (!result.success) throw new Error(result.error ?? 'Your company was created. Please sign in.');
    const user = useAuthStore.getState().user;
    navigate(user ? getLandingPage(user.role) : '/apps');
  };

  const run = async (fn: () => Promise<void>) => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setError(signupError(err));
    } finally {
      setBusy(false);
    }
  };

  const nextFromAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const p = accountProblem();
    if (p) { setError(p); return; }
    setError('');
    if (!company.email) setField('email', email.trim());
    setStep('company');
  };

  const createAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const p = companyProblem();
    if (p) { setError(p); return; }
    void run(async () => {
      if (!production) {
        const { token } = await devSignup(email.trim(), password);
        await finish(token);
        return;
      }
      try {
        await cognitoSignUp(email, password);
      } catch (err) {
        if (!(err instanceof CognitoError && err.code === 'UsernameExistsException')) throw err;
        // The login exists. If it is already confirmed and the password matches, finish the company now;
        // if it is not confirmed yet, send a new code.
        try {
          await finish(await cognitoIdToken(email, password));
          return;
        } catch (inner) {
          if (!(inner instanceof CognitoError && inner.code === 'UserNotConfirmedException')) throw inner;
          await cognitoResendCode(email);
        }
      }
      setStep('verify');
      setNotice(`We sent a 6-digit code to ${email.trim().toLowerCase()}.`);
    });
  };

  const verify = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) { setError('Enter the 6-digit code from the email.'); return; }
    void run(async () => {
      try {
        await cognitoConfirmSignUp(email, code);
      } catch (err) {
        // Confirmed earlier (for example in another tab): continue.
        if (!(err instanceof CognitoError && err.code === 'NotAuthorizedException')) throw err;
      }
      await finish(await cognitoIdToken(email, password));
    });
  };

  const resend = () => void run(async () => {
    await cognitoResendCode(email);
    setNotice('A new code is on its way.');
  });

  return (
    <Shell>
      <div className="mb-5 text-center">
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">Create your company</h2>
        <p className="mt-1 text-sm text-muted-foreground">You will be the company owner. Free while we are in early access.</p>
      </div>

      <Progress steps={steps.map((s) => s.label)} current={stepIndex} />

      {error && (
        <div role="alert" className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-400">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> <span>{error}</span>
        </div>
      )}
      {notice && !error && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">{notice}</div>
      )}

      {step === 'account' && (
        <form onSubmit={nextFromAccount} className="space-y-4" noValidate>
          <Field label="Your name" htmlFor="su-name" icon={UserIcon}>
            <input id="su-name" autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className={inputClass} placeholder="ABC" />
          </Field>
          <Field label="Email" htmlFor="su-email" icon={Mail}>
            <input id="su-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} placeholder="you@yourcompany.com" />
          </Field>
          <Field label="Password" htmlFor="su-password" icon={Lock} hint="10+ characters, upper and lower case letters and a number">
            <input id="su-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={password}
              onChange={(e) => setPassword(e.target.value)} className={cn(inputClass, 'pr-9')} />
            <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </Field>
          <Field label="Confirm password" htmlFor="su-confirm" icon={Lock}>
            <input id="su-confirm" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={confirm}
              onChange={(e) => setConfirm(e.target.value)} className={inputClass} />
          </Field>
          <PrimaryButton busy={false}>Continue <ArrowRight className="h-4 w-4" /></PrimaryButton>
        </form>
      )}

      {step === 'company' && (
        <form onSubmit={createAccount} className="space-y-4" noValidate>
          <p className="text-xs text-muted-foreground">These details are printed on your quotations and hire agreements. All fields are required.</p>
          <Field label="Company name" htmlFor="su-company" icon={Building2}>
            <input id="su-company" value={company.name} onChange={(e) => setField('name', e.target.value)} className={inputClass} placeholder="ABC Rentals LLC" disabled={busy} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Trade license no." htmlFor="su-license" icon={FileBadge}>
              <input id="su-license" value={company.tradeLicense} onChange={(e) => setField('tradeLicense', e.target.value)} className={inputClass} disabled={busy} />
            </Field>
            <Field label="TRN (tax number)" htmlFor="su-trn" icon={Hash}>
              <input id="su-trn" value={company.taxRegistrationNo} onChange={(e) => setField('taxRegistrationNo', e.target.value)} className={inputClass} disabled={busy} />
            </Field>
          </div>
          <Field label="Address" htmlFor="su-address" icon={MapPin}>
            <input id="su-address" autoComplete="street-address" value={company.address} onChange={(e) => setField('address', e.target.value)} className={inputClass} placeholder="Office / plot, area" disabled={busy} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="City" htmlFor="su-city" icon={MapPin}>
              <input id="su-city" autoComplete="address-level2" value={company.city} onChange={(e) => setField('city', e.target.value)} className={inputClass} disabled={busy} />
            </Field>
            <Field label="Country" htmlFor="su-country" icon={MapPin}>
              <select id="su-country" value={company.countryCode} onChange={(e) => setField('countryCode', e.target.value)} className={inputClass} disabled={busy}>
                {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Company phone" htmlFor="su-phone" icon={Phone}>
              <input id="su-phone" type="tel" autoComplete="tel" value={company.phone} onChange={(e) => setField('phone', e.target.value)} className={inputClass} placeholder="+971 4 000 0000" disabled={busy} />
            </Field>
            <Field label="Company email" htmlFor="su-company-email" icon={Mail}>
              <input id="su-company-email" type="email" value={company.email} onChange={(e) => setField('email', e.target.value)} className={inputClass} disabled={busy} />
            </Field>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => { setError(''); setStep('account'); }} disabled={busy}
              className="flex h-11 items-center justify-center gap-1 rounded-lg border border-border px-4 text-sm font-medium hover:bg-muted disabled:opacity-60">
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
            <PrimaryButton busy={busy}>{production ? 'Create account' : 'Create company'} <ArrowRight className="h-4 w-4" /></PrimaryButton>
          </div>
        </form>
      )}

      {step === 'verify' && (
        <form onSubmit={verify} className="space-y-4" noValidate>
          <Field label="Verification code" htmlFor="su-code" icon={ShieldCheck}>
            <input id="su-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className={cn(inputClass, 'tracking-[0.4em]')} placeholder="000000" disabled={busy} />
          </Field>
          <PrimaryButton busy={busy}>Verify and create company <ArrowRight className="h-4 w-4" /></PrimaryButton>
          <p className="text-center text-xs text-muted-foreground">
            No email? Check spam, or{' '}
            <button type="button" onClick={resend} disabled={busy} className="font-semibold text-primary hover:underline disabled:opacity-60">send a new code</button>.
          </p>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-primary hover:underline">Sign in</Link>
      </p>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-50 p-4 dark:bg-slate-950">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-40 -top-40 h-[32rem] w-[32rem] rounded-full blur-3xl" style={{ background: `radial-gradient(circle, ${BRAND.colors.primary}33, transparent 70%)` }} />
        <div className="absolute -bottom-40 -right-40 h-[32rem] w-[32rem] rounded-full blur-3xl" style={{ background: `radial-gradient(circle, ${BRAND.colors.accent}33, transparent 70%)` }} />
      </div>
      <div className="relative z-10 w-full max-w-lg">
        <div className="mb-6 flex justify-center"><BrandLogo size="lg" subtitle={BRAND.tagline} /></div>
        <div className="rounded-2xl border border-border/60 bg-card/80 p-8 shadow-xl shadow-slate-900/5 backdrop-blur">{children}</div>
        <p className="mt-4 text-center text-xs text-muted-foreground/70">© {BRAND.year} {BRAND.name}. All rights reserved.</p>
      </div>
    </div>
  );
}

/** Step indicator: numbered labels and a bar filled up to the current step. */
function Progress({ steps, current }: { steps: string[]; current: number }) {
  const percent = Math.round(((current + 1) / steps.length) * 100);
  return (
    <div className="mb-6" data-testid="signup-progress">
      <div className="mb-2 flex justify-between text-xs">
        {steps.map((label, i) => (
          <span key={label} className={cn('flex items-center gap-1.5', i <= current ? 'font-semibold text-primary' : 'text-muted-foreground')}>
            <span className={cn('flex h-5 w-5 items-center justify-center rounded-full text-[10px]', i <= current ? 'bg-primary text-white' : 'bg-muted text-muted-foreground')}>
              {i + 1}
            </span>
            {label}
          </span>
        ))}
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}
        aria-label={`Step ${current + 1} of ${steps.length}`}>
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function Field({ label, htmlFor, icon: Icon, hint, children }: {
  label: string; htmlFor: string; icon: React.ComponentType<{ className?: string }>; hint?: string; children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-foreground">{label}<span className="text-rose-600"> *</span></label>
      <div className="relative">
        <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        {children}
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function PrimaryButton({ busy, children }: { busy: boolean; children: React.ReactNode }) {
  return (
    <button type="submit" disabled={busy}
      className="flex h-11 flex-1 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-60"
      style={{ background: `linear-gradient(135deg, ${BRAND.colors.primary}, ${BRAND.colors.accent})` }}>
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : children}
    </button>
  );
}
