/**
 * The back room, from this side.
 *
 * The panel is not part of the app a person uses: it has no account, no
 * session, and no name. One long key, typed once a day, opens it; the key is
 * checked by the service and never stored here. What is kept is the token the
 * service hands back, and only on the machine that asked for it.
 */
import { apiBase } from './net';

const KEPT = 'still-with-me-admin-v1';

export class AdminError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'AdminError';
    this.status = status;
  }
}

function screen(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    // Storage that refuses to be read is the same as storage that is empty.
    return null;
  }
}

let held = screen()?.getItem(KEPT) ?? '';

export function heldToken() {
  return held;
}

export function forgetToken() {
  held = '';
  screen()?.removeItem(KEPT);
}

async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  if (held) headers.Authorization = `Bearer ${held}`;

  let res: Response;
  try {
    res = await fetch(`${apiBase()}/api/admin${path}`, {
      method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new AdminError(0, 'The service could not be reached. Check that it is running.');
  }

  if (res.status === 204) return undefined as T;

  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    // An answer with no body is still an answer; the status carries it.
  }

  if (!res.ok) {
    if (res.status === 401 && held) forgetToken();
    throw new AdminError(
      res.status,
      typeof data.error === 'string' ? data.error : 'The panel could not do that.',
    );
  }
  return data as T;
}

// ---------------------------------------------------------------- shapes

export type Shelf = {
  exists: boolean;
  rev: number;
  keptAt?: string;
  bytes: number;
  posts: number;
  comments: number;
  photos: number;
  videos: number;
};

export type Person = {
  id: string;
  name: string;
  email: string;
  phone: string;
  phoneVerified: boolean;
  emailVerified: boolean;
  status: string;
  hasPassword: boolean;
  google: boolean;
  avatar?: string;
  hue: number;
  createdAt: string;
  lastSeen: string;
  devices: number;
  shelf: Shelf;
};

export type Device = {
  createdAt: string;
  seenAt: string;
  expiresAt: string;
  device: string;
};

export type Note = {
  at: string;
  kind: string;
  account?: string;
  name?: string;
  detail?: string;
  device?: string;
};

export type Overview = {
  people: number;
  active: number;
  waiting: number;
  paused: number;
  devices: number;
  shelves: number;
  shelfBytes: number;
  posts: number;
  comments: number;
  photos: number;
  videos: number;
  media: { files: number; bytes: number };
  circles: number;
  sharedPosts?: number;
  intents?: Record<string, number>;
  timeline?: { date: string; events: number; signups: number }[];
  events: number;
  uptime: string;
  now: string;
};

export type AdminPost = {
  id: string;
  authorId: string;
  authorName: string;
  authorHue: number;
  intent: string;
  body: string;
  childName?: string;
  circleId?: string;
  createdAt: string;
  candleCount: number;
  comments: number;
  mediaCount: number;
};

export type PersonDetail = {
  person: Person;
  sessions: Device[];
  activity: Note[];
};

export type Writing = {
  person: string;
  rev: number;
  keptAt: string;
  bytes: number;
  data: {
    posts?: {
      id: string;
      body?: string;
      createdAt?: string;
      hidden?: boolean;
      media?: { id: string; kind: string; uri: string }[];
      comments?: { id: string; body?: string; parentId?: string }[];
    }[];
  };
};

export type Action =
  | 'verify'
  | 'unverify'
  | 'pause'
  | 'resume'
  | 'password'
  | 'signout'
  | 'delete';

// ---------------------------------------------------------------- the wire

export async function openPanel(key: string): Promise<{ expiresAt: string; keyFile: string }> {
  const out = await call<{ token: string; expiresAt: string; keyFile: string }>('/login', {
    body: { key },
  });
  held = out.token;
  screen()?.setItem(KEPT, held);
  return { expiresAt: out.expiresAt, keyFile: out.keyFile };
}

export async function lockPanel() {
  try {
    await call('/logout', { method: 'POST' });
  } finally {
    // A token that the service has already forgotten is still forgotten here.
    forgetToken();
  }
}

export const overview = () => call<Overview>('/overview');

export const people = (q: string) =>
  call<{ people: Person[]; count: number }>(`/users${q ? `?q=${encodeURIComponent(q)}` : ''}`);

export const personDetail = (id: string) => call<PersonDetail>(`/users/${encodeURIComponent(id)}`);

export const personWriting = (id: string) =>
  call<Writing>(`/users/${encodeURIComponent(id)}/content`);

export const trail = (limit: number, account = '') =>
  call<{ events: Note[] }>(
    `/activity?limit=${limit}${account ? `&account=${encodeURIComponent(account)}` : ''}`,
  );

export const act = (id: string, action: Action, value = '') =>
  call<{ person?: Person; deleted?: string; media?: number }>(
    `/users/${encodeURIComponent(id)}/action`,
    { body: { action, value } },
  );

export const adminPosts = () => call<{ posts: AdminPost[]; count: number }>('/posts');

export const adminDeletePost = (postId: string) =>
  call<{ deleted: string }>('/posts/delete', { body: { postId } });

export async function resetAdminPassword(
  recoveryCode: string,
  newKey: string,
): Promise<{ expiresAt: string; message: string }> {
  const out = await call<{ token: string; expiresAt: string; message: string }>('/reset-password', {
    body: { recoveryCode, newKey },
  });
  held = out.token;
  screen()?.setItem(KEPT, held);
  return { expiresAt: out.expiresAt, message: out.message };
}

export async function changeAdminKey(
  newKey: string,
  currentKey?: string,
): Promise<{ ok: boolean; message: string }> {
  return call<{ ok: boolean; message: string }>('/change-key', {
    body: { newKey, currentKey },
  });
}

export async function getRecoveryCode(): Promise<{
  recoveryCode: string;
  keyFile: string;
  recoveryFile: string;
}> {
  return call<{ recoveryCode: string; keyFile: string; recoveryFile: string }>('/recovery-code');
}
