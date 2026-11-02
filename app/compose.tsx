import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LIMITS, SHORT_LINK_BASE } from '../src/config';
import { displayLink } from '../src/links';
import { pickMedia } from '../src/media';
import { uploadMedia } from '../src/net';
import { useApp } from '../src/store';
import { fonts, radius, space, useTheme, useViewport } from '../src/theme';
import { INTENTS, type Intent, type MediaItem, type MusicTrack } from '../src/types';
import { intentStyle } from '../src/ui/intent';
import { Backdrop } from '../src/ui/Backdrop';
import { CaptionSheet } from '../src/ui/Media';
import { AttachMusicButton, MusicPickerSheet, MusicRow } from '../src/ui/Music';
import { Button, Card, Divider, Tap, Text } from '../src/ui/primitives';

export default function ComposeScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide } = useViewport();

  const me = useApp((s) => s.me);
  const tribute = useApp((s) => s.tribute);
  const circles = useApp((s) => s.circles);
  const addPost = useApp((s) => s.addPost);
  const setMe = useApp((s) => s.setMe);

  // Arriving from a sound page: the song is already in your hand.
  const { sound } = useLocalSearchParams<{ sound?: string }>();

  const [intent, setIntent] = useState<Intent>('sit');
  const [body, setBody] = useState('');
  const [anonymous, setAnonymous] = useState(me.anonymous);
  const [forChild, setForChild] = useState(true);
  const [circleId, setCircleId] = useState<string | undefined>(undefined);

  const [media, setMedia] = useState<MediaItem[]>([]);
  const [music, setMusic] = useState<MusicTrack | null>(() => {
    if (!sound) return null;
    const carried = useApp.getState().posts.find((p) => p.music?.id === sound);
    return carried?.music ?? null;
  });
  const [captionFor, setCaptionFor] = useState<MediaItem | null>(null);
  const [musicOpen, setMusicOpen] = useState(false);

  const joinedCircles = circles.filter((x) => x.joined);
  const canPost = body.trim().length > 0 || media.length > 0;
  const tone = intentStyle(intent, c);
  const atLimit = media.length >= LIMITS.maxMediaPerPost;

  const attach = async (kind: 'image' | 'video') => {
    const picked = await pickMedia(kind, LIMITS.maxMediaPerPost - media.length);
    if (picked.length === 0) return;
    // Kept the moment it is chosen. A photo that lives only in this tab is a
    // photo the post can lose when the tab closes.
    const kept = await Promise.all(
      picked.map(async (item) => {
        const sent = await uploadMedia(item.uri, item.kind);
        return sent.local ? item : { ...item, uri: sent.url };
      }),
    );
    setMedia((current) => [...current, ...kept].slice(0, LIMITS.maxMediaPerPost));
  };

  const patchMedia = (id: string, patch: Partial<MediaItem>) =>
    setMedia((current) => current.map((m) => (m.id === id ? { ...m, ...patch } : m)));

  const removeMedia = (id: string) =>
    setMedia((current) => current.filter((m) => m.id !== id));

  const submit = () => {
    if (!canPost) return;
    if (anonymous !== me.anonymous) setMe({ anonymous });
    addPost({
      intent,
      body,
      childName: forChild ? tribute.childName : undefined,
      circleId,
      media,
      music: music ?? undefined,
    });
    router.back();
  };

  const intents = (
    <View style={{ gap: 8 }}>
      <Text variant="caps">What you need</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(Object.keys(INTENTS) as Intent[]).map((key) => {
          const active = intent === key;
          const t = intentStyle(key, c);
          return (
            <Tap key={key} onPress={() => setIntent(key)}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 7,
                  paddingVertical: 9,
                  paddingHorizontal: 13,
                  borderRadius: radius.pill,
                  backgroundColor: active ? t.bg : c.surface,
                  borderWidth: 1,
                  borderColor: active ? t.fg : c.hairline,
                }}
              >
                <Ionicons
                  name={INTENTS[key].icon as never}
                  size={14}
                  color={active ? t.fg : c.muted}
                />
                <Text
                  style={{
                    fontFamily: active ? fonts.semibold : fonts.medium,
                    fontSize: 13,
                    color: active ? t.fg : c.inkSoft,
                  }}
                >
                  {INTENTS[key].short}
                </Text>
              </View>
            </Tap>
          );
        })}
      </View>
      <Text variant="meta">{INTENTS[intent].blurb}</Text>
    </View>
  );

  const composer = (
    <View style={{ gap: space.lg }}>
      <Card padded={false} style={{ overflow: 'hidden' }}>
        <TextInput
          value={body}
          onChangeText={setBody}
          multiline
          autoFocus={!isWide}
          placeholder={INTENTS[intent].prompt}
          placeholderTextColor={c.muted}
          maxLength={LIMITS.maxPostLength}
          style={{
            minHeight: isWide ? 200 : 160,
            padding: space.lg,
            fontFamily: fonts.body,
            fontSize: 16,
            lineHeight: 26,
            color: c.ink,
            textAlignVertical: 'top',
          }}
        />

        {media.length > 0 ? (
          <>
            <Divider />
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 8,
                padding: space.md,
                backgroundColor: c.surfaceAlt,
              }}
            >
              {media.map((item) => (
                <Tap
                  key={item.id}
                  onPress={() => setCaptionFor(item)}
                  accessibilityLabel="Add words to this"
                >
                  <View
                    style={{
                      width: 84,
                      height: 84,
                      borderRadius: radius.sm,
                      overflow: 'hidden',
                      backgroundColor: c.ink,
                    }}
                  >
                    {item.kind === 'video' ? (
                      <View
                        style={{
                          flex: 1,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: '#0A0D0C',
                        }}
                      >
                        <Ionicons name="play" size={18} color="#F7F3EA" />
                      </View>
                    ) : (
                      <Image
                        source={{ uri: item.uri }}
                        style={{ width: '100%', height: '100%' }}
                        contentFit="cover"
                      />
                    )}
                    {item.overlay ? (
                      <View
                        style={{
                          position: 'absolute',
                          left: 4,
                          bottom: 4,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 3,
                          paddingHorizontal: 5,
                          paddingVertical: 2,
                          borderRadius: 4,
                          backgroundColor: 'rgba(10,13,12,0.7)',
                        }}
                      >
                        <Ionicons name="text" size={8} color="#F7F3EA" />
                        <Text
                          style={{ fontFamily: fonts.medium, fontSize: 7.5, color: '#F7F3EA' }}
                        >
                          WORDS
                        </Text>
                      </View>
                    ) : (
                      <View
                        style={[
                          StyleSheet.absoluteFill,
                          { alignItems: 'center', justifyContent: 'center' },
                        ]}
                      >
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 3,
                            paddingHorizontal: 6,
                            paddingVertical: 3,
                            borderRadius: 4,
                            backgroundColor: 'rgba(10,13,12,0.6)',
                          }}
                        >
                          <Ionicons name="text-outline" size={9} color="#F7F3EA" />
                          <Text
                            style={{ fontFamily: fonts.medium, fontSize: 8, color: '#F7F3EA' }}
                          >
                            Add words
                          </Text>
                        </View>
                      </View>
                    )}
                  </View>
                </Tap>
              ))}

              {!atLimit ? (
                <Tap onPress={() => attach('image')}>
                  <View
                    style={{
                      width: 84,
                      height: 84,
                      borderRadius: radius.sm,
                      borderWidth: 1,
                      borderStyle: 'dashed',
                      borderColor: c.hairlineStrong,
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 3,
                    }}
                  >
                    <Ionicons name="add" size={18} color={c.muted} />
                    <Text style={{ fontFamily: fonts.medium, fontSize: 9, color: c.muted }}>
                      {media.length}/{LIMITS.maxMediaPerPost}
                    </Text>
                  </View>
                </Tap>
              ) : null}
            </View>
          </>
        ) : null}

        <Divider />

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: 12,
            paddingVertical: 9,
            flexWrap: 'wrap',
          }}
        >
          <ToolButton
            icon="image-outline"
            label="Photo"
            onPress={() => attach('image')}
            disabled={atLimit}
          />
          <ToolButton
            icon="videocam-outline"
            label="Video"
            onPress={() => attach('video')}
            disabled={atLimit}
          />
          {music ? null : <AttachMusicButton onPress={() => setMusicOpen(true)} />}
          <View style={{ flex: 1 }} />
          <Text variant="meta" style={{ fontSize: 11 }}>
            {body.length}/{LIMITS.maxPostLength}
          </Text>
        </View>
      </Card>

      {music ? (
        <View style={{ gap: 8 }}>
          <Text variant="caps">
            {sound ? 'The sound you picked up' : 'The song you attached'}
          </Text>
          <MusicRow track={music} onRemove={() => setMusic(null)} />
        </View>
      ) : null}
    </View>
  );

  const settings = (
    <View style={{ gap: space.lg }}>
      <View style={{ gap: 8 }}>
        <Text variant="caps">Who you are here</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Tap onPress={() => setAnonymous(true)}>
            <Chip active={anonymous} icon="leaf-outline" label="Anonymous" />
          </Tap>
          <Tap onPress={() => setAnonymous(false)}>
            <Chip active={!anonymous} icon="person-outline" label={me.name} />
          </Tap>
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <Text variant="caps">Posting about</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Tap onPress={() => setForChild(true)}>
            <Chip active={forChild} icon="flame-outline" label={tribute.childName} />
          </Tap>
          <Tap onPress={() => setForChild(false)}>
            <Chip active={!forChild} icon="ellipsis-horizontal" label="Not about them" />
          </Tap>
        </View>
      </View>

      {joinedCircles.length > 0 ? (
        <View style={{ gap: 8 }}>
          <Text variant="caps">Where it goes</Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Tap onPress={() => setCircleId(undefined)}>
              <Chip active={!circleId} icon="globe-outline" label="Everyone here" />
            </Tap>
            {joinedCircles.map((circle) => (
              <Tap key={circle.id} onPress={() => setCircleId(circle.id)}>
                <Chip
                  active={circleId === circle.id}
                  icon="people-outline"
                  label={circle.name}
                />
              </Tap>
            ))}
          </View>
        </View>
      ) : null}

      <View
        style={{
          gap: 7,
          padding: space.md,
          borderRadius: radius.md,
          backgroundColor: c.surfaceAlt,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <Ionicons name="link-outline" size={14} color={c.accent} />
          <Text style={{ fontFamily: fonts.semibold, fontSize: 11.5, color: c.accent }}>
            ONE SHORT LINK
          </Text>
        </View>
        <Text variant="meta">
          Photos, video and sound travel as {displayLink(`${SHORT_LINK_BASE}/p/`)}•••• and
          never as a file. A recipient opens a preview card, and your media stays
          yours.
        </Text>
      </View>

      <View
        style={{
          flexDirection: 'row',
          gap: 10,
          padding: space.md,
          borderRadius: radius.md,
          backgroundColor: tone.bg,
        }}
      >
        <Ionicons name="shield-checkmark-outline" size={16} color={tone.fg} />
        <Text variant="meta" style={{ flex: 1 }}>
          A moderator reads reports within the hour. If you are writing about
          someone else’s child, get their permission first.
        </Text>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Backdrop veil={0.6} />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 16,
          paddingVertical: 9,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: c.hairline,
        }}
      >
        <Tap onPress={() => router.back()} accessibilityLabel="Close">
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
            <Ionicons name="close" size={19} color={c.inkSoft} />
          </View>
        </Tap>
        <View style={{ alignItems: 'center' }}>
          <Text variant="subtitle" style={{ color: c.ink, fontFamily: fonts.semibold }}>
            Write
          </Text>
          <Text variant="meta" style={{ fontSize: 10.5 }}>
            {circleId
              ? circles.find((x) => x.id === circleId)?.name
              : 'Everyone here'}
          </Text>
        </View>
        <Button label="Post" size="sm" onPress={submit} disabled={!canPost} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={20}
      >
        <ScrollView
          contentContainerStyle={{
            padding: isWide ? 28 : 16,
            paddingBottom: insets.bottom + 48,
            width: '100%',
            maxWidth: isWide ? 1000 : 660,
            alignSelf: 'center',
            gap: isWide ? 32 : 20,
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={{ maxWidth: 620 }}>
            <Text variant="display">What do you need today?</Text>
            <Text variant="body" style={{ marginTop: 6 }}>
              Pick it first, then say it. Words are optional if you have a photo.
              Some days the picture is the whole sentence.
            </Text>
          </View>

          {isWide ? (
            <View style={{ flexDirection: 'row', gap: 32, alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: space.lg }}>
                {intents}
                {composer}
                <Button label="Post it" onPress={submit} disabled={!canPost} full />
              </View>
              <View style={{ width: 320 }}>{settings}</View>
            </View>
          ) : (
            <View style={{ gap: 20 }}>
              {intents}
              {composer}
              {settings}
              <Button label="Post it" onPress={submit} disabled={!canPost} full />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <CaptionSheet
        item={captionFor}
        visible={captionFor !== null}
        onClose={() => setCaptionFor(null)}
        onSave={({ overlay, overlayAt }) => {
          if (captionFor) patchMedia(captionFor.id, { overlay, overlayAt });
        }}
        onRemove={
          captionFor
            ? () => {
                removeMedia(captionFor.id);
                setCaptionFor(null);
              }
            : undefined
        }
      />

      <MusicPickerSheet
        visible={musicOpen}
        onClose={() => setMusicOpen(false)}
        onSelect={(track) => setMusic(track)}
      />
    </View>
  );
}

function ToolButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Tap onPress={onPress} disabled={disabled}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 7,
          paddingHorizontal: 12,
          paddingVertical: 9,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: c.hairline,
          backgroundColor: c.surface,
          opacity: disabled ? 0.4 : 1,
        }}
      >
        <Ionicons name={icon as never} size={14} color={c.inkSoft} />
        <Text style={{ fontFamily: fonts.medium, fontSize: 12.5, color: c.inkSoft }}>
          {label}
        </Text>
      </View>
    </Tap>
  );
}

function Chip({
  label,
  icon,
  active,
}: {
  label: string;
  icon: string;
  active?: boolean;
}) {
  const { c } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: radius.pill,
        backgroundColor: active ? c.accentSoft : c.surface,
        borderWidth: 1,
        borderColor: active ? c.accent : c.hairline,
      }}
    >
      <Ionicons name={icon as never} size={13} color={active ? c.accent : c.muted} />
      <Text
        style={{
          fontFamily: fonts.medium,
          fontSize: 12.5,
          color: active ? c.accent : c.inkSoft,
        }}
      >
        {label}
      </Text>
    </View>
  );
}
