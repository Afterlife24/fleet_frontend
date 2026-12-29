import { useState, useRef, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useAuthStore, getLandingPage, type UserRole } from '@/store/authStore';
import { DEMO_COMPANY_NAME, DEMO_LOGIN_PASSWORD, demoLogins, type DemoLogin } from '@/constants/demoLogins';
import { configuredAuthMode } from '@/services/api/session';
import { BRAND } from '@/constants/brand';
import { AuthShell } from './AuthShell';
import { AUTH_INPUT } from './authStyles';
import { rememberCompanyCode } from './companyCode';
import { Lock, Mail, Eye, EyeOff, ArrowRight, AlertCircle, Loader2, ChevronDown, PlayCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

const ROLE_LABELS: Partial<Record<UserRole, string>> = {
  'Managing Director': 'Managing Director',
  'Executive Manager': 'Executive Manager',
  'Operations Manager': 'Operations Manager',
  'Ops Executive': 'Ops Executive',
  'Sales Manager': 'Sales Manager',
  'Site Supervisor': 'Site Supervisor',
  'Workshop Manager': 'Workshop Manager',
  'Workshop Coordinator': 'Workshop Coordinator',
  'Procurement': 'Procurement',
  'Security': 'Security (Gate)',
  'PHI/PDI Checker': 'PHI/PDI Checker',
  'Sales Executive': 'Sales Executive',
  'Driver': 'Driver',
  'Finance': 'Finance',
};

/**
 * Sign-in: email and password only. The company comes from the account itself (every user is stored with their
 * company code); the code is remembered on this device after sign-in only to prefill Forgot password.
 */
export function LoginPage() {
  const navigate = useNavigate();
  // The forgot-password page sends the user back with the email filled in.
  const location = useLocation();
  const loginWithServer = useAuthStore((s) => s.loginWithServer);
  const showDemoLogins = configuredAuthMode() === 'development-fixture';

  const [email, setEmail] = useState(() => (location.state as { email?: string } | null)?.email ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const demoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (demoRef.current && !demoRef.current.contains(e.target as Node)) setDemoOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const result = await loginWithServer(email, password);
    const user = useAuthStore.getState().user;
    if (result.success && user) {
      rememberCompanyCode(result.orgCode);
      navigate(result.mustChangePassword ? '/set-password' : getLandingPage(user.role));
    } else {
      setError(result.error || 'Login failed');
      setLoading(false);
    }
  };

  const quickLogin = (acct: DemoLogin) => {
    setEmail(acct.email);
    setPassword(DEMO_LOGIN_PASSWORD);
    setDemoOpen(false);
    setError('');
  };

  return (
    <AuthShell>
        <div>
          <div className="mb-6 text-center">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">Welcome back</h2>
            <p className="mt-1 text-sm text-muted-foreground">Sign in to your {BRAND.name} workspace</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="email" className="text-sm font-medium text-foreground">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" required
                  className={AUTH_INPUT} />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="text-sm font-medium text-foreground">Password</label>
                <Link to="/forgot-password" className="text-xs font-semibold text-primary hover:underline">Forgot password?</Link>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input id="password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required
                  className={cn(AUTH_INPUT, 'pr-9')} />
                <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded text-muted-foreground hover:text-foreground">
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold text-white shadow-md shadow-primary/25 transition-[opacity,transform] hover:opacity-95 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25 disabled:opacity-60"
              style={{ background: `linear-gradient(135deg, ${BRAND.colors.primary}, ${BRAND.colors.accent})` }}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Sign In <ArrowRight className="h-4 w-4" /></>}
            </button>

            {error && (
              <div role="alert" className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-400">
                <AlertCircle className="h-4 w-4 shrink-0" /> {error}
              </div>
            )}
          </form>

          {/* Demo account picker (collapsed); development builds only */}
          {showDemoLogins && <div className="mt-5 border-t border-border pt-5">
            <div ref={demoRef} className="relative">
              <button
                type="button"
                onClick={() => setDemoOpen((v) => !v)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                <PlayCircle className="h-4 w-4 text-primary" />
                Try a demo account
                <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform', demoOpen && 'rotate-180')} />
              </button>
              {demoOpen && (
                <div className="absolute bottom-full left-0 z-20 mb-2 max-h-64 w-full overflow-y-auto rounded-xl border border-border bg-popover p-1.5 shadow-pop">
                  <p className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{DEMO_COMPANY_NAME} · demo company · password {DEMO_LOGIN_PASSWORD}</p>
                  {demoLogins.map((acct) => (
                    <button
                      key={acct.email}
                      onClick={() => quickLogin(acct)}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent"
                    >
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: acct.avatarColor }} />
                      <span className="truncate font-medium text-foreground">{acct.name}</span>
                      <span className="ml-auto truncate text-xs text-muted-foreground">{ROLE_LABELS[acct.role] ?? acct.role}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>}
          {/* Self sign-up (SaaS): a new company registers itself; staff are added by their company owner. */}
          <p className="mt-6 text-center text-sm text-muted-foreground">
            Don&apos;t have an account?{' '}
            <Link to="/signup" className="font-semibold text-primary hover:underline">Sign up</Link>
          </p>
        </div>
    </AuthShell>
  );
}
