// Imported by weight, not by package root: pulling the root imports every
// weight of both families (~10MB of TTF) into the bundle.
import { Fraunces_400Regular } from '@expo-google-fonts/fraunces/400Regular';
import { Fraunces_400Regular_Italic } from '@expo-google-fonts/fraunces/400Regular_Italic';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { adoptIdentity, useActiveHeld, useAuth } from '../src/auth/session';
import { startCloud } from '../src/cloud';
import { subscribe } from '../src/net';
import { useApp } from '../src/store';
import { useTheme } from '../src/theme';
import { AuthScreen } from '../src/ui/AuthScreen';
import { OpeningGate } from '../src/ui/Gate';

declare global {
  interface Window {
    /** Set by the layout so the phone check can tell JS ran at all. */
    __appMounted?: boolean;
  }
}

SplashScreen.preventAutoHideAsync().catch(() => {
  // The splash screen is already gone on web; failing here is harmless.
});

/**
 * The opening holds at least this long. Five seconds: enough to see the
 * colours make a pass, short enough that nobody sits waiting on a phone.
 */
const OPENING_MIN_MS = 5000;
/**
 * And it never outlasts this, even if the bundle is late. It has to sit above
 * the floor above, or the floor would be cut short on a slow connection.
 */
const OPENING_MAX_MS = 6500;

/**
 * The opening is measured from the moment the address was opened, not from the
 * moment the bundle happened to arrive. On a slow link those are seconds apart,
 * and the person has already been watching the light for that long.
 */
const sinceOpened = () => (typeof performance !== 'undefined' ? performance.now() : 0);

/**
 * A phone that reaches the opening and never leaves it needs a witness.
 *
 * Opened with ?diag=1, the app writes down what it knows: whether the store
 * hydrated, whether the fonts settled, whether the floor and the ceiling of
 * the opening fired. The phone check page at /__diag reads this back, so a
 * device that will not open can say why instead of only that it will not.
 */
function wantedDiag() {
  return (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    /[?&]diag=1/.test(window.location.search)
  );
}

