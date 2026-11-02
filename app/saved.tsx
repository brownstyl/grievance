import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '../src/store';
import { space, useTheme, useViewport } from '../src/theme';
import { Backdrop } from '../src/ui/Backdrop';
import { PostCard } from '../src/ui/PostCard';
import { EmptyState, Tap, Text } from '../src/ui/primitives';

/**
 * What you kept for later. Saving a post is a promise to come back to it on a
 * hard night, so the page that keeps them is not buried anywhere.
 */
export default function SavedScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { contentMax } = useViewport();

  const saved = useApp((s) => s.posts)
    .filter((p) => p.saved && !p.hidden)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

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
        <Text variant="caps">Saved</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={{
          maxWidth: contentMax,
          width: '100%',
          alignSelf: 'center',
          paddingHorizontal: 12,
          paddingBottom: insets.bottom + 64,
          gap: space.md,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Text variant="meta" style={{ paddingHorizontal: 8 }}>
          {saved.length === 0
            ? 'Nothing saved yet.'
            : `${saved.length} ${saved.length === 1 ? 'post' : 'posts'} kept for later.`}
        </Text>

        {saved.length === 0 ? (
          <EmptyState
            icon="bookmark-outline"
            title="Nothing kept yet"
            body="When a post says the thing you cannot, save it from the three dots on the post and it waits here for you."
          />
        ) : (
          saved.map((post) => <PostCard key={post.id} post={post} />)
        )}
      </ScrollView>
    </View>
  );
}
