import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '../../src/store';
import { fonts, radius, space, useTheme } from '../../src/theme';
import { formatDayYear, lifespan } from '../../src/time';
import { CandleRow } from '../../src/ui/Candle';
import { LogoMark } from '../../src/ui/Logo';
import {
  Button,
  Card,
  Divider,
  EmptyState,
  Field,
  Sheet,
  Tap,
  Text,
} from '../../src/ui/primitives';

export default function TributeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();

  const tribute = useApp((s) => s.tribute);
  const lightTributeCandle = useApp((s) => s.lightTributeCandle);
  const addMemory = useApp((s) => s.addMemory);

  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [thankYou, setThankYou] = useState(false);

  if (!tribute || tribute.id !== id) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 20 }}>
        <EmptyState
          icon="flame-outline"
          title="No page yet"
          body="This page has not been made. Yours can be, whenever you are ready."
        />
        <View style={{ alignItems: 'center' }}>
          <Button label="Go back" variant="tonal" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  const light = () => {
    lightTributeCandle();
    setThankYou(true);
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  };

  const share = async () => {
    try {
      await Share.share({
        message: `In memory of ${tribute.childName} (${formatDayYear(tribute.born)} to ${formatDayYear(tribute.passed)}).\n\n“${tribute.epithet}”\n\nFrom Still With Me.`,
      });
    } catch {
      // A cancelled share sheet is not an error.
    }
  };

  const submit = () => {
    if (!title.trim()) return;
    addMemory({ title, body });
    setTitle('');
    setBody('');
    setAdding(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: insets.bottom + space.xxl,
          width: '100%',
          maxWidth: 560,
          alignSelf: 'center',
        }}
      >
        <LinearGradient
          colors={[c.night, c.dusk]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.7, y: 1 }}
          style={{
            paddingTop: insets.top + 8,
            paddingHorizontal: 20,
            paddingBottom: space.xxl,
            borderBottomLeftRadius: 32,
            borderBottomRightRadius: 32,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Tap onPress={() => router.back()} accessibilityLabel="Go back">
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: 'rgba(242,233,222,0.14)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="chevron-back" size={20} color={c.onNight} />
              </View>
            </Tap>
            <Tap onPress={share} accessibilityLabel="Share this page">
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: 'rgba(242,233,222,0.14)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="arrow-redo-outline" size={18} color={c.onNight} />
              </View>
            </Tap>
          </View>

          <View style={{ alignItems: 'center', marginTop: space.xl, gap: space.md }}>
            <CandleRow scale={1.2} />
            <Text
              center
              style={{
                fontFamily: fonts.display,
                fontSize: 34,
                lineHeight: 40,
                color: c.onNight,
                marginTop: space.sm,
              }}
            >
              {tribute.childName}
            </Text>
            <Text center style={{ fontFamily: fonts.body, fontSize: 13, color: 'rgba(242,233,222,0.72)' }}>
              {formatDayYear(tribute.born)} to {formatDayYear(tribute.passed)}
            </Text>
            <Text center style={{ fontFamily: fonts.medium, fontSize: 12, color: 'rgba(242,233,222,0.55)' }}>
              {lifespan(tribute.born, tribute.passed)} · her {tribute.relationship}
            </Text>
            <Text
              center
              style={{
                fontFamily: fonts.displayItalic,
                fontSize: 18,
                lineHeight: 27,
                color: 'rgba(242,233,222,0.94)',
                marginTop: space.md,
                paddingHorizontal: space.sm,
              }}
            >
              {tribute.epithet}
            </Text>
          </View>

          <View style={{ alignItems: 'center', marginTop: space.xl, gap: space.sm }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 12.5, color: 'rgba(242,233,222,0.7)' }}>
              {tribute.candles} people have lit a candle here
            </Text>
            <Button
              label={thankYou ? 'Your candle is burning' : 'Light a candle'}
              icon="flame-outline"
              variant="onNight"
              onPress={light}
              style={{ alignSelf: 'center' }}
            />
          </View>
        </LinearGradient>

        <View style={{ paddingHorizontal: 20, paddingTop: space.xl, gap: space.xl }}>
          <View style={{ gap: space.sm }}>
            <Text variant="caps">What I want you to know</Text>
            <Text variant="quote" style={{ fontSize: 17, lineHeight: 27, color: c.inkSoft }}>
              {tribute.letter}
            </Text>
          </View>

          <Divider />

          <View style={{ gap: space.md }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'baseline',
                justifyContent: 'space-between',
              }}
            >
              <Text variant="title">The things we keep</Text>
              <Tap onPress={() => setAdding(true)}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.accent }}>
                  Add a memory
                </Text>
              </Tap>
            </View>

            {tribute.memories.length === 0 ? (
              <Card tone="alt">
                <Text variant="body">
                  Nothing written here yet. The smallest memory counts: a smell, a
                  song, the way they held a fork.
                </Text>
              </Card>
            ) : (
              tribute.memories.map((memory) => (
                <Card key={memory.id}>
                  <View style={{ gap: 5 }}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: c.ink, flex: 1 }}>
                        {memory.title}
                      </Text>
                      <Text variant="meta">{formatDayYear(memory.date)}</Text>
                    </View>
                    <Text variant="body" style={{ fontSize: 14.5, color: c.inkSoft }}>
                      {memory.body}
                    </Text>
                  </View>
                </Card>
              ))
            )}
          </View>

          <View
            style={{
              flexDirection: 'row',
              gap: 10,
              padding: space.md,
              borderRadius: radius.md,
              backgroundColor: c.surfaceAlt,
            }}
          >
            <Ionicons name="lock-closed-outline" size={16} color={c.muted} />
            <Text variant="meta" style={{ flex: 1 }}>
              This page is yours. It is not indexed by search engines, and you can
              make it private or share it with a link whenever you choose.
            </Text>
          </View>

          <Button
            label={`Share ${tribute.childName}’s page`}
            variant="tonal"
            icon="arrow-redo-outline"
            onPress={share}
            full
          />

          {/* A quiet signature: where this page was kept. */}
          <View style={{ alignItems: 'center', gap: 8, paddingTop: space.md }}>
            <LogoMark size={26} tile animated={false} />
            <Text variant="meta" style={{ fontSize: 10.5, letterSpacing: 0.3 }}>
              Kept at Still With Me · Grief Keep
            </Text>
          </View>
        </View>
      </ScrollView>

      <Sheet visible={adding} onClose={() => setAdding(false)} title="A memory to keep">
        <View style={{ gap: space.md }}>
          <Field
            label="Give it a title"
            value={title}
            onChangeText={setTitle}
            placeholder="The dandelions"
            autoFocus
          />
          <Field
            label="What happened?"
            value={body}
            onChangeText={setBody}
            placeholder="She picked them from the cracks in the sidewalk…"
            multiline
            style={{ minHeight: 110 }}
          />
          <Button label="Keep it" onPress={submit} disabled={!title.trim()} full />
        </View>
      </Sheet>
    </View>
  );
}
