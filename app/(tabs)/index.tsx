import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp, authorOf, followerCount } from '../../src/store';
import { fonts, radius, shadow, space, useTheme, useViewport } from '../../src/theme';
import { daysLabel, daysUntil, greeting } from '../../src/time';
import { INTENTS, type Intent } from '../../src/types';
import { CandleGlyph } from '../../src/ui/Candle';
import { followersLabel } from '../../src/ui/Follow';
import { Appear } from '../../src/ui/motion';
import { PostCard } from '../../src/ui/PostCard';
import {
  Avatar,
  Card,
  Divider,
  EmptyState,
  Gutter,
  IconTap,
  Page,
  PageHeader,
  Pill,
  SectionLabel,
  Tap,
  Text,
} from '../../src/ui/primitives';

const FILTERS: (Intent | 'all')[] = ['all', 'vent', 'sit', 'remember', 'advice', 'distraction'];

/** A date, set like a stamp: month above, day below. Never wraps. */
function DateStamp({ iso }: { iso: string }) {
  const { c } = useTheme();
  const d = new Date(iso);
  const month = d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();

  return (
    <View
      style={{
        width: 42,
        alignItems: 'center',
        paddingVertical: 5,
        borderRadius: radius.xs,
        backgroundColor: c.flameSoft,
        borderWidth: 1,
        borderColor: 'rgba(185,138,69,0.30)',
      }}
    >
      <Text
        style={{
          fontFamily: fonts.semibold,
          fontSize: 8.5,
          letterSpacing: 1,
          color: c.ember,
        }}
      >
        {month}
      </Text>
      <Text
        style={{
          fontFamily: fonts.display,
          fontSize: 17,
          lineHeight: 20,
          color: c.ember,
        }}
      >
        {d.getDate()}
      </Text>
    </View>
  );
}

