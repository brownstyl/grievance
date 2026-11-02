/**
 * The door, from this side.
 *
 * Every call here answers with either a thing that worked or an ApiError that
 * names the field which was wrong. That is deliberate: the screen should be
 * able to put "That number is already on another account" under the number,
 * not in a paragraph above the button.
 */
import { apiBase } from '../net';

export type AuthAccount = {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  phoneVerified: boolean;
  emailVerified: boolean;
  avatar?: string;
  hue: number;
  hasPassword: boolean;
  google: boolean;
  status: 'pending' | 'active' | 'suspended';
  createdAt: string;
};

export type AuthConfig = {
  googleClientId: string;
  googleReady: boolean;
  smsReady: boolean;
  codesOnScreen: boolean;
  sessionDays: number;
};

export type Challenge = {
  id: string;
  purpose: 'signup' | 'login' | 'reset';
  phone: string;
  expiresAt: string;
  cooldown: number;
  /** Present only while no SMS line is connected: the same code, on screen. */
  devCode?: string;
  delivery: 'sent' | 'on screen' | 'failed';
};

export type AuthSession = {
  token: string;
  expiresAt: string;
  account: AuthAccount;
};

/**
 * A number written to be read: +233205107264 is sent, +233 20 510 7264 is
 * shown. The grouping follows the country the app is used from by default;
 * anywhere else the number is shown as it was stored.
 */
export function prettyPhone(e164: string): string {
  const digits = e164.replace(/\D/g, '');
  if (e164.startsWith('+233') && digits.length === 12) {
    const rest = digits.slice(3);
    return `+233 ${rest.slice(0, 2)} ${rest.slice(2, 5)} ${rest.slice(5)}`;
  }
  return e164;
}

export class ApiError extends Error {
  status: number;
  field?: string;
  /** The whole answer, for the one case that is not a failure: needsVerify. */
  data?: Record<string, unknown>;

  constructor(status: number, message: string, field?: string, data?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.field = field;
    this.data = data;
  }
}

async function call<T>(
  path: string,
  init: { method?: string; body?: unknown; token?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  if (init.token) headers.Authorization = `Bearer ${init.token}`;

  let res: Response;
  try {
    res = await fetch(`${apiBase()}/api/auth${path}`, {
      method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    // A laptop asleep or a phone off the wifi. This is not "wrong password".
    throw new ApiError(0, 'We could not reach the service. Check the connection and try again.');
  }

  if (res.status === 204) return undefined as T;

  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    // An answer with no body is still an answer; the status says what happened.
  }

  if (!res.ok) {
    throw new ApiError(
      res.status,
      typeof data.error === 'string' ? data.error : 'Something went wrong. Try again.',
      typeof data.field === 'string' ? data.field : undefined,
      data,
    );
  }
  return data as T;
}

export function fetchConfig(): Promise<AuthConfig> {
  return call<AuthConfig>('/config');
}

export type SignUpInput = {
  name: string;
  email: string;
  phone: string;
  dial: string;
  password: string;
};

export function signUp(input: SignUpInput): Promise<{ challenge: Challenge; account: AuthAccount }> {
  return call('/signup', { body: input });
}

export function verifyCode(challengeId: string, code: string): Promise<AuthSession> {
  return call('/verify', { body: { challengeId, code } });
}

export function resendCode(challengeId: string): Promise<{ challenge: Challenge }> {
  return call('/resend', { body: { challengeId } });
}

export function signIn(identifier: string, password: string): Promise<AuthSession> {
  return call('/login', { body: { identifier, password } });
}

export function forgotPassword(identifier: string): Promise<{ challenge: Challenge }> {
  return call('/password/forgot', { body: { identifier } });
}

export function resetPassword(
  challengeId: string,
  code: string,
  password: string,
): Promise<AuthSession> {
  return call('/password/reset', { body: { challengeId, code, password } });
}

export function googleSignIn(credential: string): Promise<AuthSession & { created: boolean }> {
  return call('/google', { body: { credential } });
}

export function whoAmI(token: string): Promise<{ account: AuthAccount; expiresAt: string }> {
  return call('/me', { token });
}

export function leaveDevice(token: string): Promise<void> {
  return call('/logout', { method: 'POST', token });
}
