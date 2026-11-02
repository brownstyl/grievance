import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { prettyPhone } from '../../src/auth/api';
import { useAuth } from '../../src/auth/session';
import { useCloud } from '../../src/cloud';
import { pickAvatar } from '../../src/media';
import { uploadMedia } from '../../src/net';
import { useApp, authorOf, followerCount } from '../../src/store';
import { MOODS, fonts, radius, space, useTheme, useViewport } from '../../src/theme';
import { formatDayYear, relativeTime } from '../../src/time';
import { CandleRow } from '../../src/ui/Candle';
import { FollowChip, followersLabel } from '../../src/ui/Follow';
import { PeopleSheet } from '../../src/ui/People';
import {
  Avatar,
  Button,
  Card,
  Divider,
  Field,
  Gutter,
  Page,
  Tap,
  Text,
  Toggle,
  Sheet,
} from '../../src/ui/primitives';

export default function MeScreen() {
  const { c, mood } = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide, gutter } = useViewport();

  const me = useApp((s) => s.me);
  const tribute = useApp((s) => s.tribute);
  const blocked = useApp((s) => s.blocked);
  const reported = useApp((s) => s.reported);
  const authors = useApp((s) => s.authors);
  const following = useApp((s) => s.following);
  const setMe = useApp((s) => s.setMe);
  const setMood = useApp((s) => s.setMood);
  const resetAll = useApp((s) => s.resetAll);

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(me.name);
  const [relation, setRelation] = useState(me.relation);
  const [bio, setBio] = useState(me.bio ?? '');
  const [confirming, setConfirming] = useState(false);
  const [people, setPeople] = useState<null | 'followers' | 'following'>(null);

  /** The face can change as often as the person does. */
  const changeAvatar = async () => {
    const uri = await pickAvatar();
    if (!uri) return;
    // The service keeps the face, so the next phone that opens this account
    // finds it instead of a letter.
    const kept = await uploadMedia(uri, 'image');
    setMe({ avatar: kept.url });
  };

  const exportData = async () => {
    const state = useApp.getState();
    const payload = {
      exportedAt: new Date().toISOString(),
      me: state.me,
      tribute: state.tribute,
      posts: state.posts,
      circles: state.circles,
      rituals: state.rituals,
      asks: state.asks,
    };
    try {
      await Share.share({ message: JSON.stringify(payload, null, 2) });
    } catch {
      // A cancelled share sheet is not an error.
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Page>
        <View style={{ paddingHorizontal: gutter, paddingTop: isWide ? space.xl : space.md }}>
          {/* Identity stays one block at every width: face, name, and how the
              person is posting. The controls move underneath on a phone, where
              there is no room to line them up beside the name. */}
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.lg }}>
            <Tap onPress={changeAvatar} accessibilityLabel="Change your profile photo">
              <View>
                <Avatar
                  name={me.name}
                  hue={me.hue}
                  anonymous={me.anonymous}
                  photo={me.avatar}
                  size={isWide ? 76 : 64}
                />
                <View
                  style={{
                    position: 'absolute',
                    right: -2,
                    bottom: -2,
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    backgroundColor: c.accent,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 2,
                    borderColor: c.bg,
                  }}
                >
                  <Ionicons name="camera-outline" size={11} color={c.onAccent} />
                </View>
              </View>
            </Tap>

            <View style={{ flex: 1, paddingTop: 2 }}>
              <Text
                variant="display"
                style={{ fontSize: isWide ? 30 : 26, lineHeight: isWide ? 36 : 32 }}
              >
                {me.name}
              </Text>
              <Text variant="body" style={{ marginTop: 1 }}>
                {me.relation}
              </Text>
              <Text variant="meta" style={{ marginTop: 4 }}>
                {me.anonymous ? 'You are posting as anonymous' : 'You are posting under your name'}
              </Text>
            </View>

            {isWide ? (
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                <Button
                  label="See your page"
                  icon="person-circle-outline"
                  variant="secondary"
                  size="sm"
                  onPress={() => router.push('/user/me')}
                />
                <Button
                  label="Edit profile"
                  icon="pencil-outline"
                  size="sm"
                  onPress={() => setEditing(true)}
                />
              </View>
            ) : null}
          </View>

          {/* Two numbers, set like a tally rather than a caption. */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              marginTop: space.lg,
              paddingTop: space.md,
              borderTopWidth: 1,
              borderTopColor: c.hairline,
            }}
          >
            <Tap
              onPress={() => setPeople('followers')}
              accessibilityLabel="Open your followers list"
              style={{ paddingVertical: 6, paddingRight: space.lg }}
            >
              <Text style={{ fontFamily: fonts.semibold, fontSize: 13.5, color: c.ink }}>
                {followersLabel(followerCount(authorOf(authors, 'me'), following))}
              </Text>
            </Tap>
            <View style={{ width: 1, height: 18, backgroundColor: c.hairline }} />
            <Tap
              onPress={() => setPeople('following')}
              accessibilityLabel="Open your following list"
              style={{ paddingVertical: 6, paddingLeft: space.lg }}
            >
              <Text style={{ fontFamily: fonts.semibold, fontSize: 13.5, color: c.ink }}>
                {following.length} following
              </Text>
            </Tap>
          </View>

          {isWide ? null : (
            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
              <Button
                label="See your page"
                icon="person-circle-outline"
                variant="secondary"
                grow
                onPress={() => router.push('/user/me')}
              />
              <Button label="Edit profile" icon="pencil-outline" grow onPress={() => setEditing(true)} />
            </View>
          )}
        </View>

        <Gutter style={{ paddingTop: space.xl, gap: space.md }}>
          <Tap onPress={() => router.push(`/tribute/${tribute.id}`)}>
            <View style={{ borderRadius: radius.lg, overflow: 'hidden' }}>
              <LinearGradient
                colors={[c.night, c.dusk]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{ padding: space.lg, gap: 10 }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <CandleRow scale={0.8} />
                  <View style={{ flex: 1 }} />
                  <Text
                    style={{
                      fontFamily: fonts.semibold,
                      fontSize: 10.5,
                      letterSpacing: 1.4,
                      color: 'rgba(242,233,222,0.7)',
                    }}
                  >
                    {tribute.candles} CANDLES
                  </Text>
                </View>
                <Text
                  style={{
                    fontFamily: fonts.display,
                    fontSize: 24,
                    color: c.onNight,
                  }}
                >
                  {tribute.childName}
                </Text>
                <Text style={{ fontFamily: fonts.body, fontSize: 12.5, color: 'rgba(242,233,222,0.72)' }}>
                  {formatDayYear(tribute.born)} to {formatDayYear(tribute.passed)}
                </Text>
                <Text
                  style={{
                    fontFamily: fonts.displayItalic,
                    fontSize: 15,
                    lineHeight: 22,
                    color: 'rgba(242,233,222,0.92)',
                    marginTop: 2,
                  }}
                >
                  {tribute.epithet}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                  <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.onNight }}>
                    Open {tribute.childName}’s page
                  </Text>
                  <Ionicons name="arrow-forward" size={14} color={c.onNight} />
                </View>
              </LinearGradient>
            </View>
          </Tap>

          <Card>
            <Text variant="caps" style={{ marginBottom: space.sm }}>
              People you follow
            </Text>
            {following.length === 0 ? (
              <Text variant="body" style={{ color: c.muted }}>
                No one yet. Follow someone from their post and their name gathers here,
                quietly, without telling them.
              </Text>
            ) : (
              <View style={{ gap: space.sm }}>
                {following.map((id) => {
                  const person = authorOf(authors, id);
                  return (
                    <Tap key={id} onPress={() => router.push(`/user/${id}`)}>
                      <View
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
                      >
                        <Avatar
                          name={person.name}
                          hue={person.hue}
                          anonymous={person.anonymous}
                          photo={person.avatar}
                          size={34}
                        />
                        <View style={{ flex: 1 }}>
                          <Text
                            numberOfLines={1}
                            style={{ fontFamily: fonts.medium, fontSize: 14, color: c.ink }}
                          >
                            {person.name}
                          </Text>
                          <Text variant="meta" numberOfLines={1}>
                            {person.relation ? `${person.relation} · ` : ''}
                            {followersLabel(followerCount(person, following))}
                          </Text>
                        </View>
                        <FollowChip authorId={id} size="sm" />
                      </View>
                    </Tap>
                  );
                })}
              </View>
            )}
          </Card>

          {/* The two doors a phone has no other way to reach. */}
          <Card padded={false} style={{ overflow: 'hidden' }}>
            <LinkRow
              icon="bookmark-outline"
              label="Saved posts"
              hint="what you kept for later"
              onPress={() => router.push('/saved')}
            />
            <Divider />
            <LinkRow
              icon="people-circle-outline"
              label="Everyone here"
              hint="the whole room, one row each"
              onPress={() => router.push('/people')}
            />
          </Card>

          <AccountCard />

          <Card>
            <Text variant="caps" style={{ marginBottom: space.sm }}>
              The room you sit in
            </Text>
            <View style={{ gap: 10 }}>
              {MOODS.map((m) => {
                const active = mood === m.key;
                return (
                  <Tap key={m.key} onPress={() => setMood(m.key)} accessibilityLabel={`Sit in ${m.name}`}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        minHeight: 58,
                        padding: 12,
                        borderRadius: radius.md,
                        borderWidth: active ? 1.5 : 1,
                        borderColor: active ? c.accent : c.hairline,
                        backgroundColor: active ? c.accentSoft : 'transparent',
                      }}
                    >
                      <View style={{ flexDirection: 'row', marginRight: 6 }}>
                        {m.swatch.map((swatch) => (
                          <View
                            key={swatch}
                            style={{
                              width: 20,
                              height: 20,
                              borderRadius: 10,
                              backgroundColor: swatch,
                              marginLeft: -7,
                              borderWidth: 2,
                              borderColor: c.surface,
                            }}
                          />
                        ))}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            fontFamily: fonts.semibold,
                            fontSize: 13.5,
                            color: c.ink,
                          }}
                        >
                          {m.name} · {m.label}
                        </Text>
                        <Text variant="meta">{m.hint}</Text>
                      </View>
                      <View
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 10,
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderWidth: active ? 6 : 1.5,
                          borderColor: active ? c.accent : c.hairlineStrong,
                        }}
                      />
                    </View>
                  </Tap>
                );
              })}
            </View>
            <Text variant="meta" style={{ marginTop: space.md }}>
              Until you choose, the room follows your system light and dark. Your
              choice stays on this device.
            </Text>
            {mood ? (
              <View style={{ marginTop: space.sm }}>
                <Button
                  label="Follow my system again"
                  variant="ghost"
                  size="sm"
                  onPress={() => setMood(null)}
                  full
                />
              </View>
            ) : null}
          </Card>

          <Card>
            <Text variant="caps" style={{ marginBottom: space.xs }}>
              How you show up
            </Text>
            <Toggle
              label="Post as anonymous"
              hint="Your name is replaced with “Someone here”. You can change this on any post."
              value={me.anonymous}
              onChange={(v) => setMe({ anonymous: v })}
            />
            <Divider />
            <Toggle
              label="Hide candle counts"
              hint="Some people find numbers on grief unsettling. Turn them off for yourself."
              value={me.hideCandleCounts}
              onChange={(v) => setMe({ hideCandleCounts: v })}
            />
            <Divider />
            <Toggle
              label="Let people write to me"
              hint="Otherwise only circles you joined can reach you."
              value={me.openToMessages}
              onChange={(v) => setMe({ openToMessages: v })}
            />
            <Divider />
            <Toggle
              label="Gentle reminders"
              hint="Only for the dates you added. Never marketing."
              value={me.reminders}
              onChange={(v) => setMe({ reminders: v })}
            />
          </Card>

          <Card tone="alt">
            <Text variant="caps" style={{ marginBottom: space.sm }}>
              Your data
            </Text>
            <Text variant="meta" style={{ marginBottom: space.md }}>
              Everything you write lives here. No ad networks, no data sales, no
              “anonymous analytics” that learns your child’s name.
            </Text>
            <View style={{ gap: 8 }}>
              <Button
                label="Export everything as JSON"
                variant="tonal"
                icon="download-outline"
                onPress={exportData}
                full
                size="sm"
              />
              <Button
                label="Delete everything"
                variant="ghost"
                icon="trash-outline"
                onPress={() => setConfirming(true)}
                full
                size="sm"
              />
            </View>
          </Card>

          <Card>
            <Text variant="caps" style={{ marginBottom: space.sm }}>
              Safety
            </Text>
            <Row icon="flag-outline" label="Posts you have reported" value={String(reported.length)} />
            <Divider />
            <Row icon="person-remove-outline" label="People you blocked" value={String(blocked.length)} />
            <Divider />
            <Tap onPress={() => router.push('/crisis')}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14 }}>
                <Ionicons name="heart-half-outline" size={18} color={c.accent} />
                <Text style={{ fontFamily: fonts.medium, fontSize: 14.5, color: c.accent, flex: 1 }}>
                  I’m not okay right now
                </Text>
                <Ionicons name="chevron-forward" size={15} color={c.accent} />
              </View>
            </Tap>
          </Card>

          <View style={{ alignItems: 'center', gap: 6, paddingTop: space.lg, paddingBottom: space.xl }}>
            <Text style={{ fontFamily: fonts.display, fontSize: 15, color: c.inkSoft }}>
              Still With Me
            </Text>
            <Text variant="caps" style={{ color: c.muted }}>
              Grief Keep · 0.1.0
            </Text>
            <Text variant="meta" center style={{ marginTop: space.sm, maxWidth: 320 }}>
              This is not a substitute for professional care. In the US you can call
              or text 988 at any hour, for free.
            </Text>
          </View>
        </Gutter>
      </Page>

      <Sheet visible={editing} onClose={() => setEditing(false)} title="How you appear">
        <View style={{ gap: space.md }}>
          <Field label="Your name" value={name} onChangeText={setName} placeholder="Rachael" />
          <Field
            label="How you’re related"
            value={relation}
            onChangeText={setRelation}
            placeholder="Mia Rose’s mother"
          />
          <Button
            label={me.avatar ? 'Change photo' : 'Add a photo'}
            variant="tonal"
            icon="camera-outline"
            onPress={changeAvatar}
            full
            size="sm"
          />
          <Field
            label="A line about you"
            value={bio}
            onChangeText={setBio}
            placeholder="Learning to carry it, one day at a time"
          />
          <Button
            label="Save"
            full
            onPress={() => {
              if (name.trim()) {
                setMe({
                  name: name.trim(),
                  relation: relation.trim(),
                  bio: bio.trim() || undefined,
                });
              }
              setEditing(false);
            }}
          />
          <Text variant="meta">
            Nothing is verified here. You can be anyone, including someone who is not
            ready to be known.
          </Text>
        </View>
      </Sheet>

      <Sheet visible={confirming} onClose={() => setConfirming(false)} title="Delete everything?">
        <Text variant="body" style={{ marginBottom: space.lg }}>
          Your posts, your circles, your dates and {tribute.childName}’s page will be
          gone from this device. There is no undo.
        </Text>
        <View style={{ gap: 8 }}>
          <Button
            label="Yes, delete all of it"
            variant="danger"
            full
            onPress={() => {
              resetAll();
              setConfirming(false);
            }}
          />
          <Button label="Keep it" variant="ghost" full onPress={() => setConfirming(false)} />
        </View>
      </Sheet>

      <PeopleSheet
        visible={people !== null}
        onClose={() => setPeople(null)}
        personId={people ? 'me' : null}
        startTab={people ?? 'followers'}
      />
    </View>
  );
}

