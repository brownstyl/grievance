import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ApiError,
  AuthAccount,
  AuthConfig,
  AuthSession,
  Challenge,
  fetchConfig,
  forgotPassword,
  googleSignIn,
  resendCode,
  resetPassword,
  signIn,
  signUp,
  verifyCode,
} from '../auth/api';
import { renderGoogleButton } from '../auth/google';
import { adoptIdentity, useAuth } from '../auth/session';
import { APP_NAME, APP_TAGLINE } from '../config';
import { fonts, radius, space, useTheme, useViewport } from '../theme';
import { Backdrop } from './Backdrop';
import { LogoMark } from './Logo';
import { Button, Card, Field, Sheet, Tap, Text } from './primitives';

/**
 * The door.
 *
 * One screen, five rooms: signing in, making an account, proving a number,
 * being let back in, and choosing a new password. It is written as one file
 * because it is one conversation: the card keeps its place, the fields keep
 * their values, and only the question changes.
 */
type Step = 'signin' | 'signup' | 'verify' | 'forgot' | 'reset';

const DIALS: { code: string; country: string }[] = [
  { code: '+233', country: 'Ghana' },
  { code: '+234', country: 'Nigeria' },
  { code: '+254', country: 'Kenya' },
  { code: '+27', country: 'South Africa' },
  { code: '+1', country: 'United States' },
  { code: '+44', country: 'United Kingdom' },
  { code: '+353', country: 'Ireland' },
  { code: '+61', country: 'Australia' },
  { code: '+91', country: 'India' },
  { code: '+49', country: 'Germany' },
];

const emailLooks = (value: string) =>
  /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(value.trim());

