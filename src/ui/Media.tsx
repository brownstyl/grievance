import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { durationLabel, mediaAspect } from '../media';
import { mediaSrc } from '../net';
import { fonts, radius, useTheme } from '../theme';
import type { MediaItem, OverlayPosition } from '../types';
import { Button, Field, Sheet, Tap, Text } from './primitives';

const SCRIM = {
  top: ['rgba(10,13,12,0.66)', 'rgba(10,13,12,0.02)'] as const,
  middle: ['rgba(10,13,12,0.28)', 'rgba(10,13,12,0.46)', 'rgba(10,13,12,0.28)'] as const,
  bottom: ['rgba(10,13,12,0.02)', 'rgba(10,13,12,0.72)'] as const,
};

/**
 * Words the author put on the picture. Rendered over the media rather than
 * burned into the file, so they stay editable — and stay legible on a light
 * photograph, which is why every position carries its own scrim.
 */
export function CaptionOverlay({
  text,
  at = 'bottom',
}: {
  text?: string;
  at?: OverlayPosition;
}) {
  if (!text) return null;

  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          justifyContent:
            at === 'top' ? 'flex-start' : at === 'middle' ? 'center' : 'flex-end',
        },
      ]}
    >
      <LinearGradient
        colors={SCRIM[at]}
        style={StyleSheet.absoluteFill}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
      />
      <Text
        style={{
          padding: 16,
          fontFamily: fonts.displayItalic,
          fontSize: 19,
          lineHeight: 27,
          color: '#F7F3EA',
          textAlign: at === 'middle' ? 'center' : 'left',
          textShadowColor: 'rgba(0,0,0,0.42)',
          textShadowOffset: { width: 0, height: 1 },
          textShadowRadius: 8,
        }}
      >
        {text}
      </Text>
    </View>
  );
}

function VideoSurface({ item, aspect }: { item: MediaItem; aspect: number }) {
  const player = useVideoPlayer(mediaSrc(item.uri) ?? '', (instance) => {
    instance.loop = true;
    instance.muted = true;
  });

  return (
    <View style={{ width: '100%', aspectRatio: aspect, backgroundColor: '#0A0D0C' }}>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls
      />
    </View>
  );
}

export function MediaFrame({
  item,
  aspect,
  onPress,
  style,
  showCaption = true,
}: {
  item: MediaItem;
  aspect?: number;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  showCaption?: boolean;
}) {
  const { c } = useTheme();
  const ratio = aspect ?? mediaAspect(item);

  const frame = (
    <View
      style={[
        {
          width: '100%',
          aspectRatio: ratio,
          borderRadius: radius.md,
          overflow: 'hidden',
          backgroundColor: c.surfaceAlt,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: c.hairline,
        },
        style,
      ]}
    >
      {item.kind === 'video' ? (
        <VideoSurface item={item} aspect={ratio} />
      ) : (
        <Image
          source={{ uri: mediaSrc(item.uri) }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={220}
        />
      )}

      {showCaption ? <CaptionOverlay text={item.overlay} at={item.overlayAt} /> : null}

      {item.kind === 'video' ? (
        <View
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingHorizontal: 8,
            paddingVertical: 4,
            borderRadius: radius.pill,
            backgroundColor: 'rgba(10,13,12,0.62)',
          }}
        >
          <Ionicons name="videocam" size={11} color="#F7F3EA" />
          {item.duration ? (
            <Text style={{ fontFamily: fonts.medium, fontSize: 10, color: '#F7F3EA' }}>
              {durationLabel(item.duration)}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  return onPress ? (
    <Tap onPress={onPress} accessibilityLabel="Open post">
      {frame}
    </Tap>
  ) : (
    frame
  );
}

/** One photo fills the card; two or more become a quiet grid. */
export function MediaGrid({
  media,
  onPress,
}: {
  media?: MediaItem[];
  onPress?: () => void;
}) {
  if (!media || media.length === 0) return null;

  if (media.length === 1) {
    return <MediaFrame item={media[0]} onPress={onPress} />;
  }

  const rows: MediaItem[][] = [];
  for (let i = 0; i < media.length; i += 2) rows.push(media.slice(i, i + 2));

  return (
    <View style={{ gap: 6 }}>
      {rows.map((row, rowIndex) => (
        <View key={rowIndex} style={{ flexDirection: 'row', gap: 6 }}>
          {row.map((item) => (
            <View key={item.id} style={{ flex: 1 }}>
              <MediaFrame item={item} aspect={1} onPress={onPress} />
            </View>
          ))}
          {row.length === 1 ? <View style={{ flex: 1 }} /> : null}
        </View>
      ))}
    </View>
  );
}

const POSITIONS: { key: OverlayPosition; label: string }[] = [
  { key: 'top', label: 'Top' },
  { key: 'middle', label: 'Middle' },
  { key: 'bottom', label: 'Bottom' },
];

/**
 * Write on a photo or a video. Deliberately not a full image editor: the thing
 * people want here is one sentence over the frame, not a filter shop.
 */
export function CaptionSheet({
  item,
  visible,
  onClose,
  onSave,
  onRemove,
}: {
  item: MediaItem | null;
  visible: boolean;
  onClose: () => void;
  onSave: (patch: { overlay: string; overlayAt: OverlayPosition }) => void;
  onRemove?: () => void;
}) {
  const { c } = useTheme();
  const [text, setText] = useState(item?.overlay ?? '');
  const [at, setAt] = useState<OverlayPosition>(item?.overlayAt ?? 'bottom');

  // Re-seed when a different photo is opened.
  useEffect(() => {
    setText(item?.overlay ?? '');
    setAt(item?.overlayAt ?? 'bottom');
  }, [item?.id]);

  if (!item) return null;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Add words to this"
      subtitle="One line is usually enough. It stays editable, so nothing here is permanent."
    >
      <View style={{ gap: 14 }}>
        <MediaFrame
          item={{ ...item, overlay: text, overlayAt: at }}
          aspect={item.kind === 'video' ? 16 / 9 : 4 / 3}
        />

        <Field
          value={text}
          onChangeText={setText}
          placeholder="She would have loved this one."
          multiline
          maxLength={140}
          style={{ minHeight: 64 }}
        />

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text variant="caps">Where</Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {POSITIONS.map((p) => {
              const active = at === p.key;
              return (
                <Tap key={p.key} onPress={() => setAt(p.key)}>
                  <View
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: radius.pill,
                      backgroundColor: active ? c.accentSoft : c.surfaceAlt,
                      borderWidth: 1,
                      borderColor: active ? c.accent : 'transparent',
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: fonts.medium,
                        fontSize: 12,
                        color: active ? c.accent : c.inkSoft,
                      }}
                    >
                      {p.label}
                    </Text>
                  </View>
                </Tap>
              );
            })}
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button
            label="Done"
            onPress={() => {
              onSave({ overlay: text.trim(), overlayAt: at });
              onClose();
            }}
            style={{ flex: 1, alignSelf: 'stretch' }}
          />
          <Button
            label="No words"
            variant="ghost"
            onPress={() => {
              onSave({ overlay: '', overlayAt: at });
              onClose();
            }}
          />
        </View>

        {onRemove ? (
          <Tap onPress={onRemove}>
            <Text
              center
              style={{ fontFamily: fonts.medium, fontSize: 12.5, color: c.danger }}
            >
              Remove this {item.kind === 'video' ? 'video' : 'photo'}
            </Text>
          </Tap>
        ) : null}
      </View>
    </Sheet>
  );
}
