import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { authorOf, followerCount, useApp } from '../store';
import { fonts, radius, space, useTheme } from '../theme';
import { FollowChip, followersLabel } from './Follow';
import { Avatar, Sheet, Tap, Text } from './primitives';

/**
 * One person, the way a list shows them: face, name, the room they keep.
 * Tapping a row opens their page; the sheet itself stays behind.
 */
export function PersonRow({ id, onPress }: { id: string; onPress?: () => void }) {
  const { c } = useTheme();
  const authors = useApp((s) => s.authors);
  const following = useApp((s) => s.following);
  const person = authorOf(authors, id);
  const open = onPress ?? (() => router.push(`/user/${id}`));

  return (
    <Tap onPress={open}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 9 }}>
        <Avatar
          name={person.name}
          hue={person.hue}
          anonymous={person.anonymous}
          photo={person.avatar}
          size={40}
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          {/* Two lines each: on a small phone "Ezra's father · 318
              followers" needs the second one, and a cut name reads as a bug. */}
          <Text
            numberOfLines={2}
            style={{ fontFamily: fonts.medium, fontSize: 14.5, color: c.ink }}
          >
            {person.name}
          </Text>
          <Text variant="meta" numberOfLines={2}>
            {person.relation ? `${person.relation} · ` : ''}
            {followersLabel(followerCount(person, following))}
          </Text>
        </View>
        <FollowChip authorId={id} size="sm" />
      </View>
    </Tap>
  );
}

type Tab = 'followers' | 'following';

/**
 * The two lists a profile keeps: who gathers under a name, and who that name
 * keeps in view. Both are open here on purpose. Following is one way and
 * public, and a follower count means little until you can see the faces
 * nearest to it.
 */
export function PeopleSheet({
  visible,
  onClose,
  personId,
  startTab = 'followers',
}: {
  visible: boolean;
  onClose: () => void;
  personId: string | null;
  startTab?: Tab;
}) {
  const { c } = useTheme();
  const authors = useApp((s) => s.authors);
  const following = useApp((s) => s.following);
  const followGraph = useApp((s) => s.followGraph);
  const followOut = useApp((s) => s.followOut);
  const [tab, setTab] = useState<Tab>(startTab);

  // Reopening for someone else puts the sheet back on its first page.
  useEffect(() => {
    if (visible) setTab(startTab);
  }, [visible, personId, startTab]);

  const mine = personId === 'me' || personId === 'me-anon';
  const person = personId ? authorOf(authors, personId) : null;

  const followerIds = personId ? (followGraph[personId] ?? []) : [];
  const followingIds = personId
    ? mine
      ? following
      : (followOut[personId] ?? [])
    : [];

  const ids = tab === 'followers' ? followerIds : followingIds;
  const total =
    tab === 'followers' && person
      ? followerCount(person, following)
      : ids.length;
  const more = Math.max(0, total - ids.length);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={person ? person.name : 'People'}
      subtitle={
        tab === 'followers'
          ? 'The people gathered under this name'
          : 'The people this name keeps in view'
      }
    >
      <View
        style={{
          flexDirection: 'row',
          gap: 8,
          marginBottom: space.sm,
        }}
      >
        {(['followers', 'following'] as Tab[]).map((key) => {
          const active = tab === key;
          const count = key === 'followers' && person
            ? followerCount(person, following)
            : (key === 'following' ? followingIds.length : followerIds.length);
          return (
            <Tap
              key={key}
              onPress={() => setTab(key)}
              accessibilityLabel={key === 'followers' ? 'Followers list' : 'Following list'}
            >
              <View
                style={{
                  paddingHorizontal: 13,
                  paddingVertical: 7,
                  borderRadius: radius.pill,
                  backgroundColor: active ? c.accentSoft : c.surfaceAlt,
                  borderWidth: 1,
                  borderColor: active ? c.accentEdge : 'transparent',
                }}
              >
                <Text
                  style={{
                    fontFamily: fonts.semibold,
                    fontSize: 12,
                    color: active ? c.accent : c.inkSoft,
                  }}
                >
                  {count.toLocaleString()}{' '}
                  {key === 'followers'
                    ? count === 1
                      ? 'follower'
                      : 'followers'
                    : 'following'}
                </Text>
              </View>
            </Tap>
          );
        })}
      </View>

      <ScrollView
        style={{ maxHeight: 380 }}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
      >
        {ids.length === 0 ? (
          <Text variant="body" style={{ color: c.muted, paddingVertical: space.md }}>
            {tab === 'following'
              ? mine
                ? 'No one yet. Follow someone from their post and their name gathers here, quietly.'
                : 'This person keeps no list in view.'
              : 'Nobody has gathered here yet.'}
          </Text>
        ) : (
          <View>
            {ids.map((id) => (
              <PersonRow key={id} id={id} onPress={onClose} />
            ))}
          </View>
        )}

        {more > 0 ? (
          <Text variant="meta" style={{ paddingVertical: space.md }}>
            and {more.toLocaleString()} more, counted but not named. People here are as
            private as they choose to be.
          </Text>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}