function Row({ icon, label, value }: { icon: string; label: string; value: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13 }}>
      <Ionicons name={icon as never} size={17} color={c.muted} />
      <Text style={{ fontFamily: fonts.body, fontSize: 14.5, color: c.inkSoft, flex: 1 }}>
        {label}
      </Text>
      <Text variant="meta">{value}</Text>
    </View>
  );
}

function LinkRow({
  icon,
  label,
  hint,
  onPress,
}: {
  icon: string;
  label: string;
  hint: string;
  onPress: () => void;
}) {
  const { c } = useTheme();
  return (
    <Tap onPress={onPress} accessibilityLabel={label}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 11,
          paddingVertical: 13,
          paddingHorizontal: space.lg + 2,
        }}
      >
        <Ionicons name={icon as never} size={18} color={c.accent} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.ink }}>{label}</Text>
          <Text variant="meta">{hint}</Text>
        </View>
        <Ionicons name="chevron-forward" size={15} color={c.muted} />
      </View>
    </Tap>
  );
}

/**
 * Who this device is signed in as, and the two ways out.
 *
 * Every account listed here already holds its own key, so switching is a tap
 * and nothing is typed. Logging out is the only thing that makes the door come
 * back, which is how it should be: a phone that was signed in yesterday is
 * still signed in today.
 */
