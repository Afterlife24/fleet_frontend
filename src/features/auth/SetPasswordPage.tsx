import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { BRAND } from '@/constants/brand';
import { getLandingPage, useAuthStore } from '@/store/authStore';
import { changeOwnPassword } from '@/services/api/account';
import { ApiClientError } from '@/services/api/http';
import { useApiSession } from '@/services/api/session';
import { AuthShell } from './AuthShell';
import { AUTH_BUTTON, AuthError, PasswordFields, newPasswordProblem, serverPasswordProblem } from './PasswordFields';

/**
 * First sign-in with a temporary password (an invited member, or after "Resend invite"): the user chooses their own
 * password (POST /me/password) before they can use the app. Every other API call answers 403
 * PASSWORD_CHANGE_REQUIRED until then, which also sends the user here.
 */
export function SetPasswordPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const completePasswordChange = useAuthStore((s) => s.completePasswordChange);
  // Restores the API session after a reload (development login cookie); without one the user is signed out.
  useApiSession();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!user) return <Navigate to="/login" replace />;
  if (!user.mustChangePassword && !busy) return <Navigate to={getLandingPage(user.role)} replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = newPasswordProblem(password, confirm);
    if (problem) { setError(problem); return; }
    setError('');
    setBusy(true);
    try {
      await changeOwnPassword(password);
      await completePasswordChange();
      navigate(getLandingPage(useAuthStore.getState().user?.role ?? user.role), { replace: true });
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiClientError) setError(serverPasswordProblem(err.fieldErrors.newPassword) ?? err.message);
      else setError('Could not save the password. Please try again.');
    }
  };

  const signOut = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <AuthShell>
      <div className="mb-6 text-center">
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">Set your new password</h2>
        <p className="mt-1 text-sm text-muted-foreground">You signed in with a temporary password. Choose your own to continue.</p>
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <PasswordFields password={password} confirm={confirm} onPassword={setPassword} onConfirm={setConfirm} />
        <button type="submit" disabled={busy} className={AUTH_BUTTON}
          style={{ background: `linear-gradient(135deg, ${BRAND.colors.primary}, ${BRAND.colors.accent})` }}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save and continue'}
        </button>
        <AuthError message={error} />
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Not you?{' '}
        <button type="button" onClick={signOut} className="font-semibold text-primary hover:underline">Sign out</button>
      </p>
    </AuthShell>
  );
}