export default function TodayScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide } = useViewport();

  const me = useApp((s) => s.me);
  const posts = useApp((s) => s.posts);
  const authors = useApp((s) => s.authors);
  const following = useApp((s) => s.following);
  const blocked = useApp((s) => s.blocked);
  const rituals = useApp((s) => s.rituals);
  const circles = useApp((s) => s.circles);
  const tribute = useApp((s) => s.tribute);

  const [filter, setFilter] = useState<Intent | 'all'>('all');
  // The writing button only appears once the composer above it has been
  // scrolled away, so it never sits on top of the first post's own controls.
  const [scrolledPastComposer, setScrolledPastComposer] = useState(false);

  // The people who have spoken here, in the order they last did. Their faces
  // sit across the top the way a real feed opens: someone to open, not a menu.
  const peopleToday = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    posts.forEach((p) => {
      const id = p.authorId === 'me-anon' ? 'me' : p.authorId;
      if (id === 'me' || seen.has(id) || blocked.includes(p.authorId)) return;
      seen.add(id);
      list.push(p.authorId);
    });
    return list;
  }, [posts, blocked]);

  const upcoming = useMemo(
    () =>
      rituals
        .filter((r) => daysUntil(r.date) >= 0)
        .sort((a, b) => daysUntil(a.date) - daysUntil(b.date)),
    [rituals],
  );

  const nextRitual = upcoming[0];
  const joined = circles.filter((x) => x.joined);

  const visible = posts.filter(
    (p) =>
      !p.hidden &&
      !blocked.includes(p.authorId) &&
      (filter === 'all' || p.intent === filter),
  );

  const showBanner = nextRitual && daysUntil(nextRitual.date) <= 45;

  const aside = (
    <View style={{ gap: 22 }}>
      <View>
        <SectionLabel>People here</SectionLabel>
        {peopleToday.slice(0, 5).map((id) => {
          const person = authorOf(authors, id);
          return (
            <Tap key={id} onPress={() => router.push(`/user/${id}`)}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 9,
                  paddingVertical: 7,
                }}
              >
                <Avatar
                  name={person.name}
                  hue={person.hue}
                  anonymous={person.anonymous}
                  photo={person.avatar}
                  size={30}
                />
                <View style={{ flex: 1 }}>
                  <Text
                    numberOfLines={1}
                    style={{ fontFamily: fonts.medium, fontSize: 12.5, color: c.ink }}
                  >
                    {person.name}
                  </Text>
                  <Text variant="meta" numberOfLines={1} style={{ fontSize: 10.5 }}>
                    {followersLabel(followerCount(person, following))}
                  </Text>
                </View>
              </View>
            </Tap>
          );
        })}
        <Tap onPress={() => router.push('/people')}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: c.accent, marginTop: 8 }}>
            See everyone here
          </Text>
        </Tap>
      </View>

      <View>
        <SectionLabel>Coming up</SectionLabel>
        {upcoming.slice(0, 3).map((ritual) => (
          <Tap key={ritual.id} onPress={() => router.push('/rituals')}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                paddingVertical: 9,
                borderBottomWidth: 1,
                borderBottomColor: c.hairline,
              }}
            >
              <DateStamp iso={ritual.date} />
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={2}
                  style={{ fontFamily: fonts.medium, fontSize: 12.5, color: c.ink }}
                >
                  {ritual.title}
                </Text>
                <Text variant="meta" style={{ fontSize: 10.5 }}>
                  {daysLabel(ritual.date)} · {ritual.candles} candles
                </Text>
              </View>
            </View>
          </Tap>
        ))}
        <Tap onPress={() => router.push('/rituals')}>
          <Text
            style={{
              fontFamily: fonts.medium,
              fontSize: 12,
              color: c.accent,
              marginTop: 10,
            }}
          >
            All the dates that matter
          </Text>
        </Tap>
      </View>

      <View>
        <SectionLabel>Your circles</SectionLabel>
        {joined.length === 0 ? (
          <Text variant="meta">
            You have not stepped into a room yet. Two people is enough for one.
          </Text>
        ) : (
          joined.slice(0, 4).map((circle) => (
            <Tap key={circle.id} onPress={() => router.push(`/chat/${circle.id}`)}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 9,
                  paddingVertical: 8,
                }}
              >
                <View
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: `hsl(${circle.hue}, 30%, 52%)`,
                  }}
                />
                <Text
                  numberOfLines={1}
                  style={{ fontFamily: fonts.medium, fontSize: 12.5, color: c.inkSoft, flex: 1 }}
                >
                  {circle.name}
                </Text>
                <Ionicons name="chevron-forward" size={13} color={c.muted} />
              </View>
            </Tap>
          ))
        )}
      </View>

      <Tap onPress={() => router.push(`/tribute/${tribute.id}`)}>
        <View
          style={{
            padding: 16,
            borderRadius: radius.md,
            backgroundColor: c.night,
            gap: 9,
            overflow: 'hidden',
          }}
        >
          <CandleGlyph lit scale={0.8} />
          <Text style={{ fontFamily: fonts.display, fontSize: 16, color: c.onNight }}>
            {tribute.childName}
          </Text>
          <Text
            style={{
              fontFamily: fonts.displayItalic,
              fontSize: 12.5,
              lineHeight: 19,
              color: 'rgba(239,235,226,0.72)',
            }}
          >
            {tribute.epithet}
          </Text>
        </View>
      </Tap>

      <Text variant="meta" style={{ fontSize: 10.5, lineHeight: 15 }}>
        Still With Me is not a substitute for professional care. 988, any hour, free.
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Page
        aside={aside}
        onScroll={(offset) => {
          const past = offset > 260;
          setScrolledPastComposer((was) => (was === past ? was : past));
        }}
        sticky={
          isWide || !scrolledPastComposer ? undefined : (
            <View
              pointerEvents="box-none"
              style={{
                position: 'absolute',
                right: 18,
                bottom: 16,
              }}
            >
              {/* A small round pencil rather than a wide pill: at this width a
                  labelled bar lies across the first card's name. It waits until
                  the composer is out of sight before it appears. */}
              <Tap onPress={() => router.push('/compose')} accessibilityLabel="Something to say">
                <View
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: 27,
                    backgroundColor: c.accent,
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: shadow.float,
                  }}
                >
                  <Ionicons name="pencil" size={22} color={c.onAccent} />
                </View>
              </Tap>
            </View>
          )
        }
      >
        <PageHeader
          eyebrow="Still with me"
          mark={!isWide}
          title={`${greeting()}, ${me.name}`}
          subtitle="Nobody here needs you to be further along than you are."
          right={
            <IconTap
              icon="heart-outline"
              label="I’m not okay right now"
              onPress={() => router.push('/crisis')}
            />
          }
        />

        {showBanner && nextRitual ? (
          <Gutter style={{ paddingBottom: space.lg }}>
            <Tap onPress={() => router.push('/rituals')}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.md,
                  paddingVertical: space.md,
                  paddingHorizontal: space.md,
                  borderRadius: radius.lg,
                  backgroundColor: c.flameSoft,
                  borderWidth: 1,
                  borderColor: c.hairline,
                }}
              >
                <CandleGlyph lit scale={0.9} />
                <View
                  style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: c.flame }}
                />
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontFamily: fonts.semibold,
                      fontSize: 10,
                      letterSpacing: 1.2,
                      color: c.ember,
                      marginBottom: 3,
                    }}
                  >
                    {daysLabel(nextRitual.date).toUpperCase()}
                  </Text>
                  <Text
                    numberOfLines={2}
                    style={{
                      fontFamily: fonts.medium,
                      fontSize: 14.5,
                      lineHeight: 20,
                      color: c.ink,
                    }}
                  >
                    {nextRitual.title}
                  </Text>
                  <Text variant="meta" style={{ marginTop: 2 }}>
                    {nextRitual.candles} candles lit for {nextRitual.childName}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={c.ember} />
              </View>
            </Tap>
          </Gutter>
        ) : null}

        {/* The faces across the top: people who have spoken here recently.
            On a phone the row runs past the edge, so it fades out instead of
            ending in half a name. */}
        <View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
              paddingHorizontal: isWide ? 32 : 18,
              gap: 14,
              paddingBottom: space.lg,
            }}
          >
          <Tap onPress={() => router.push('/user/me')} accessibilityLabel="Open your page">
            <View style={{ alignItems: 'center', gap: 6, width: 68 }}>
              <View
                style={{
                  padding: 2.5,
                  borderRadius: 999,
                  borderWidth: 2,
                  borderColor: c.hairlineStrong,
                }}
              >
                <View style={{ padding: 2, borderRadius: 999, backgroundColor: c.bg }}>
                  <View>
                    <Avatar
                      name={me.name}
                      hue={me.hue}
                      anonymous={me.anonymous}
                      photo={me.avatar}
                      size={54}
                    />
                    <View
                      style={{
                        position: 'absolute',
                        right: -1,
                        bottom: -1,
                        width: 20,
                        height: 20,
                        borderRadius: 10,
                        backgroundColor: c.accent,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderWidth: 2,
                        borderColor: c.bg,
                      }}
                    >
                      <Ionicons name="add" size={12} color={c.onAccent} />
                    </View>
                  </View>
                </View>
              </View>
              <Text
                numberOfLines={1}
                style={{ fontFamily: fonts.medium, fontSize: 10.5, color: c.inkSoft }}
              >
                Your page
              </Text>
            </View>
          </Tap>

          {peopleToday.map((id) => {
            const person = authorOf(authors, id);
            return (
              <Tap
                key={id}
                onPress={() => router.push(`/user/${id}`)}
                accessibilityLabel={`Open ${person.name}`}
              >
                <View style={{ alignItems: 'center', gap: 6, width: 68 }}>
                  <View
                    style={{
                      padding: 2.5,
                      borderRadius: 999,
                      borderWidth: 2,
                      borderColor: c.accentEdge,
                    }}
                  >
                    <View style={{ padding: 2, borderRadius: 999, backgroundColor: c.bg }}>
                      <Avatar
                        name={person.name}
                        hue={person.hue}
                        anonymous={person.anonymous}
                        photo={person.avatar}
                        size={54}
                      />
                    </View>
                  </View>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontFamily: fonts.medium,
                      fontSize: 10.5,
                      color: c.inkSoft,
                      maxWidth: 64,
                    }}
                  >
                    {person.name.split(' ')[0]}
                  </Text>
                </View>
              </Tap>
            );
          })}
        </ScrollView>
          {isWide ? null : (
            <LinearGradient
              pointerEvents="none"
              colors={['transparent', c.bg]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={{
                position: 'absolute',
                right: 0,
                top: 0,
                bottom: space.lg,
                width: 36,
              }}
            />
          )}
        </View>

        {/* The box every real feed opens with: say the thing. */}
        <Gutter style={{ paddingBottom: space.lg }}>
          <Card padded={false} style={{ overflow: 'hidden' }}>
            <Tap onPress={() => router.push('/compose')} accessibilityLabel="Write something">
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  padding: space.lg,
                }}
              >
                <Avatar
                  name={me.name}
                  hue={me.hue}
                  anonymous={me.anonymous}
                  photo={me.avatar}
                  size={40}
                />
                <View
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    paddingHorizontal: 14,
                    borderRadius: radius.pill,
                    backgroundColor: c.surfaceAlt,
                  }}
                >
                  <Text
                    style={{ fontFamily: fonts.body, fontSize: 13.5, color: c.muted }}
                  >
                    What do you need today, {me.name.split(' ')[0]}?
                  </Text>
                </View>
              </View>
            </Tap>
            <Divider />
            <View style={{ flexDirection: 'row', paddingHorizontal: 6, paddingVertical: 4 }}>
              {[
                { icon: 'image-outline', label: 'Photo' },
                { icon: 'musical-notes-outline', label: 'Song' },
                { icon: 'create-outline', label: 'Write' },
              ].map((action) => (
                <Tap
                  key={action.label}
                  onPress={() => router.push('/compose')}
                  style={{ flex: 1 }}
                  accessibilityLabel={action.label}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      paddingVertical: 9,
                    }}
                  >
                    <Ionicons
                      name={action.icon as never}
                      size={16}
                      color={c.accent}
                    />
                    <Text
                      style={{ fontFamily: fonts.medium, fontSize: 12, color: c.inkSoft }}
                    >
                      {action.label}
                    </Text>
                  </View>
                </Tap>
              ))}
            </View>
          </Card>
        </Gutter>

        {/* Filters wrap instead of scrolling: a pill cut in half at the edge
            reads as a bug, and there are only six of them. */}
        <Gutter style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: space.lg }}>
          {FILTERS.map((f) => (
            <Pill
              key={f}
              label={f === 'all' ? 'Everything' : INTENTS[f].short}
              icon={f === 'all' ? 'ellipse-outline' : INTENTS[f].icon}
              active={filter === f}
              onPress={() => setFilter(f)}
            />
          ))}
        </Gutter>

        <Gutter style={{ gap: space.md }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              marginBottom: 2,
            }}
          >
            <Text variant="caps">
              {filter === 'all' ? 'Everyone here' : INTENTS[filter].label}
            </Text>
            <Text variant="meta">{visible.length} posts</Text>
          </View>

          {visible.length === 0 ? (
            <EmptyState
              icon="leaf-outline"
              title="Nothing here yet"
              body="No one has written about this today. You could be the first, or read what other people needed."
            />
          ) : (
            visible.map((post, i) => (
              <Appear key={post.id} index={i}>
                <PostCard post={post} />
              </Appear>
            ))
          )}
        </Gutter>
      </Page>
    </View>
  );
}
