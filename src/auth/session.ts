/**
 * Who is signed in on this device, and staying that way.
 *
 * The device can hold more than one account at once, the way a phone holds more
 * than one profile: each has its own token, and switching between them is one
 * tap with nothing to type. Signing in is only needed when there is no token
 * for that person yet.
 *
 * Everything here is per device. A token is a door key, not a password, and it
 * is kept in the same local storage the rest of the app uses.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { useApp } from '../store';
import {
  ApiError,
  AuthAccount,
  AuthSession,
  leaveDevice,
  whoAmI,
} from './api';
import { setLiveToken } from './token';

const STORAGE_KEY = 'still-with-me-auth-v1';

/** One signed in person on this device. */
export type Held = {
  token: string;
  account: AuthAccount;
  expiresAt: string;
  /** When this account was last the active one, so the list has an order. */
  at: string;
};

type AuthState = {
  hydrated: boolean;
  /** Every account this device can become without a password. */
  accounts: Held[];
  activeId: string | null;
  /** True while the door is open over a signed in app: adding an account. */
  asking: boolean;
  /** Set when a session was ended by the service rather than by the person. */
  notice: string | null;

  setHydrated: () => void;
  adopt: (session: AuthSession) => void;
  updateAccount: (account: AuthAccount) => void;
  switchTo: (id: string) => void;
  /** Drop a token that no longer works. No call to the service. */
  forget: (id: string) => void;
  signOut: (id?: string) => Promise<void>;
  ask: () => void;
  doneAsking: () => void;
  clearNotice: () => void;
  /** Ask the service who this token belongs to. 401 means the session ended. */
  revalidate: () => Promise<void>;
};

const stamp = () => new Date().toISOString();

export const useAuth = create<AuthState>()(
  persist(
    (set, get) => ({
      hydrated: false,
      accounts: [],
      activeId: null,
      asking: false,
      notice: null,

      setHydrated: () => set({ hydrated: true }),

      adopt: (session) => {
        const held: Held = {
          token: session.token,
          account: session.account,
          expiresAt: session.expiresAt,
          at: stamp(),
        };
        set((state) => ({
          // One account, one entry: signing in again replaces the older token
          // rather than leaving two doors to the same person.
          accounts: [held, ...state.accounts.filter((a) => a.account.id !== held.account.id)],
          activeId: held.account.id,
          asking: false,
          notice: null,
        }));
        setLiveToken(session.token);
      },

      updateAccount: (account) =>
        set((state) => ({
          accounts: state.accounts.map((a) =>
            a.account.id === account.id ? { ...a, account } : a,
          ),
        })),

      switchTo: (id) =>
        set((state) => {
          const chosen = state.accounts.find((a) => a.account.id === id);
          if (!chosen) return state;
          setLiveToken(chosen.token);
          return {
            activeId: id,
            accounts: state.accounts.map((a) =>
              a.account.id === id ? { ...a, at: stamp() } : a,
            ),
            notice: null,
          };
        }),

      forget: (id) =>
        set((state) => {
          const accounts = state.accounts.filter((a) => a.account.id !== id);
          const activeId =
            state.activeId === id ? (accounts[0]?.account.id ?? null) : state.activeId;
          if (state.activeId === id) {
            const next = accounts.find((a) => a.account.id === activeId);
            setLiveToken(next?.token ?? null);
          }
          return { accounts, activeId };
        }),

      signOut: async (id) => {
        const target = id ?? get().activeId;
        if (!target) return;
        const held = get().accounts.find((a) => a.account.id === target);
        if (held) {
          // Tell the service so the key is destroyed there too. If it cannot be
          // reached, the device still forgets it: leaving is never blocked.
          try {
            await leaveDevice(held.token);
          } catch {
            /* a key the service keeps is not a reason to stay signed in */
          }
        }
        get().forget(target);
      },

      ask: () => set({ asking: true }),
      doneAsking: () => set({ asking: false }),
      clearNotice: () => set({ notice: null }),

      revalidate: async () => {
        const { activeId, accounts } = get();
        if (!activeId) return;
        const held = accounts.find((a) => a.account.id === activeId);
        if (!held) return;

        if (held.expiresAt && new Date(held.expiresAt).getTime() < Date.now()) {
          get().forget(activeId);
          set({ notice: 'Your session expired. Sign in again.' });
          return;
        }

        try {
          const fresh = await whoAmI(held.token);
          get().updateAccount(fresh.account);
        } catch (err) {
          // Only the service saying "no" ends a session. A laptop asleep or a
          // phone off the wifi is not a reason to make anyone sign in.
          if (err instanceof ApiError && err.status === 401) {
            get().forget(activeId);
            set({ notice: 'That session has ended. Sign in again.' });
          }
        }
      },
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ hydrated: _h, setHydrated: _s, asking: _a, notice: _n, ...rest }) => rest,
      onRehydrateStorage: () => (state) => {
        state?.setHydrated();
        // The live copy is what the rest of the app sends on every request.
        const active = state?.accounts.find((a) => a.account.id === state.activeId);
        setLiveToken(active?.token ?? null);
      },
    },
  ),
);

/** The account the app is currently being used as, if any. */
export function activeHeld(state: Pick<AuthState, 'accounts' | 'activeId'> = useAuth.getState()) {
  if (!state.activeId) return null;
  return state.accounts.find((a) => a.account.id === state.activeId) ?? null;
}

export function useActiveHeld(): Held | null {
  const accounts = useAuth((s) => s.accounts);
  const activeId = useAuth((s) => s.activeId);
  if (!activeId) return null;
  return accounts.find((a) => a.account.id === activeId) ?? null;
}

/**
 * The app's own idea of who you are follows the account, so the name on a post
 * and the name on the account are never two different people.
 */
export function adoptIdentity(account: AuthAccount): void {
  const patch: Record<string, unknown> = { name: account.name };
  if (account.avatar) patch.avatar = account.avatar;
  useApp.getState().setMe(patch);
}
