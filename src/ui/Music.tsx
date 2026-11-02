import { Ionicons } from '@expo/vector-icons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';

import { claimPlayback, releasePlayback } from '../audio';
import { MUSIC_PROMPTS, searchMusic } from '../music';
import { useApp } from '../store';
import { fonts, radius, useTheme, useViewport } from '../theme';
import type { MusicTrack } from '../types';
import { Button, Field, Sheet, Tap, Text } from './primitives';

function clock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${mins}:${rest.toString().padStart(2, '0')}`;
}

/**
 * The song that belongs to a post.
 *
 * It behaves like the music in any other feed: silent until the reader allows
 * sound, then it plays while the post is the one on screen, and it stops —
 * rewound to the start — the moment the reader scrolls past. Nothing keeps
 * playing behind their back.
 */
export function MusicRow({
  track,
  bleed,
  active = false,
  onRemove,
}: {
  track: MusicTrack;
  /** Full-width strip inside a post card, rather than a card of its own. */
  bleed?: boolean;
  /** True when this post is the one on screen. */
  active?: boolean;
  onRemove?: () => void;
}) {
  const { c } = useTheme();
  const { tight } = useViewport();
  const soundOn = useApp((s) => s.soundOn);
  const setSoundOn = useApp((s) => s.setSoundOn);
  // How many posts carry this exact sound. A song in one person's post is
  // something anyone can pick up, so the count is the invitation.
  const uses = useApp((s) =>
    s.posts.reduce((n, p) => (p.music?.id === track.id ? n + 1 : n), 0),
  );

  const player = useAudioPlayer(
    track.previewUrl ? { uri: track.previewUrl } : undefined,
    { updateInterval: 250 },
  );
  const status = useAudioPlayerStatus(player);
  const [pausedByMe, setPausedByMe] = useState(false);
  const [tapped, setTapped] = useState(false);
  const mounted = useRef(true);

  // Web follows the scroll: only the post in the reading band holds the floor.
  // A phone has no such observer, so an explicit tap holds it instead.
  const focused = active || tapped;
  const shouldPlay = Boolean(focused && soundOn && track.previewUrl && !pausedByMe);

  // Scrolling past gives the floor back.
  useEffect(() => {
    if (!active) setTapped(false);
  }, [active]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      releasePlayback(track.id, player);
    };
  }, [track.id, player]);

  useEffect(() => {
    if (!track.previewUrl) return;
    if (shouldPlay) {
      claimPlayback(track.id, player);
      player.play();
    } else {
      releasePlayback(track.id, player);
      // Pausing keeps your place; leaving the post puts the song back at the top.
      if (!pausedByMe && status.currentTime > 0.5) player.seekTo(0).catch(() => {});
    }
    // status.currentTime is deliberately not a dependency: this should run when
    // the reason to play changes, not on every tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldPlay, track.id, player]);

  const progress =
    status.duration > 0 ? Math.min(1, status.currentTime / status.duration) : 0;

  const press = () => {
    if (!track.previewUrl) {
      if (track.externalUrl) Linking.openURL(track.externalUrl).catch(() => {});
      return;
    }
    if (shouldPlay) {
      setPausedByMe(true);
      releasePlayback(track.id, player);
      player.pause();
      return;
    }
    // Pressing play is the gesture that turns the speaker on for the whole feed.
    if (!soundOn) setSoundOn(true);
    setPausedByMe(false);
    setTapped(true);
    claimPlayback(track.id, player);
    player.play();
  };

  const playing = status.playing && shouldPlay;
  const waiting = shouldPlay && !status.isLoaded;

  // The strip above the title has one line to say what this is. On the
  // narrowest phone it says it in fewer words rather than wrapping into
  // "SOUNDTRACK · TAP TO / LISTEN".
  const caps = !track.previewUrl
    ? tight
      ? 'Apple Music'
      : 'Soundtrack · Apple Music'
    : playing
      ? 'Playing now'
      : pausedByMe
        ? 'Paused'
        : soundOn
          ? 'Soundtrack'
          : tight
            ? 'Tap to listen'
            : 'Soundtrack · tap to listen';

  return (
    <View
      style={
        bleed
          ? {
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              paddingHorizontal: 18,
              paddingVertical: 12,
              backgroundColor: c.surfaceAlt,
              borderTopWidth: 1,
              borderTopColor: c.hairline,
            }
          : {
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              padding: 10,
              borderRadius: radius.md,
              backgroundColor: c.surfaceAlt,
              borderWidth: 1,
              borderColor: c.hairline,
            }
      }
    >
      {track.artworkUrl ? (
        <Image
          source={{ uri: track.artworkUrl }}
          style={{ width: 46, height: 46, borderRadius: radius.xs }}
          contentFit="cover"
          transition={160}
        />
      ) : (
        <View
          style={{
            width: 46,
            height: 46,
            borderRadius: radius.xs,
            backgroundColor: c.bgAlt,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="musical-notes" size={18} color={c.muted} />
        </View>
      )}

      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        {bleed ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Ionicons
              name={playing ? 'volume-high' : soundOn ? 'volume-medium' : 'volume-mute'}
              size={10}
              color={c.muted}
            />
            <Text
              variant="caps"
              numberOfLines={1}
              style={{ flexShrink: 1, fontSize: 8.5, letterSpacing: 1.2 }}
            >
              {caps}
            </Text>
          </View>
        ) : null}

        {bleed ? (
          <Tap
            onPress={() => router.push(`/sound/${track.id}`)}
            accessibilityLabel="Open this sound"
          >
            {/* Stretch, not shrink to fit: a long song title has to shorten
                inside the row instead of pushing the row off a narrow phone.
                Three lines, so the whole title is read on a phone rather than
                cut at the ellipsis. */}
            <View style={{ minWidth: 0 }}>
              <Text
                numberOfLines={3}
                style={{ fontFamily: fonts.medium, fontSize: 13.5, color: c.ink }}
              >
                {track.title}
              </Text>
              <Text variant="meta" numberOfLines={2} style={{ fontSize: 11.5 }}>
                {track.artist}
                {uses > 0
                  ? ` · ${uses} ${uses === 1 ? 'post carries this' : 'posts carry this'}`
                  : ''}
              </Text>
            </View>
          </Tap>
        ) : (
          <>
            <Text
              numberOfLines={2}
              style={{ fontFamily: fonts.medium, fontSize: 13.5, color: c.ink }}
            >
              {track.title}
            </Text>
            <Text variant="meta" numberOfLines={2} style={{ fontSize: 11.5 }}>
              {track.artist}
            </Text>
          </>
        )}

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            marginTop: 4,
          }}
        >
          <View
            style={{
              flex: 1,
              height: 3,
              borderRadius: 2,
              backgroundColor: c.hairlineStrong,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                width: `${progress * 100}%`,
                height: 3,
                borderRadius: 2,
                backgroundColor: c.accent,
              }}
            />
          </View>
          <Text variant="meta" style={{ fontSize: 9.5, letterSpacing: 0.3 }}>
            {clock(status.currentTime)} / {clock(status.duration || 30)}
          </Text>
        </View>
      </View>

      <Tap onPress={press} accessibilityLabel={playing ? 'Pause song' : 'Play song'}>
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            backgroundColor: track.previewUrl ? c.accent : c.bgAlt,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {waiting ? (
            <ActivityIndicator size="small" color={c.onAccent} />
          ) : (
            <Ionicons
              name={!track.previewUrl ? 'open-outline' : playing ? 'pause' : 'play'}
              size={16}
              color={track.previewUrl ? c.onAccent : c.muted}
            />
          )}
        </View>
      </Tap>

      {onRemove ? (
        <Tap onPress={onRemove} accessibilityLabel="Remove song">
          <View style={{ padding: 4 }}>
            <Ionicons name="close" size={16} color={c.muted} />
          </View>
        </Tap>
      ) : null}
    </View>
  );
}

/** Search, preview, attach. Used by the composer and by editing a post. */
export function MusicPickerSheet({
  visible,
  onClose,
  onSelect,
}: {
  visible: boolean;
  onClose: () => void;
  onSelect: (track: MusicTrack) => void;
}) {
  const { c } = useTheme();
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<MusicTrack[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const player = useAudioPlayer();
  const status = useAudioPlayerStatus(player);
  const [previewId, setPreviewId] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      releasePlayback('picker', player);
      setPreviewId(null);
    }
  }, [visible, player]);

  const search = async (value?: string) => {
    const query = (value ?? term).trim();
    if (!query) return;
    setTerm(query);
    setBusy(true);
    setError(null);
    try {
      const found = await searchMusic(query);
      setResults(found);
      if (found.length === 0) setError('Nothing came back. Try the artist instead.');
    } catch {
      setError('The catalogue did not answer. You can still write without a song.');
    } finally {
      setBusy(false);
    }
  };

  const preview = (track: MusicTrack) => {
    if (!track.previewUrl) return;
    if (previewId === track.id && status.playing) {
      releasePlayback('picker', player);
      return;
    }
    claimPlayback('picker', player);
    player.replace({ uri: track.previewUrl });
    player.play();
    setPreviewId(track.id);
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Attach a song"
      subtitle="Search real recordings. A 30-second excerpt plays here; the post keeps the song, never the file."
    >
      <View style={{ gap: 12 }}>
        <Field
          value={term}
          onChangeText={setTerm}
          placeholder="A song that was theirs"
          returnKeyType="search"
          onSubmitEditing={() => search()}
          autoCorrect={false}
        />

        <View style={{ flexDirection: 'row', gap: 7, flexWrap: 'wrap' }}>
          {MUSIC_PROMPTS.map((prompt) => (
            <Tap key={prompt} onPress={() => search(prompt)}>
              <View
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: radius.pill,
                  backgroundColor: c.surfaceAlt,
                }}
              >
                <Text style={{ fontFamily: fonts.medium, fontSize: 11.5, color: c.inkSoft }}>
                  {prompt}
                </Text>
              </View>
            </Tap>
          ))}
        </View>

        {busy ? (
          <View style={{ alignItems: 'center', paddingVertical: 22 }}>
            <ActivityIndicator color={c.accent} />
          </View>
        ) : null}

        {error && !busy ? (
          <Text variant="meta" style={{ color: c.danger }}>
            {error}
          </Text>
        ) : null}

        {!busy && results.length > 0 ? (
          <View style={{ gap: 4, maxHeight: 320 }}>
            {results.map((track) => {
              const isPreviewing = previewId === track.id && status.playing;
              return (
                <View
                  key={track.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    paddingVertical: 7,
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: c.hairline,
                  }}
                >
                  <Tap
                    onPress={() => {
                      releasePlayback('picker', player);
                      onSelect(track);
                      onClose();
                    }}
                    style={{ flex: 1 }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      {track.artworkUrl ? (
                        <Image
                          source={{ uri: track.artworkUrl }}
                          style={{ width: 40, height: 40, borderRadius: radius.xs }}
                          contentFit="cover"
                        />
                      ) : (
                        <View
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: radius.xs,
                            backgroundColor: c.surfaceAlt,
                          }}
                        />
                      )}
                      <View style={{ flex: 1 }}>
                        <Text
                          numberOfLines={1}
                          style={{ fontFamily: fonts.medium, fontSize: 13.5, color: c.ink }}
                        >
                          {track.title}
                        </Text>
                        <Text variant="meta" numberOfLines={1} style={{ fontSize: 11.5 }}>
                          {track.artist}
                        </Text>
                      </View>
                    </View>
                  </Tap>

                  <Tap
                    onPress={() => preview(track)}
                    disabled={!track.previewUrl}
                    accessibilityLabel={isPreviewing ? 'Pause excerpt' : 'Play excerpt'}
                  >
                    <View
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: 15,
                        backgroundColor: c.accentSoft,
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: track.previewUrl ? 1 : 0.4,
                      }}
                    >
                      <Ionicons
                        name={isPreviewing ? 'pause' : 'play'}
                        size={13}
                        color={c.accent}
                      />
                    </View>
                  </Tap>
                </View>
              );
            })}
          </View>
        ) : null}

        <Button label="Close" variant="ghost" onPress={onClose} />
      </View>
    </Sheet>
  );
}

/** Compact "add a song" affordance for the composer and the editor. */
export function AttachMusicButton({ onPress }: { onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Tap onPress={onPress}>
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
        }}
      >
        <Ionicons name="musical-notes-outline" size={14} color={c.inkSoft} />
        <Text style={{ fontFamily: fonts.medium, fontSize: 12.5, color: c.inkSoft }}>
          Song
        </Text>
      </View>
    </Tap>
  );
}
