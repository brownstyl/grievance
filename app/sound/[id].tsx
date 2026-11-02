import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '../../src/store';
import { radius, space, useTheme, useViewport } from '../../src/theme';
import { Backdrop } from '../../src/ui/Backdrop';
import { MusicRow } from '../../src/ui/Music';
import { PostCard } from '../../src/ui/PostCard';
import { Button, Tap, Text } from '../../src/ui/primitives';

/**
 * A sound, the way this room keeps them: one song, the posts that carry it,
 * and the door for adding your own. A song here is never only decoration on
 * someone else's post; it is something anyone can pick up and speak through.
 */
export default function SoundScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const soundId = typeof id === 'string' ? id : '';
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { contentMax } = useViewport();

  const posts = useApp((s) => s.posts);
  const withSound = posts
    .filter((p) => p.music?.id === soundId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const track = withSound[0]?.music;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Backdrop veil={0.6} />

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          maxWidth: contentMax,
          width: '100%',
          alignSelf: 'center',
          paddingHorizontal: 20,
          paddingVertical: 9,
        }}
      >
        <Tap onPress={() => router.back()} accessibilityLabel="Back">
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: c.surface,
              borderWidth: 1,
              borderColor: c.hairline,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="arrow-back" size={19} color={c.inkSoft} />
          </View>
        </Tap>
        <Text variant="caps">A sound</Text>
        <View style={{ width: 36 }} />
      </View>

      {!track ? (
        <View style={{ padding: 24, maxWidth: contentMax, width: '100%', alignSelf: 'center' }}>
          <Text variant="body" style={{ color: c.muted, marginBottom: space.lg }}>
            That sound has gone quiet. It may have been removed, or the link is old.
          </Text>
          <Button label="Go back" variant="tonal" onPress={() => router.back()} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{
            maxWidth: contentMax,
            width: '100%',
            alignSelf: 'center',
            paddingHorizontal: 20,
            paddingBottom: insets.bottom + 64,
            gap: space.lg,
          }}
          showsVerticalScrollIndicator={false}
        >
          <View style={{ alignItems: 'center', gap: 8, paddingTop: space.md }}>
            {track.artworkUrl ? (
              <Image
                source={{ uri: track.artworkUrl }}
                style={{ width: 104, height: 104, borderRadius: radius.md }}
                contentFit="cover"
                transition={180}
              />
            ) : (
              <View
                style={{
                  width: 104,
                  height: 104,
                  borderRadius: radius.md,
                  backgroundColor: c.surfaceAlt,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="musical-notes" size={30} color={c.muted} />
              </View>
            )}
            <Text
              variant="display"
              style={{ fontSize: 22, lineHeight: 28, textAlign: 'center', marginTop: 6 }}
              numberOfLines={2}
            >
              {track.title}
            </Text>
            <Text variant="body" style={{ color: c.inkSoft, textAlign: 'center' }}>
              {track.artist}
            </Text>
            <Text variant="meta">
              {withSound.length} {withSound.length === 1 ? 'post carries' : 'posts carry'}{' '}
              this sound
            </Text>
            <View style={{ marginTop: 8 }}>
              <Button
                label="Use this sound"
                icon="musical-notes-outline"
                onPress={() => router.push(`/compose?sound=${soundId}`)}
              />
            </View>
          </View>

          <MusicRow track={track} />

          <View style={{ gap: space.md, paddingTop: space.sm }}>
            <Text variant="caps">Posts with this sound</Text>
            {withSound.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}
