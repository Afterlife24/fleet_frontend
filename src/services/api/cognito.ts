// Minimal Amazon Cognito client for the browser: email + password sign-in and token refresh over the public
// Cognito API (USER_PASSWORD_AUTH, no client secret). No SDK, so nothing extra ships in the bundle.
// The pool and client ids are public identifiers (not secrets); they come from the build environment.

export interface CognitoTokens {
  /** Sent to the API as the bearer credential: its `aud` is the app client id, which the API checks. */
  idToken: string;
  /** Present on sign-in; refresh responses do not return a new one. */
  refreshToken?: string;
  expiresInSeconds: number;
}

export class CognitoError extends Error {
  /** Cognito error type, e.g. NotAuthorizedException. */
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'CognitoError';
    this.code = code;
  }
}

interface CognitoConfig {
  region: string;
  clientId: string;
}

export function cognitoConfig(): CognitoConfig | null {
  const env = (import.meta as { env?: Record<string, string | boolean | undefined> }).env ?? {};
  const region = typeof env.VITE_COGNITO_REGION === 'string' ? env.VITE_COGNITO_REGION : '';
  const clientId = typeof env.VITE_COGNITO_CLIENT_ID === 'string' ? env.VITE_COGNITO_CLIENT_ID : '';
  return region && clientId ? { region, clientId } : null;
}

interface AuthResult {
  IdToken?: string;
  RefreshToken?: string;
  ExpiresIn?: number;
}

interface CognitoResponse {
  AuthenticationResult?: AuthResult;
  ChallengeName?: string;
  __type?: string;
  message?: string;
}

async function call(target: string, body: Record<string, unknown>): Promise<CognitoResponse> {
  const config = cognitoConfig();
  if (!config) throw new CognitoError('NotConfigured', 'Sign-in is not configured for this build.');
  let res: Response;
  try {
    res = await fetch(`https://cognito-idp.${config.region}.amazonaws.com/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-amz-json-1.1', 'X-Amz-Target': `AWSCognitoIdentityProviderService.${target}` },
      body: JSON.stringify({ ClientId: config.clientId, ...body }),
    });
  } catch {
    throw new CognitoError('NetworkError', 'Could not reach the sign-in service. Check your connection and try again.');
  }
  const json = (await res.json().catch(() => ({}))) as CognitoResponse;
  if (!res.ok) {
    const code = (json.__type ?? 'UnknownError').split('#').pop() ?? 'UnknownError';
    throw new CognitoError(code, json.message ?? 'Sign-in failed');
  }
  return json;
}

function toTokens(result: AuthResult | undefined): CognitoTokens {
  if (!result?.IdToken) throw new CognitoError('UnexpectedResponse', 'The sign-in service returned no token.');
  return { idToken: result.IdToken, refreshToken: result.RefreshToken, expiresInSeconds: result.ExpiresIn ?? 3600 };
}

/** Signs in with email and password. Throws CognitoError (NotAuthorizedException for a wrong email or password). */
export async function cognitoSignIn(email: string, password: string): Promise<CognitoTokens> {
  const res = await call('InitiateAuth', {
    AuthFlow: 'USER_PASSWORD_AUTH',
    AuthParameters: { USERNAME: email.trim().toLowerCase(), PASSWORD: password },
  });
  if (res.ChallengeName) {
    throw new CognitoError('ChallengeRequired', 'This account needs a password reset. Ask your administrator.');
  }
  return toTokens(res.AuthenticationResult);
}

/** Signs in and returns the id token only (used once by sign-up to create the company). */
export async function cognitoIdToken(email: string, password: string): Promise<string> {
  return (await cognitoSignIn(email, password)).idToken;
}

/** Exchanges the refresh token for a new id token. */
export async function cognitoRefresh(refreshToken: string): Promise<CognitoTokens> {
  const res = await call('InitiateAuth', { AuthFlow: 'REFRESH_TOKEN_AUTH', AuthParameters: { REFRESH_TOKEN: refreshToken } });
  return toTokens(res.AuthenticationResult);
}

/**
 * Self sign-up: creates an unconfirmed login. Cognito emails a 6-digit code to the address.
 * Throws CognitoError: UsernameExistsException (email already registered), InvalidPasswordException.
 */
export async function cognitoSignUp(email: string, password: string): Promise<void> {
  const username = email.trim().toLowerCase();
  await call('SignUp', { Username: username, Password: password, UserAttributes: [{ Name: 'email', Value: username }] });
}

/** Confirms the emailed code. Throws CognitoError: CodeMismatchException, ExpiredCodeException. */
export async function cognitoConfirmSignUp(email: string, code: string): Promise<void> {
  await call('ConfirmSignUp', { Username: email.trim().toLowerCase(), ConfirmationCode: code.trim() });
}

/** Sends a new code to an unconfirmed login. */
export async function cognitoResendCode(email: string): Promise<void> {
  await call('ResendConfirmationCode', { Username: email.trim().toLowerCase() });
}

/** Best effort: invalidates the refresh token on the server. */
export async function cognitoRevoke(refreshToken: string): Promise<void> {
  await call('RevokeToken', { Token: refreshToken }).catch(() => undefined);
}