export function AuthScreen({ canClose = false }: { canClose?: boolean }) {
  const { c, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide, gutter } = useViewport();

  const [step, setStep] = useState<Step>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [dial, setDial] = useState('+233');
  const [password, setPassword] = useState('');
  const [reveal, setReveal] = useState(false);
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [purpose, setPurpose] = useState<'signup' | 'login' | 'reset'>('signup');
  const [sentAt, setSentAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [pickingDial, setPickingDial] = useState(false);

  const notice = useAuth((s) => s.notice);
  const clearNotice = useAuth((s) => s.clearNotice);
  const adopt = useAuth((s) => s.adopt);
  const doneAsking = useAuth((s) => s.doneAsking);

  useEffect(() => {
    let alive = true;
    fetchConfig()
      .then((cfg) => {
        if (alive) setConfig(cfg);
      })
      .catch(() => {
        // The screen still works over email and phone; Google is the only part
        // that needs to know.
      });
    return () => {
      alive = false;
    };
  }, []);

  // The countdown on "send it again" only runs while there is something to
  // wait for.
  useEffect(() => {
    if (!challenge) return;
    // The clock starts now, not when the screen first mounted: without this
    // the first second of the countdown is the age of the whole page.
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [challenge]);

  const wait = challenge
    ? Math.max(0, Math.ceil((sentAt + challenge.cooldown * 1000 - now) / 1000))
    : 0;

  /** Every request goes through here, so no button can be pressed twice. */
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setBad(null);
    try {
      await work();
    } catch (err) {
      if (err instanceof ApiError) {
        const data = err.data as
          | { needsVerify?: boolean; challenge?: Challenge }
          | undefined;
        // Not a failure: the number was never proved, so prove it now.
        if (data?.needsVerify && data.challenge) {
          setChallenge(data.challenge);
          setSentAt(Date.now());
          setPurpose('login');
          setCode('');
          setStep('verify');
          return;
        }
        setError(err.message);
        setBad(err.field ?? null);
      } else {
        setError('Something went wrong. Try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const finish = (session: AuthSession) => {
    adoptIdentity(session.account);
    adopt(session);
    doneAsking();
  };

  const enter = (next: Step) => {
    setError(null);
    setBad(null);
    clearNotice();
    setStep(next);
  };

  const doSignIn = () =>
    run(async () => {
      if (!email.trim() || !password) {
        setError('Your email and password, first.');
        return;
      }
      finish(await signIn(email.trim(), password));
    });

  const doSignUp = () =>
    run(async () => {
      if (name.trim().length < 2) {
        setBad('name');
        setError('Tell us what to call you.');
        return;
      }
      if (!emailLooks(email)) {
        setBad('email');
        setError('That email address is not quite right.');
        return;
      }
      if (phone.replace(/\D/g, '').length < 7) {
        setBad('phone');
        setError('That number does not look complete.');
        return;
      }
      if (password.length < 8) {
        setBad('password');
        setError('Use at least eight characters.');
        return;
      }
      const res = await signUp({
        name: name.trim(),
        email: email.trim(),
        phone,
        dial,
        password,
      });
      setChallenge(res.challenge);
      setSentAt(Date.now());
      setPurpose('signup');
      setCode('');
      setStep('verify');
    });

  const doVerify = () =>
    run(async () => {
      if (!challenge) return;
      if (code.replace(/\D/g, '').length !== 6) {
        setBad('code');
        setError('Six digits, from the message.');
        return;
      }
      finish(await verifyCode(challenge.id, code));
    });

  const doResend = () =>
    run(async () => {
      if (!challenge) return;
      const fresh = await resendCode(challenge.id);
      setChallenge(fresh.challenge);
      setSentAt(Date.now());
      setCode('');
      setBad(null);
    });

  const doForgot = () =>
    run(async () => {
      if (!email.trim()) {
        setBad('identifier');
        setError('Your email or number, first.');
        return;
      }
      const res = await forgotPassword(email.trim());
      setChallenge(res.challenge);
      setSentAt(Date.now());
      setPurpose('reset');
      setCode('');
      setPassword('');
      setStep('reset');
    });

  const doReset = () =>
    run(async () => {
      if (!challenge) return;
      if (code.replace(/\D/g, '').length !== 6) {
        setBad('code');
        setError('Six digits, from the message.');
        return;
      }
      finish(await resetPassword(challenge.id, code, password));
    });

  const doGoogle = (credential: string) =>
    run(async () => {
      finish(await googleSignIn(credential));
    });

  const badField = (field: string) => (bad === field ? { borderColor: c.danger } : null);

  const showTabs = step === 'signin' || step === 'signup';
  const googleOffered = Platform.OS === 'web';

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Backdrop veil={0.66} />

      {canClose ? (
        <View
          style={{
            position: 'absolute',
            top: insets.top + 14,
            right: gutter,
            zIndex: 5,
          }}
        >
          <Tap
            onPress={doneAsking}
            accessibilityLabel="Close and go back to the app"
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: c.surface,
              borderWidth: 1,
              borderColor: c.hairline,
            }}
          >
            <Ionicons name="close" size={19} color={c.inkSoft} />
          </Tap>
        </View>
      ) : null}

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={{
            width: '100%',
            maxWidth: 1040,
            alignSelf: 'center',
            paddingHorizontal: gutter,
            paddingTop: space.xxl,
            paddingBottom: space.xxl + insets.bottom,
            flexDirection: isWide ? 'row' : 'column',
            alignItems: isWide ? 'center' : 'stretch',
            gap: isWide ? 64 : space.xl,
          }}
        >
          <Hero compact={!isWide} />

          <Card
            style={{
              width: isWide ? 452 : '100%',
              padding: 0,
              overflow: 'hidden',
            }}
          >
            {showTabs ? (
              <Tabs
                step={step as 'signin' | 'signup'}
                onChange={enter}
                // A returning person with accounts on the device is adding
                // one, not joining.
                labels={canClose ? ['Add account', 'Create account'] : ['Sign in', 'Create account']}
              />
            ) : null}

            <View style={{ padding: space.lg + 2, paddingTop: showTabs ? space.lg : space.xl, gap: 14 }}>
              {notice ? (
                <View
                  style={{
                    flexDirection: 'row',
                    gap: 9,
                    alignItems: 'flex-start',
                    backgroundColor: c.accentSoft,
                    borderRadius: radius.sm,
                    padding: 11,
                  }}
                >
                  <Ionicons name="moon-outline" size={15} color={c.accent} style={{ marginTop: 2 }} />
                  <Text variant="meta" style={{ flex: 1, color: c.accent }}>
                    {notice}
                  </Text>
                </View>
              ) : null}

              {step === 'signin' ? (
                <>
                  <View style={{ gap: 5 }}>
                    <Text style={{ fontFamily: fonts.display, fontSize: 23, lineHeight: 30, color: c.ink }}>
                      Welcome back.
                    </Text>
                    <Text variant="meta">Your circles are where you left them.</Text>
                  </View>

                  <Field
                    label="Email or phone"
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@mail.com"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="username"
                    keyboardType="email-address"
                    returnKeyType="next"
                    style={badField('identifier') ?? badField('email')}
                  />

                  <View>
                    <Field
                      label="Password"
                      value={password}
                      onChangeText={setPassword}
                      placeholder="The one you chose"
                      secureTextEntry={!reveal}
                      autoCapitalize="none"
                      autoComplete="current-password"
                      returnKeyType="go"
                      onSubmitEditing={doSignIn}
                      style={[{ paddingRight: 46 }, badField('password')]}
                    />
                    <Pressable
                      onPress={() => setReveal((v) => !v)}
                      accessibilityRole="button"
                      accessibilityLabel={reveal ? 'Hide password' : 'Show password'}
                      style={{ position: 'absolute', right: 8, top: 24, width: 34, height: 34, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Ionicons
                        name={reveal ? 'eye-off-outline' : 'eye-outline'}
                        size={18}
                        color={c.muted}
                      />
                    </Pressable>
                  </View>

                  <View style={{ alignItems: 'flex-end', marginTop: -4 }}>
                    <Tap onPress={() => enter('forgot')} accessibilityLabel="Forgot your password">
                      <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.accent }}>
                        Forgot your password?
                      </Text>
                    </Tap>
                  </View>

                  <Problem message={error} />

                  <Button label="Sign in" onPress={doSignIn} full loading={busy} />

                  {googleOffered ? (
                    <GoogleArea
                      config={config}
                      busy={busy}
                      onCredential={doGoogle}
                      onMissing={() =>
                        setError('Google sign in is not switched on for this build yet.')
                      }
                    />
                  ) : null}

                  <Foot
                    lead="New here?"
                    action="Create an account"
                    onPress={() => enter('signup')}
                  />
                </>
              ) : null}

              {step === 'signup' ? (
                <>
                  <View style={{ gap: 5 }}>
                    <Text style={{ fontFamily: fonts.display, fontSize: 23, lineHeight: 30, color: c.ink }}>
                      Make a place here.
                    </Text>
                    <Text variant="meta">One account, one number. It takes a minute.</Text>
                  </View>

                  <Field
                    label="Your name"
                    value={name}
                    onChangeText={setName}
                    placeholder="How people here will know you"
                    autoCapitalize="words"
                    autoComplete="name"
                    returnKeyType="next"
                    style={badField('name')}
                  />

                  <Field
                    label="Email"
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@mail.com"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    keyboardType="email-address"
                    returnKeyType="next"
                    style={badField('email')}
                  />

                  <View style={{ gap: 6 }}>
                    <RNText style={{ fontFamily: fonts.medium, fontSize: 12.5, color: c.muted }}>
                      Phone
                    </RNText>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Tap
                        onPress={() => setPickingDial(true)}
                        accessibilityLabel={`Country code, ${dial}. Change it`}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          paddingHorizontal: 11,
                          borderRadius: radius.sm,
                          borderWidth: 1,
                          borderColor: c.hairline,
                          backgroundColor: c.surfaceAlt,
                          minHeight: 46,
                        }}
                      >
                        <RNText
                          style={{ fontFamily: fonts.medium, fontSize: 14.5, color: c.ink }}
                        >
                          {dial}
                        </RNText>
                        <Ionicons name="chevron-down" size={13} color={c.muted} />
                      </Tap>
                      <View style={{ flex: 1 }}>
                        <Field
                          value={phone}
                          onChangeText={setPhone}
                          placeholder="55 123 4567"
                          keyboardType="phone-pad"
                          autoComplete="tel"
                          textContentType="telephoneNumber"
                          returnKeyType="next"
                          style={badField('phone')}
                        />
                      </View>
                    </View>
                  </View>

                  <View>
                    <Field
                      label="Password"
                      value={password}
                      onChangeText={setPassword}
                      placeholder="Eight characters or more"
                      secureTextEntry={!reveal}
                      autoCapitalize="none"
                      autoComplete="new-password"
                      returnKeyType="go"
                      onSubmitEditing={doSignUp}
                      style={[{ paddingRight: 46 }, badField('password')]}
                    />
                    <Pressable
                      onPress={() => setReveal((v) => !v)}
                      accessibilityRole="button"
                      accessibilityLabel={reveal ? 'Hide password' : 'Show password'}
                      style={{ position: 'absolute', right: 8, top: 24, width: 34, height: 34, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Ionicons
                        name={reveal ? 'eye-off-outline' : 'eye-outline'}
                        size={18}
                        color={c.muted}
                      />
                    </Pressable>
                    <Text variant="meta" style={{ fontSize: 11.5, marginTop: 6 }}>
                      Letters and numbers. Nobody here can see it.
                    </Text>
                  </View>

                  <Problem message={error} />

                  <Button label="Create account" onPress={doSignUp} full loading={busy} />

                  <Text variant="meta" style={{ fontSize: 11.5, textAlign: 'center' }}>
                    We will text a six digit code to confirm the number. It is never
                    shown on your profile.
                  </Text>

                  {googleOffered ? (
                    <GoogleArea
                      config={config}
                      busy={busy}
                      onCredential={doGoogle}
                      onMissing={() =>
                        setError('Google sign in is not switched on for this build yet.')
                      }
                    />
                  ) : null}

                  <Foot
                    lead="Already here?"
                    action="Sign in"
                    onPress={() => enter('signin')}
                  />
                </>
              ) : null}

              {step === 'verify' ? (
                <>
                  <Back
                    label={purpose === 'signup' ? 'Change your details' : 'Use another account'}
                    onPress={() => enter(purpose === 'signup' ? 'signup' : 'signin')}
                  />
                  <View style={{ gap: 6 }}>
                    <Text variant="caps" style={{ color: c.ember }}>
                      One more step
                    </Text>
                    <Text style={{ fontFamily: fonts.display, fontSize: 24, lineHeight: 31, color: c.ink }}>
                      Check your phone.
                    </Text>
                    <Text variant="body" style={{ fontSize: 14.5 }}>
                      Six digits are on their way to {challenge?.phone ?? 'your number'}. They
                      last ten minutes.
                    </Text>
                  </View>

                  <CodeField value={code} onChange={setCode} onDone={doVerify} invalid={bad === 'code'} />

                  {challenge?.devCode ? (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 10,
                        backgroundColor: c.surfaceAlt,
                        borderWidth: 1,
                        borderColor: c.hairline,
                        borderRadius: radius.sm,
                        padding: 11,
                      }}
                    >
                      <Ionicons name="information-circle-outline" size={17} color={c.muted} />
                      <View style={{ flex: 1 }}>
                        <Text variant="meta" style={{ fontSize: 11.5 }}>
                          No SMS line is connected yet, so the code is here instead.
                        </Text>
                      </View>
                      <Tap
                        onPress={() => setCode(challenge.devCode ?? '')}
                        accessibilityLabel="Fill in the code"
                      >
                        <Text
                          style={{
                            fontFamily: fonts.semibold,
                            fontSize: 15,
                            letterSpacing: 2,
                            color: c.accent,
                          }}
                        >
                          {challenge.devCode}
                        </Text>
                      </Tap>
                    </View>
                  ) : null}

                  {challenge?.delivery === 'failed' ? (
                    <Text variant="meta" style={{ color: c.danger }}>
                      The message did not go out. Try sending it again.
                    </Text>
                  ) : null}

                  <Problem message={error} />

                  <Button label="Verify and sign in" onPress={doVerify} full loading={busy} />

                  <View style={{ alignItems: 'center' }}>
                    {wait > 0 ? (
                      <Text variant="meta" style={{ fontSize: 12 }}>
                        Send it again in {wait}s
                      </Text>
                    ) : (
                      <Tap onPress={doResend} accessibilityLabel="Send the code again">
                        <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.accent }}>
                          Send it again
                        </Text>
                      </Tap>
                    )}
                  </View>
                </>
              ) : null}

              {step === 'forgot' ? (
                <>
                  <Back label="Back to signing in" onPress={() => enter('signin')} />
                  <View style={{ gap: 6 }}>
                    <Text style={{ fontFamily: fonts.display, fontSize: 24, lineHeight: 31, color: c.ink }}>
                      Let us get you back in.
                    </Text>
                    <Text variant="body" style={{ fontSize: 14.5 }}>
                      Put the email or number on your account. We will text six digits to the
                      number we already have, so nobody can send you somewhere else.
                    </Text>
                  </View>

                  <Field
                    label="Email or phone"
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@mail.com"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="username"
                    keyboardType="email-address"
                    returnKeyType="go"
                    onSubmitEditing={doForgot}
                    style={badField('identifier') ?? badField('email')}
                  />

                  <Problem message={error} />

                  <Button label="Send me a code" onPress={doForgot} full loading={busy} />
                </>
              ) : null}

              {step === 'reset' ? (
                <>
                  <Back label="Use another account" onPress={() => enter('signin')} />
                  <View style={{ gap: 6 }}>
                    <Text variant="caps" style={{ color: c.ember }}>
                      Almost there
                    </Text>
                    <Text style={{ fontFamily: fonts.display, fontSize: 24, lineHeight: 31, color: c.ink }}>
                      Choose a new password.
                    </Text>
                    <Text variant="body" style={{ fontSize: 14.5 }}>
                      Six digits went to {challenge?.phone ?? 'your number'}.
                    </Text>
                  </View>

                  <CodeField value={code} onChange={setCode} invalid={bad === 'code'} />

                  {challenge?.devCode ? (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 10,
                        backgroundColor: c.surfaceAlt,
                        borderWidth: 1,
                        borderColor: c.hairline,
                        borderRadius: radius.sm,
                        padding: 11,
                      }}
                    >
                      <Ionicons name="information-circle-outline" size={17} color={c.muted} />
                      <Text variant="meta" style={{ flex: 1, fontSize: 11.5 }}>
                        No SMS line is connected yet, so the code is here instead.
                      </Text>
                      <Tap
                        onPress={() => setCode(challenge.devCode ?? '')}
                        accessibilityLabel="Fill in the code"
                      >
                        <Text
                          style={{
                            fontFamily: fonts.semibold,
                            fontSize: 15,
                            letterSpacing: 2,
                            color: c.accent,
                          }}
                        >
                          {challenge.devCode}
                        </Text>
                      </Tap>
                    </View>
                  ) : null}

                  <Field
                    label="New password"
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Eight characters or more"
                    secureTextEntry={!reveal}
                    autoCapitalize="none"
                    autoComplete="new-password"
                    returnKeyType="go"
                    onSubmitEditing={doReset}
                    style={badField('password')}
                  />

                  <Problem message={error} />

                  <Button label="Save and sign in" onPress={doReset} full loading={busy} />
                  <Text variant="meta" style={{ fontSize: 11.5, textAlign: 'center' }}>
                    A new password signs out every other device, in case someone else
                    had the old one.
                  </Text>
                </>
              ) : null}

              <Text
                variant="meta"
                center
                style={{ fontSize: 11, color: c.muted, marginTop: 2 }}
              >
                {config?.sessionDays
                  ? `Once you are in, this device stays signed in for ${config.sessionDays} days.`
                  : 'Once you are in, this device stays signed in.'}
              </Text>
            </View>
          </Card>
        </View>
      </ScrollView>

      <Sheet
        visible={pickingDial}
        onClose={() => setPickingDial(false)}
        title="Country code"
        subtitle="Where this number is registered."
      >
        <ScrollView style={{ maxHeight: 340 }}>
          {DIALS.map((d) => (
            <Tap
              key={d.code}
              onPress={() => {
                setDial(d.code);
                setPickingDial(false);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                paddingVertical: 13,
                borderBottomWidth: 1,
                borderBottomColor: c.hairline,
              }}
            >
              <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: c.ink, width: 62 }}>
                {d.code}
              </Text>
              <Text variant="meta" style={{ flex: 1 }}>
                {d.country}
              </Text>
              {d.code === dial ? (
                <Ionicons name="checkmark" size={17} color={c.accent} />
              ) : null}
            </Tap>
          ))}
        </ScrollView>
      </Sheet>
    </View>
  );
}

