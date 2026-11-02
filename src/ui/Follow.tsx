import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { useApp } from '../store';
import { fonts, radius, useTheme } from '../theme';
import { Tap, Text } from './primitives';

/** Your own ids. A person cannot follow themselves. */
const SELF = new Set(['me', 'me-anon']);

/**
 * Follow or unfollow someone.
 *
 * Following is one-way and public — it is a way to keep reading someone, not a
 * request for anything back. Posts still arrive from everyone, so following
 * never makes the feed smaller than it was.
 */
export function FollowChip({ authorId, size = 'md' }: { authorId: string; size?: 'sm' | 'md' }) {
  const { c } = useTheme();
  const following = useApp((s) => s.following);
  const toggleFollow = useApp((s) => s.toggleFollow);

  if (SELF.has(authorId)) return null;

  const isFollowing = following.includes(authorId);
  const small = size === 'sm';

  return (
    <Tap
      onPress={() => toggleFollow(authorId)}
      accessibilityLabel={isFollowing ? 'Unfollow this person' : 'Follow this person'}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
          paddingHorizontal: small ? 8 : 10,
          paddingVertical: small ? 4 : 5,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: isFollowing ? 'transparent' : c.hairlineStrong,
          backgroundColor: isFollowing ? c.accentSoft : 'transparent',
        }}
      >
        <Ionicons
          name={isFollowing ? 'checkmark' : 'add'}
          size={small ? 11 : 12.5}
          color={isFollowing ? c.accent : c.inkSoft}
        />
        <Text
          style={{
            fontFamily: fonts.semibold,
            fontSize: small ? 10 : 10.5,
            letterSpacing: 0.2,
            color: isFollowing ? c.accent : c.inkSoft,
          }}
        >
          {isFollowing ? 'Following' : 'Follow'}
        </Text>
      </View>
    </Tap>
  );
}

/** "318 followers" — plural handled, and it never says "1 followers". */
export function followersLabel(count: number): string {
  return `${count.toLocaleString()} ${count === 1 ? 'follower' : 'followers'}`;
}
