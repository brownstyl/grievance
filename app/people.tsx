import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '../src/store';
import { fonts, radius, space, useTheme, useViewport } from '../src/theme';
import { Backdrop } from '../src/ui/Backdrop';
import { PersonRow } from '../src/ui/People';
import { Divider, SectionLabel, Tap, Text } from '../src/ui/primitives';

/**
 * Everyone here, in one place. Every real app has this page: a plain list of
 * the people you could know, one row each, with the button that keeps them
 * close. Nothing is hidden and nothing is a suggestion.
 */
export default function PeopleScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { contentMax } = useViewport();

  const authors = useApp((s) => s.authors);
  const following = useApp((s) => s.following);
  const blocked = useApp((s) => s.blocked);
  const me = useApp((s) => s.me);

  const [query, setQuery] = useState('');

  const all = Object.keys(authors).filter(
    (id) => id !== 'me' && id !== 'me-anon' && !blocked.includes(id),
  );
  const q = query.trim().toLowerCase();
  const matches = (id: string) => {
    if (!q) return true;
    const person = authors[id];
    return `${person.name} ${person.relation ?? ''}`.toLowerCase().includes(q);
  };

  const kept = all.filter((id) => following.includes(id) && matches(id));
  const rest = all.filter((id) => !following.includes(id) && matches(id));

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
        <Text variant="caps">Everyone here</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={{
          maxWidth: contentMax,
          width: '100%',
          alignSelf: 'center',
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 64,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Text variant="body" style={{ color: c.muted, marginBottom: space.md }}>
          {me.name}, this is the whole room. Nobody arrives here by accident, and
          following someone is quiet and one way.
        </Text>

        {/* The search every list needs, once the list is longer than the screen. */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 9,
            paddingHorizontal: 13,
            paddingVertical: 9,
            borderRadius: radius.pill,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.hairline,
            marginBottom: space.lg,
          }}
        >
          <Ionicons name="search" size={16} color={c.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search a name or a relation"
            placeholderTextColor={c.muted}
            accessibilityLabel="Search people"
            style={{
              flex: 1,
              fontFamily: fonts.body,
              fontSize: 14,
              color: c.ink,
              paddingVertical: 2,
            }}
          />
          {query ? (
            <Tap onPress={() => setQuery('')} accessibilityLabel="Clear the search">
              <Ionicons name="close-circle" size={16} color={c.muted} />
            </Tap>
          ) : null}
        </View>

        {kept.length > 0 ? (
          <View style={{ marginBottom: space.lg }}>
            <SectionLabel>You keep in view</SectionLabel>
            <View
              style={{
                backgroundColor: c.surface,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: c.hairline,
                paddingHorizontal: 12,
                paddingVertical: 4,
              }}
            >
              {kept.map((id, i) => (
                <View key={id}>
                  {i > 0 ? <Divider /> : null}
                  <PersonRow id={id} />
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {kept.length > 0 ? <SectionLabel>Also here</SectionLabel> : null}
        {rest.length === 0 ? (
          <Text variant="body" style={{ color: c.muted, paddingVertical: space.md }}>
            {q
              ? `Nobody here is called “${query.trim()}”. Names change, and people here are allowed to.`
              : 'There is nobody else in the room right now.'}
          </Text>
        ) : (
          <View
            style={{
              backgroundColor: c.surface,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: c.hairline,
              paddingHorizontal: 12,
              paddingVertical: 4,
            }}
          >
            {rest.map((id, i) => (
              <View key={id}>
                {i > 0 ? <Divider /> : null}
                <PersonRow id={id} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