/** The left half on a laptop, the top of the page on a phone. */
function Hero({ compact }: { compact: boolean }) {
  const { c, dark } = useTheme();

  const facts = [
    { icon: 'finger-print-outline', text: 'One account, one number, one address.' },
    { icon: 'lock-closed-outline', text: 'Your number is never shown to anyone here.' },
    { icon: 'moon-outline', text: 'Sign in once on a phone and stay signed in.' },
  ];

  return (
    // On a phone the hero is measured by its own words. `flex: 0` would give
    // it a zero height and let the card sit on top of it.
    <View style={{ flex: compact ? undefined : 1, maxWidth: compact ? '100%' : 452 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
        <LogoMark size={compact ? 34 : 40} tone={dark ? 'onDark' : 'onPaper'} animated={false} />
        <View>
          <Text style={{ fontFamily: fonts.display, fontSize: compact ? 16 : 17.5, color: c.ink }}>
            {APP_NAME}
          </Text>
          <Text
            variant="caps"
            style={{ fontSize: 8, letterSpacing: 2.8, color: c.muted, marginTop: 1 }}
          >
            {APP_TAGLINE}
          </Text>
        </View>
      </View>

      <Text
        style={{
          fontFamily: fonts.display,
          fontSize: compact ? 29 : 43,
          lineHeight: compact ? 36 : 51,
          letterSpacing: -0.7,
          color: c.ink,
          marginTop: compact ? space.lg : space.xl,
        }}
      >
        You do not have to carry this alone.
      </Text>

      <Text
        variant="body"
        style={{
          color: c.inkSoft,
          marginTop: 11,
          maxWidth: 430,
          fontSize: compact ? 14.5 : 16,
          lineHeight: compact ? 23 : 27,
        }}
      >
        A quiet place to say the thing out loud, and to be met by people who know
        this particular grief.
      </Text>

      {!compact ? (
        <>
          <View
            style={{
              width: 46,
              height: 2,
              borderRadius: 2,
              backgroundColor: c.flame,
              opacity: 0.75,
              marginTop: space.xl,
              marginBottom: space.xl,
            }}
          />
          <View style={{ gap: 14 }}>
            {facts.map((f) => (
              <View key={f.text} style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
                <Ionicons name={f.icon as never} size={16} color={c.muted} />
                <Text variant="meta" style={{ color: c.inkSoft, fontSize: 13 }}>
                  {f.text}
                </Text>
              </View>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

function Tabs({
  step,
  onChange,
  labels,
}: {
  step: 'signin' | 'signup';
  onChange: (next: Step) => void;
  labels: [string, string];
}) {
  const { c } = useTheme();
  const items: { key: Step; label: string }[] = [
    { key: 'signin', label: labels[0] },
    { key: 'signup', label: labels[1] },
  ];

  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 22,
        paddingHorizontal: space.lg + 4,
        borderBottomWidth: 1,
        borderBottomColor: c.hairline,
      }}
    >
      {items.map((item) => {
        const active = step === item.key;
        return (
          <Tap
            key={item.key}
            onPress={() => onChange(item.key)}
            accessibilityLabel={item.label}
            style={{ paddingTop: 15, paddingBottom: 12, marginBottom: -1 }}
          >
            <RNText
              style={{
                fontFamily: active ? fonts.semibold : fonts.medium,
                fontSize: 13.5,
                letterSpacing: 0.1,
                color: active ? c.ink : c.muted,
              }}
            >
              {item.label}
            </RNText>
            <View
              style={{
                height: 2,
                borderRadius: 2,
                marginTop: 10,
                backgroundColor: active ? c.accent : 'transparent',
              }}
            />
          </Tap>
        );
      })}
    </View>
  );
}

/** Six digits, large, in the middle, with the phone's own autofill attached. */
function CodeField({
  value,
  onChange,
  onDone,
  invalid,
}: {
  value: string;
  onChange: (next: string) => void;
  onDone?: () => void;
  invalid?: boolean;
}) {
  const { c } = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={(next) => onChange(next.replace(/\D/g, '').slice(0, 6))}
      placeholder="000000"
      placeholderTextColor={c.hairlineStrong}
      keyboardType="number-pad"
      inputMode="numeric"
      autoComplete="one-time-code"
      textContentType="oneTimeCode"
      maxLength={6}
      autoFocus
      returnKeyType="done"
      onSubmitEditing={onDone}
      accessibilityLabel="Six digit code"
      style={{
        backgroundColor: c.surfaceAlt,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: invalid ? c.danger : c.hairline,
        paddingVertical: 13,
        paddingHorizontal: 12,
        textAlign: 'center',
        fontFamily: fonts.semibold,
        fontSize: 26,
        letterSpacing: 12,
        color: c.ink,
      }}
    />
  );
}

function Problem({ message }: { message: string | null }) {
  const { c } = useTheme();
  if (!message) return null;
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 8,
        alignItems: 'flex-start',
        borderLeftWidth: 2,
        borderLeftColor: c.danger,
        paddingLeft: 10,
        paddingVertical: 2,
      }}
    >
      <Text variant="meta" style={{ flex: 1, color: c.danger, fontSize: 12.5 }}>
        {message}
      </Text>
    </View>
  );
}

function Foot({
  lead,
  action,
  onPress,
}: {
  lead: string;
  action: string;
  onPress: () => void;
}) {
  const { c } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'center',
        flexWrap: 'wrap',
        gap: 5,
        marginTop: 2,
      }}
    >
      <Text variant="meta" style={{ fontSize: 12.5 }}>
        {lead}
      </Text>
      <Tap onPress={onPress} accessibilityLabel={action}>
        <Text style={{ fontFamily: fonts.medium, fontSize: 12.5, color: c.accent }}>
          {action}
        </Text>
      </Tap>
    </View>
  );
}