export default function RootLayout() {
  const { c, dark } = useTheme();
  const [ready, setReady] = useState(() => useApp.persist.hasHydrated());
  const [minSpent, setMinSpent] = useState(false);
  const [tired, setTired] = useState(false);

  // Who this device is signed in as, read from storage before the door is
  // drawn: a returning person must never see the sign in fields again.
  const account = useActiveHeld();
  const asking = useAuth((s) => s.asking);
  const revalidate = useAuth((s) => s.revalidate);
  const [authReady, setAuthReady] = useState(() => useAuth.persist.hasHydrated());
  const signedIn = Boolean(account);
  const checked = useRef(false);
  // The back room has its own door and its own key. It is not part of the app
  // a person signs in to, so the gate below must not stand in front of it.
  const pathname = usePathname();
  const adminRoom = pathname === '/admin' || pathname.startsWith('/admin/');

  const [diag] = useState(wantedDiag);
  const facts = useRef<Record<string, unknown>>({});

  // On the web the six faces are declared in the document itself, already
  // subset and served from /fonts, so they are there before this file runs.
  // Loading them a second time through the bundle would only cost the phone
  // a megabyte it has no use for.
  const [fontsLoaded, fontError] = useFonts(
    Platform.OS === 'web'
      ? {}
      : {
          Fraunces_400Regular,
          Fraunces_400Regular_Italic,
          Fraunces_600SemiBold,
          Inter_400Regular,
          Inter_500Medium,
          Inter_600SemiBold,
        },
  );

  useEffect(() => {
    const unsubscribe = useApp.persist.onFinishHydration(() => setReady(true));
    if (useApp.persist.hasHydrated()) setReady(true);
    // Never hold the app hostage to storage.
    const timer = setTimeout(() => setReady(true), 1200);
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const unsubscribe = useAuth.persist.onFinishHydration(() => setAuthReady(true));
    if (useAuth.persist.hasHydrated()) setAuthReady(true);
    // Storage that never answers is not a reason to show nothing. The opening
    // is still on screen at this point, so this never flashes the door.
    const timer = setTimeout(() => setAuthReady(true), 2500);
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  // A key kept from last time is checked once, quietly. Only the service saying
  // no ends the session; a phone off the network keeps its door.
  useEffect(() => {
    if (!authReady || checked.current) return;
    checked.current = true;
    if (useAuth.getState().activeId) revalidate();
  }, [authReady, revalidate]);

  // From here on, what this person writes follows the account rather than the
  // browser it was written in. The module follows sign ins and switches itself.
  useEffect(() => {
    startCloud();
  }, []);

  // Shared community feed: sync posts and listen for real-time posts, comments, candles
  useEffect(() => {
    if (!ready) return;
    const me = useApp.getState().me;
    const meId = me.anonymous ? 'me-anon' : 'me';
    useApp.getState().syncPosts();
    const unsub = subscribe(meId, (evt) => {
      useApp.getState().applyPostEvent(evt);
    });
    return unsub;
  }, [ready]);

  // The name on a post and the name on the account are one person. This waits
  // for the app's own storage too, or a late load would put the old name back.
  const activeName = account?.account.name;
  const activeAvatar = account?.account.avatar;
  useEffect(() => {
    if (!authReady || !ready || !account) return;
    adoptIdentity(account.account);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, ready, account?.account.id, activeName, activeAvatar]);

  useEffect(() => {
    const t = setTimeout(() => setTired(true), Math.max(0, OPENING_MAX_MS - sinceOpened()));
    return () => clearTimeout(t);
  }, []);

  // A font that fails is not a reason to show nothing; the browser falls back.
  const appReady = (fontsLoaded || Boolean(fontError) || tired) && ready && authReady;
  // The opening belongs to the app. The panel is opened by someone who came
  // on purpose, with a key in their hand, and should not wait five seconds.
  const done = adminRoom ? appReady : appReady && minSpent;

  facts.current = {
    ready,
    authReady,
    signedIn,
    asking,
    fontsLoaded,
    fontError: fontError ? String(fontError).slice(0, 120) : null,
    minSpent,
    tired,
    appReady,
    done,
    openedFor: Math.round(sinceOpened()),
    // Whether the document still owns the opening, and whether it has let go.
    boot: typeof document !== 'undefined' ? Boolean(document.getElementById('boot')) : null,
    bootDone:
      typeof document !== 'undefined'
        ? Boolean(document.getElementById('boot')?.classList.contains('done'))
        : null,
  };

  useEffect(() => {
    if (!diag || typeof window === 'undefined') return;
    window.__appMounted = true;
    const t = window.setTimeout(() => {
      fetch('/__diag/report', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          at: new Date().toISOString(),
          tag: 'app',
          href: window.location.href,
          facts: facts.current,
        }),
      }).catch(() => {});
    }, 12000);
    return () => window.clearTimeout(t);
  }, [diag]);

  useEffect(() => {
    if (done) SplashScreen.hideAsync().catch(() => {});
  }, [done]);

  return (
    <SafeAreaProvider>
      {appReady ? (
        <>
          <StatusBar style={dark ? 'light' : 'dark'} />
          {adminRoom ? (
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: c.bg },
              }}
            >
              <Stack.Screen name="admin" />
            </Stack>
          ) : signedIn && !asking ? (
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: c.bg },
              }}
            >
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="compose" options={{ presentation: 'modal' }} />
              <Stack.Screen
                name="crisis"
                options={{ presentation: 'fullScreenModal', animation: 'fade' }}
              />
              <Stack.Screen name="user/[id]" options={{ presentation: 'modal' }} />
              <Stack.Screen name="dm/[id]" />
              <Stack.Screen name="sound/[id]" options={{ presentation: 'modal' }} />
              <Stack.Screen name="people" options={{ presentation: 'modal' }} />
              <Stack.Screen name="saved" options={{ presentation: 'modal' }} />
            </Stack>
          ) : (
            // Nobody is signed in, or someone is adding a second account.
            <AuthScreen canClose={asking && signedIn} />
          )}
        </>
      ) : (
        <View style={{ flex: 1, backgroundColor: c.bg }} />
      )}
      {/* The opening sits over the app until the app is ready to be looked at. */}
      <OpeningGate done={done} />
    </SafeAreaProvider>
  );
}
