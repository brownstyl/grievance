/**
 * What a person makes, kept where a lost phone cannot take it.
 *
 * The phone already holds the app in AsyncStorage, but that copy lives and
 * dies with one browser or one device. This module hands the same picture to
 * the service, under the signed in account, so a new phone opens their posts,
 * the replies under them, the circles they joined and the face they chose.
 *
 * It is deliberately one document, not a stream of events. The app is a single
 * person's view of a small, quiet place; the whole page can be written in one
 * breath, and reading it back puts the phone exactly where it was.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import { adoptIdentity, useAuth } from './auth/session';
import { apiBase } from './net';
import { useApp, type AppState } from './store';

/** Where this device remembers which accounts still owe the service a copy. */
const BOOK_KEY = 'still-with-me-kept-v1';

/** Long enough that a burst of comments is one write, short enough to trust. */
const KEEP_AFTER_MS = 1200;

/**
 * The parts of the app a person made or marked. Screen state stays here: what
 * is open, what is being typed, and how this phone happens to be arranged are
 * not things another device should inherit.
 */
const KEPT_KEYS = [
  'me',
  'soundOn',
  'mood',
  'authors',
  'posts',
  'circles',
  'rituals',
  'asks',
  'tribute',
  'blocked',
  'reported',
  'following',
  'followGraph',
  'followOut',
  'recentDms',
  'dmLast',
  'chatSkins',
] as const;

type KeptKey = (typeof KEPT_KEYS)[number];
type Snapshot = Pick<AppState, KeptKey>;

export type KeepStatus = 'idle' | 'reading' | 'keeping' | 'kept' | 'offline';

type CloudState = {
  status: KeepStatus;
  /** When the service last held a copy, ISO. Null before the first one. */
  at: string | null;
  /** How many times this account's page has been written. */
  rev: number;
  error: string | null;
};

export const useCloud = create<CloudState>(() => ({
  status: 'idle',
  at: null,
  rev: 0,
  error: null,
}));

type Book = { dirty: boolean; at: string | null };

let books: Record<string, Book> = {};
let booksLoaded = false;
let booksLoading: Promise<void> | null = null;

let owner: string | null = null;
let shelfKey: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let applying = false;
let busy = false;
let version = 0;
let started = false;

/** The page as it is right now, in the shape the service stores. */
function snapshot(): Snapshot {
  const state = useApp.getState();
  const page = {} as Snapshot;
  for (const key of KEPT_KEYS) {
    (page as Record<string, unknown>)[key] = state[key];
  }
  return page;
}

async function loadBooks() {
  if (booksLoaded) return;
  if (!booksLoading) {
    booksLoading = (async () => {
      try {
        const raw = await AsyncStorage.getItem(BOOK_KEY);
        if (raw) books = JSON.parse(raw) as Record<string, Book>;
      } catch {
        books = {};
      }
      booksLoaded = true;
    })();
  }
  await booksLoading;
}

/**
 * A note to this device, not to the service: whether an account has something
 * the service has not seen yet. It is what lets a person close the app in the
 * middle of writing and still find that writing tomorrow.
 */
function note(id: string, patch: Partial<Book>) {
  const current = books[id] ?? { dirty: false, at: null };
  books[id] = { ...current, ...patch };
  AsyncStorage.setItem(BOOK_KEY, JSON.stringify(books)).catch(() => {
    // Storage that refuses a note is not a reason to stop writing.
  });
}

/** The account name and face win over anything an older copy carries. */
function adopt(id: string) {
  const state = useAuth.getState();
  const held = state.accounts.find((a) => a.account.id === id);
  if (held) adoptIdentity(held.account);
}

/**
 * Read the account's page back. A person who has never written anything gets
 * an empty document, which is not the same as a blank app: the starting
 * stories are still there, they simply have not been added to yet.
 */