function Back({ label, onPress }: { label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Tap
      onPress={onPress}
      accessibilityLabel={label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start' }}
    >
      <Ionicons name="arrow-back" size={15} color={c.muted} />
      <Text variant="meta" style={{ fontSize: 12.5 }}>
        {label}
      </Text>
    </Tap>
  );
}

/**
 * Google's own button, drawn by Google, in the place a button would be. When
 * the deployment has no client id, the button still says what it would do, and
 * says plainly that it is not switched on.
 */
function GoogleArea({
  config,
  busy,
  onCredential,
  onMissing,
}: {
  config: AuthConfig | null;
  busy: boolean;
  onCredential: (credential: string) => void;
  onMissing: () => void;
}) {
  const { c } = useTheme();
  const holder = useRef<ComponentRef<typeof View> | null>(null);
  const [width, setWidth] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const node = holder.current as unknown as HTMLElement | null;
    if (!config?.googleReady || !node || width < 200 || busy) return;
    let cleanup: (() => void) | undefined;
    let alive = true;
    renderGoogleButton({
      holder: node,
      clientId: config.googleClientId,
      width,
      onCredential,
    })
      .then((stop) => {
        if (!alive) stop();
        else cleanup = stop;
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      cleanup?.();
    };
  }, [config?.googleReady, config?.googleClientId, width, busy, onCredential]);

  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 }}>
        <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: c.hairline }} />
        <Text variant="caps" style={{ color: c.muted }}>
          or
        </Text>
        <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: c.hairline }} />
      </View>
      {config?.googleReady && !failed ? (
        <View
          ref={holder}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={{ height: 44, justifyContent: 'center', alignItems: 'center' }}
        />
      ) : (
        <Button
          label="Continue with Google"
          icon="logo-google"
          variant="secondary"
          full
          onPress={onMissing}
          style={{ minHeight: 44 }}
        />
      )}
    </View>
  );
}

export default AuthScreen;