function AccountCard() {
  const { c } = useTheme();
  const accounts = useAuth((s) => s.accounts);
  const activeId = useAuth((s) => s.activeId);
  const switchTo = useAuth((s) => s.switchTo);
  const signOut = useAuth((s) => s.signOut);
  const ask = useAuth((s) => s.ask);

  const [switching, setSwitching] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const active = accounts.find((a) => a.account.id === activeId);
  if (!active) return null;

  const { account } = active;
  // The face this person chose on their profile, when there is one. The door's
  // account record only knows the face it was opened with.
  const profileAvatar = useApp((s) => s.me.avatar) ?? account.avatar;
  const address = account.phone
    ? prettyPhone(account.phone)
    : (account.email ?? 'Signed in with Google');
  const next = accounts.find((a) => a.account.id !== account.id);

  return (
    <Card>
      <Text variant="caps" style={{ marginBottom: space.md }}>
        Account
      </Text>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
        <Avatar name={account.name} hue={account.hue} photo={profileAvatar} size={40} />
        <View style={{ flex: 1 }}>
          <Text
            numberOfLines={1}
            style={{ fontFamily: fonts.medium, fontSize: 15, color: c.ink }}
          >
            {account.name}
          </Text>
          <Text variant="meta" numberOfLines={1}>
            {address}
          </Text>
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
        {account.phoneVerified && account.phone ? (
          <Mark icon="shield-checkmark-outline" label="Number verified" />
        ) : null}
        {account.google ? <Mark icon="logo-google" label="Google" /> : null}
        {account.hasPassword ? <Mark icon="key-outline" label="Password set" /> : null}
      </View>

      <KeptLine />

      <View style={{ flexDirection: 'row', gap: 8, marginTop: space.lg }}>
        <Button
          label="Switch account"
          variant="secondary"
          icon="people-outline"
          size="sm"
          grow
          onPress={() => setSwitching(true)}
        />
        <Button
          label="Log out"
          variant="ghost"
          icon="exit-outline"
          size="sm"
          grow
          onPress={() => setLeaving(true)}
        />
      </View>

      <Sheet
        visible={switching}
        onClose={() => setSwitching(false)}
        title="Switch account"
        subtitle="Anyone already on this device opens with one tap. Nothing to type."
      >
        <View style={{ gap: 8, marginBottom: space.md }}>
          {accounts.map((held) => {
            const here = held.account.id === account.id;
            return (
              <Tap
                key={held.account.id}
                accessibilityLabel={`Carry on as ${held.account.name}`}
                onPress={() => {
                  switchTo(held.account.id);
                  setSwitching(false);
                }}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    padding: 10,
                    borderRadius: radius.md,
                    borderWidth: here ? 1.5 : 1,
                    borderColor: here ? c.accent : c.hairline,
                    backgroundColor: here ? c.accentSoft : 'transparent',
                  }}
                >
                  <Avatar
                    name={held.account.name}
                    hue={held.account.hue}
                    photo={here ? profileAvatar : held.account.avatar}
                    size={36}
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      numberOfLines={1}
                      style={{ fontFamily: fonts.medium, fontSize: 14.5, color: c.ink }}
                    >
                      {held.account.name}
                    </Text>
                    <Text variant="meta" numberOfLines={1}>
                      {held.account.phone ? prettyPhone(held.account.phone) : (held.account.email ?? 'Google')}
                    </Text>
                  </View>
                  {here ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Ionicons name="checkmark-circle" size={16} color={c.accent} />
                      <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: c.accent }}>
                        Here now
                      </Text>
                    </View>
                  ) : null}
                </View>
              </Tap>
            );
          })}
        </View>
        <Button
          label="Add another account"
          variant="tonal"
          icon="add"
          full
          onPress={() => {
            setSwitching(false);
            ask();
          }}
        />
      </Sheet>

      <Sheet visible={leaving} onClose={() => setLeaving(false)} title="Log out?">
        <Text variant="body" style={{ marginBottom: space.lg }}>
          {next
            ? `You will be signed out of ${account.name} on this device. The app will carry on as ${next.account.name}.`
            : `You will be signed out of ${account.name} on this device. Your posts stay here, and you can sign in again with your number or Google.`}
        </Text>
        <View style={{ gap: 8 }}>
          <Button
            label="Log out"
            variant="danger"
            full
            onPress={() => {
              setLeaving(false);
              signOut();
            }}
          />
          <Button label="Stay signed in" variant="ghost" full onPress={() => setLeaving(false)} />
        </View>
      </Sheet>
    </Card>
  );
}

