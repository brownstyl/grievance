import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DM_ORDER, DM_SEEDS } from '../../src/chat/dmSeed';
import { useApp } from '../../src/store';
import { fonts, radius, space, useTheme } from '../../src/theme';
import { relativeTime } from '../../src/time';
import {
  Avatar,
  Button,
  Card,
  Gutter,
  Page,
  PageHeader,
  SectionLabel,
  Tap,
  Text,
} from '../../src/ui/primitives';

/**
 * The inbox. Circles are rooms; this is the other shape of care, one person
 * deciding to write to one other person. No counts, no badges, no red.
 */
export default function MessagesScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();

  const authors = useApp((s) => s.authors);
  const recentDms = useApp((s) => s.recentDms);
  const dmLast = useApp((s) => s.dmLast);

  const order = recentDms.length > 0 ? recentDms : DM_ORDER;
  const at = (id: string) => {
    const noted = dmLast[id];
    if (noted) return new Date(noted.createdAt).getTime();
    const seed = DM_SEEDS[id] ?? [];
    const tail = seed[seed.length - 1];
    return tail ? new Date(tail.createdAt).getTime() : 0;
  };
  // Newest conversation first, the way a row of letters would sit on a table.
  const people = [...order]
    .sort((a, b) => at(b) - at(a))
    .map((id) => authors[id])
    .filter((author) => Boolean(author));

  const aside = (
    <View style={{ gap: 18 }}>
      <View>
        <SectionLabel>A door, not a broadcast</SectionLabel>
        <Text variant="body" style={{ fontSize: 14 }}>
          A private thread is only ever the two of you. It is not searchable, it
          does not appear on your page, and the wall you choose for it is yours
          alone.
        </Text>
      </View>

      <View
        style={{
          padding: 14,
          borderRadius: radius.md,
          backgroundColor: c.surfaceAlt,
          gap: 8,
        }}
      >
        <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: c.ink }}>
          What you can send
        </Text>
        <Text variant="meta" style={{ lineHeight: 19 }}>
          Words, a photo, a short video, an emoji, or one quiet reaction to
          something they said. If they have read it, you will see the time.
        </Text>
      </View>

      <Button
        label="Start a new thread"
        icon="create-outline"
        variant="secondary"
        onPress={() => router.push('/people')}
        full
      />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Page aside={aside}>
        <PageHeader
          eyebrow="Messages"
          title="The ones you can be honest with."
          subtitle="One person at a time. Say the thing you would not put in the feed."
          right={
            <Button
              label="New"
              icon="add"
              size="sm"
              variant="secondary"
              onPress={() => router.push('/people')}
            />
          }
        />

        <Gutter style={{ gap: space.md }}>
          <SectionLabel>Threads</SectionLabel>

          {people.length === 0 ? (
            <Card tone="alt">
              <View style={{ gap: 8, alignItems: 'flex-start' }}>
                <Text variant="body">
                  No private threads yet. Find someone in the village and say
                  hello.
                </Text>
                <Button
                  label="Find someone"
                  icon="people-outline"
                  size="sm"
                  onPress={() => router.push('/people')}
                />
              </View>
            </Card>
          ) : (
            people.map((author) => (
              <ThreadRow key={author.id} authorId={author.id} />
            ))
          )}

          <Card tone="alt" style={{ marginTop: space.sm }}>
            <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: c.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="lock-closed-outline" size={18} color={c.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 14.5, color: c.ink }}>
                  A quiet place to land
                </Text>
                <Text variant="meta" style={{ marginTop: 2, lineHeight: 18 }}>
                  No read alarms, no streaks, no “why did you not answer”.
                </Text>
              </View>
            </View>
          </Card>
        </Gutter>
      </Page>
    </View>
  );
}

function ThreadRow({ authorId }: { authorId: string }) {
  const { c } = useTheme();
  const author = useApp((s) => s.authors[authorId]);
  const me = useApp((s) => s.me);
  const noted = useApp((s) => s.dmLast[authorId]);

  if (!author) return null;

  const seed = DM_SEEDS[authorId] ?? [];
  const last = noted ?? seed.slice(-1)[0];
  const preview = !last
    ? 'No words yet. You can start.'
    : last.kind === 'image'
      ? `${last.authorId === me.id ? 'You sent' : 'Sent'} a photo`
      : last.kind === 'video'
        ? `${last.authorId === me.id ? 'You sent' : 'Sent'} a video`
        : `${last.authorId === me.id ? 'You: ' : ''}${last.body}`;

  return (
    <Tap
      onPress={() => router.push(`/dm/${authorId}`)}
      accessibilityLabel={`Open your thread with ${author.name}`}
    >
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Avatar
            name={author.name}
            hue={author.hue}
            anonymous={author.anonymous}
            photo={author.avatar}
            size={48}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <Text
              numberOfLines={1}
              style={{ fontFamily: fonts.medium, fontSize: 15, color: c.ink }}
            >
              {author.name}
            </Text>
            <Text variant="meta" numberOfLines={2}>
              {preview}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 5 }}>
            {last ? (
              <Text variant="meta" style={{ fontSize: 10.5 }}>
                {relativeTime(last.createdAt)}
              </Text>
            ) : null}
            <Ionicons name="chevron-forward" size={15} color={c.muted} />
          </View>
        </View>
      </Card>
    </Tap>
  );
}