async function pull(id: string, pass: string) {
  if (owner !== id) return;
  useCloud.setState({ status: 'reading', error: null });

  try {
    const res = await fetch(`${apiBase()}/api/content`, {
      headers: { Authorization: `Bearer ${pass}` },
    });
    if (res.status === 401) {
      useCloud.setState({
        status: 'offline',
        error: 'This session has ended. Sign in again to reach your writing.',
      });
      return;
    }
    if (!res.ok) throw new Error(`the service answered ${res.status}`);

    const body = (await res.json()) as {
      rev?: number;
      keptAt?: string;
      data?: Record<string, unknown>;
    };
    // The person may have switched accounts while this was in the air. Their
    // new account's page must not be replaced by the old one's.
    if (owner !== id) return;

    const data = body.data && typeof body.data === 'object' ? body.data : {};
    const first = Object.keys(data).length === 0;
    // An empty page means two different things. On a device that has never
    // kept anyone, the page on screen is the one this person made, and it
    // becomes their first copy. On a device already holding someone else, an
    // empty page is a new account and starts from the beginning instead of
    // inheriting the last person's writing.
    const inherited = Object.keys(books).some((known) => known !== id);

    // Applying a page is this module's own writing, not a change to send back.
    applying = true;
    try {
      if (!first) {
        const page: Partial<AppState> = {};
        for (const key of KEPT_KEYS) {
          if (key in data) (page as Record<string, unknown>)[key] = data[key];
        }
        useApp.setState(page);
      } else if (inherited) {
        useApp.getState().resetAll();
      }
      adopt(id);
    } finally {
      applying = false;
    }

    note(id, { dirty: first, at: body.keptAt ?? null });
    useCloud.setState({
      status: 'kept',
      at: body.keptAt ?? null,
      rev: body.rev ?? 0,
      error: null,
    });

    // A new account gets its first copy at once, so the shelf is real from the
    // first minute rather than only after the next change.
    if (first) {
      version += 1;
      schedule();
    }
  } catch {
    useCloud.setState({
      status: 'offline',
      error: 'The service could not be reached. Everything is still on this phone.',
    });
  }
}

/** Put the page down on the service. */
async function flush(id: string, pass: string, page: Snapshot) {
  if (busy) return;
  busy = true;
  const startedAt = version;
  if (owner === id) useCloud.setState({ status: 'keeping', error: null });

  try {
    const res = await fetch(`${apiBase()}/api/content`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${pass}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ data: page }),
    });
    if (!res.ok) throw new Error(`the service answered ${res.status}`);

    const body = (await res.json()) as { rev?: number; keptAt?: string };
    // Something was written while this copy was travelling. It is already
    // scheduled; the note stays dirty until that one lands too.
    const behind = version !== startedAt;
    note(id, { dirty: behind, at: body.keptAt ?? new Date().toISOString() });
    if (owner === id) {
      useCloud.setState({
        status: 'kept',
        at: body.keptAt ?? null,
        rev: body.rev ?? 0,
        error: null,
      });
    }
    if (behind && owner === id) schedule(400);
  } catch {
    note(id, { dirty: true });
    if (owner === id) {
      useCloud.setState({
        status: 'offline',
        error: 'The service could not be reached. Everything is still on this phone.',
      });
    }
  } finally {
    busy = false;
  }
}

function schedule(ms = KEEP_AFTER_MS) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    if (!owner || !shelfKey) return;
    void flush(owner, shelfKey, snapshot());
  }, ms);
}

async function begin(id: string, pass: string) {
  await loadBooks();
  if (owner === id && shelfKey === pass) return;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }

  owner = id;
  shelfKey = pass;
  version = 0;

  // Writing that never reached the service goes first. Reading over it would
  // replace the page with an older one and quietly lose the last few minutes.
  const book = books[id];
  if (book?.dirty) {
    useCloud.setState({ status: 'keeping', at: book.at, rev: 0, error: null });
    await flush(id, pass, snapshot());
    return;
  }
  await pull(id, pass);
}

/**
 * Start keeping this device's writing on the service. Called once, from the
 * layout; from then on it follows whoever is signed in, including a switch.
 */
export function startCloud() {
  if (started) return;
  started = true;

  useApp.subscribe(() => {
    if (applying || !owner) return;
    version += 1;
    note(owner, { dirty: true });
    schedule();
  });

  useAuth.subscribe((state) => {
    const held = state.accounts.find((a) => a.account.id === state.activeId);
    if (!held) {
      owner = null;
      shelfKey = null;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      return;
    }
    void begin(held.account.id, held.token);
  });

  const state = useAuth.getState();
  const held = state.accounts.find((a) => a.account.id === state.activeId);
  if (held) void begin(held.account.id, held.token);
}
