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

import { LIMITS } from '../../src/config';
import { pickMedia } from '../../src/media';
import { uploadMedia } from '../../src/net';
import { useApp } from '../../src/store';
import { fonts, radius, space, useTheme, useViewport } from '../../src/theme';
import { INTENTS, type Intent, type MediaItem, type MusicTrack } from '../../src/types';
import { intentStyle } from '../../src/ui/intent';
import { Backdrop } from '../../src/ui/Backdrop';
import { CaptionSheet } from '../../src/ui/Media';
import { AttachMusicButton, MusicPickerSheet, MusicRow } from '../../src/ui/Music';
import {
  Button,
  Card,
  Divider,
  EmptyState,
  Tap,
  Text,
} from '../../src/ui/primitives';

export default function EditPostScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide } = useViewport();
  const { id } = useLocalSearchParams<{ id: string }>();

  const post = useApp((s) => s.posts.find((p) => p.id === id));
  const editPost = useApp((s) => s.editPost);

  const [intent, setIntent] = useState<Intent>(post?.intent ?? 'sit');
  const [body, setBody] = useState(post?.body ?? '');
  const [media, setMedia] = useState<MediaItem[]>(post?.media ?? []);
  const [music, setMusic] = useState<MusicTrack | null>(post?.music ?? null);
  const [captionFor, setCaptionFor] = useState<MediaItem | null>(null);
  const [musicOpen, setMusicOpen] = useState(false);

  const mine = post
    ? post.authorId === 'me' || post.authorId === 'me-anon'
    : false;
  const canSave = Boolean(post) && (body.trim().length > 0 || media.length > 0);
  const atLimit = media.length >= LIMITS.maxMediaPerPost;

  const attach = async (kind: 'image' | 'video') => {
    const picked = await pickMedia(kind, LIMITS.maxMediaPerPost - media.length);
    if (picked.length === 0) return;
    // The same bargain as the composer: a new photo is the service's copy
    // before it is this screen's preview.
    const kept = await Promise.all(
      picked.map(async (item) => {
        const sent = await uploadMedia(item.uri, item.kind);
        return sent.local ? item : { ...item, uri: sent.url };
      }),
    );
    setMedia((current) => [...current, ...kept].slice(0, LIMITS.maxMediaPerPost));
  };

  const save = () => {
    if (!post || !canSave) return;
    editPost(post.id, { intent, body, media, music: music ?? undefined });
    router.back();
  };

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
            Edit
          </Text>
          <Text variant="meta" style={{ fontSize: 10.5 }}>
            {post?.editedAt ? 'Edited before' : 'Changes stay marked as edited'}
          </Text>
        </View>
        <Button label="Save" size="sm" onPress={save} disabled={!canSave || !mine} />
      </View>

      {!post ? (
        <View style={{ padding: 24, maxWidth: 560, alignSelf: 'center', width: '100%' }}>
          <EmptyState
            icon="help-circle-outline"
            title="This post is gone"
            body="It may have been deleted, or this link is from another version of the app."
            action={<Button label="Back to today" onPress={() => router.replace('/')} />}
          />
        </View>
      ) : !mine ? (
        <View style={{ padding: 24, maxWidth: 560, alignSelf: 'center', width: '100%' }}>
          <EmptyState
            icon="lock-closed-outline"
            title="This one isn’t yours to edit"
            body="You can report it or hide it, but only the person who wrote it can change it."
            action={<Button label="Go back" onPress={() => router.back()} />}
          />
        </View>
      ) : (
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
              maxWidth: 720,
              alignSelf: 'center',
              gap: space.lg,
            }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View>
              <Text variant="display">Change what you said</Text>
              <Text variant="body" style={{ marginTop: 6 }}>
                Nothing you wrote is set in stone. Take out a name, add a photo,
                change your mind. It saves in place.
              </Text>
            </View>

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
                        gap: 6,
                        paddingVertical: 8,
                        paddingHorizontal: 12,
                        borderRadius: radius.pill,
                        backgroundColor: active ? t.bg : c.surface,
                        borderWidth: 1,
                        borderColor: active ? t.fg : c.hairline,
                      }}
                    >
                      <Ionicons
                        name={INTENTS[key].icon as never}
                        size={13}
                        color={active ? t.fg : c.muted}
                      />
                      <Text
                        style={{
                          fontFamily: active ? fonts.semibold : fonts.medium,
                          fontSize: 12.5,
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

            <Card padded={false} style={{ overflow: 'hidden' }}>
              <TextInput
                value={body}
                onChangeText={setBody}
                multiline
                placeholder={INTENTS[intent].prompt}
                placeholderTextColor={c.muted}
                maxLength={LIMITS.maxPostLength}
                style={{
                  minHeight: 170,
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
                      <Tap key={item.id} onPress={() => setCaptionFor(item)}>
                        <View
                          style={{
                            width: 84,
                            height: 84,
                            borderRadius: radius.sm,
                            overflow: 'hidden',
                            backgroundColor: '#0A0D0C',
                          }}
                        >
                          {item.kind === 'video' ? (
                            <View
                              style={{
                                flex: 1,
                                alignItems: 'center',
                                justifyContent: 'center',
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
                                style={{
                                  fontFamily: fonts.medium,
                                  fontSize: 8,
                                  color: '#F7F3EA',
                                }}
                              >
                                {item.overlay ? 'Words' : 'Add words'}
                              </Text>
                            </View>
                          </View>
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
                          }}
                        >
                          <Ionicons name="add" size={18} color={c.muted} />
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
                  padding: 10,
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
              </View>
            </Card>

            {music ? <MusicRow track={music} onRemove={() => setMusic(null)} /> : null}

            <Text variant="meta">
              Shared as one short link. People who already saw the original will
              see the change too. That is the point of editing.
            </Text>

            <Button label="Save changes" onPress={save} disabled={!canSave} full />
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      <CaptionSheet
        item={captionFor}
        visible={captionFor !== null}
        onClose={() => setCaptionFor(null)}
        onSave={({ overlay, overlayAt }) => {
          if (!captionFor) return;
          setMedia((current) =>
            current.map((m) => (m.id === captionFor.id ? { ...m, overlay, overlayAt } : m)),
          );
        }}
        onRemove={
          captionFor
            ? () => {
                setMedia((current) => current.filter((m) => m.id !== captionFor.id));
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
          paddingVertical: 8,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: c.hairline,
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