/**
 * What the service is holding for this person right now.
 *
 * The phone already keeps a copy, so this is not a warning about losing
 * anything. It is the quiet answer to the question a person asks after their
 * first post: is this only on my phone? The counts are what they made, not
 * what the starting stories contain.
 */
function KeptLine() {
  const { c } = useTheme();
  const status = useCloud((s) => s.status);
  const at = useCloud((s) => s.at);
  const posts = useApp((s) => s.posts);
  const avatar = useApp((s) => s.me.avatar);

  const mine = posts.filter((p) => p.authorId === 'me' || p.authorId === 'me-anon');
  const comments = posts.reduce(
    (n, p) =>
      n +
      p.comments.filter((cm) => cm.authorId === 'me' || cm.authorId === 'me-anon').length,
    0,
  );
  const photos =
    mine.reduce((n, p) => n + (p.media?.filter((m) => m.kind === 'image').length ?? 0), 0) +
    (avatar ? 1 : 0);

  const counts = `${say(mine.length, 'post')}, ${say(comments, 'comment')}, ${say(photos, 'photo')}`;
  const kept = status === 'kept';
  const working = status === 'keeping' || status === 'reading';
  const icon = kept
    ? 'cloud-done-outline'
    : working
      ? 'cloud-upload-outline'
      : 'phone-portrait-outline';
  const title = kept
    ? 'Kept on the service'
    : working
      ? 'Keeping your things'
      : status === 'offline'
        ? 'Safe on this phone'
        : 'On this phone';

  const line = kept
    ? `${counts}.${at ? ` Last kept ${relativeTime(at)}.` : ''}`
    : working
      ? 'A moment, then it is written down.'
      : status === 'offline'
        ? 'The service is out of reach, so this stays on this phone until it returns. Nothing is lost.'
        : counts;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 9,
        marginTop: space.md,
        padding: 10,
        borderRadius: radius.md,
        backgroundColor: c.surfaceAlt,
        borderWidth: 1,
        borderColor: c.hairline,
      }}
    >
      <Ionicons name={icon as never} size={16} color={kept ? c.accent : c.muted} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: fonts.medium, fontSize: 12.5, color: c.ink }}>{title}</Text>
        <Text variant="meta" style={{ marginTop: 1 }}>
          {line}
        </Text>
      </View>
    </View>
  );
}

function say(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

/** A small quiet proof: what this account has actually confirmed. */
function Mark({ icon, label }: { icon: string; label: string }) {
  const { c } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingVertical: 4,
        paddingHorizontal: 9,
        borderRadius: radius.pill,
        backgroundColor: c.surfaceAlt,
        borderWidth: 1,
        borderColor: c.hairline,
      }}
    >
      <Ionicons name={icon as never} size={12} color={c.accent} />
      <Text style={{ fontFamily: fonts.medium, fontSize: 11.5, color: c.inkSoft }}>
        {label}
      </Text>
    </View>
  );
}
