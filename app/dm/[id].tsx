import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dmChannel } from '../../src/chat/channel';
import { DM_SEEDS } from '../../src/chat/dmSeed';
import { dayKey, dayLabel, stamp } from '../../src/chat/format';
import { CHAT_SKINS, DEFAULT_SKIN, skinOf } from '../../src/chat/skins';
import { useCall } from '../../src/chat/useCall';
import { useThread } from '../../src/chat/useThread';
import { pickMedia } from '../../src/media';
import { mediaSrc } from '../../src/net';
import { authorOf, useApp } from '../../src/store';
import { fonts, radius, space, useTheme, useViewport } from '../../src/theme';
import type { Author, Message } from '../../src/types';
import { CallSheet } from '../../src/ui/CallSheet';
import { useKeyboardLift } from '../../src/ui/keyboard';
import { MediaFrame } from '../../src/ui/Media';
import { SideRail } from '../../src/ui/SideRail';
import {
  Avatar,
  Button,
  EmptyState,
  IconTap,
  Sheet,
  Tap,
  Text,
} from '../../src/ui/primitives';

const REACTIONS = ['🕯️', '🤍', '🙏', '😢', '❤️', '🌿'];

const EMOJI = [
  '🕯️', '🤍', '🌿', '🙏', '😢', '💔',
  '❤️', '🌻', '☀️', '🌙', '✨', '🫂',
  '😌', '😔', '😭', '🥲', '🙂', '😅',
  '💐', '🎈', '🧸', '📷', '🎵', '🌧️',
];

export default function DmScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const me = useApp((s) => s.me);
  const authors = useApp((s) => s.authors);

  const peerId = typeof id === 'string' ? id : '';
  const peer = authors[peerId];

  if (!peer || peerId === me.id) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
        <View style={{ padding: 12 }}>
          <IconTap icon="chevron-back" label="Go back" onPress={() => router.back()} />
        </View>
        <EmptyState
          icon="chatbubble-ellipses-outline"
          title="This thread is quiet"
          body="There is no one on the other end of this address."
        />
      </View>
    );
  }

  return <DmThread peer={peer} />;
}

function DmThread({ peer }: { peer: Author }) {
  const { c, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide, contentMax, width } = useViewport();
  const lift = useKeyboardLift();

  const me = useApp((s) => s.me);
  const authors = useApp((s) => s.authors);
  const openDm = useApp((s) => s.openDm);
  const noteDm = useApp((s) => s.noteDm);
  const setChatSkin = useApp((s) => s.setChatSkin);
  const savedSkin = useApp((s) => s.chatSkins[dmChannel(s.me.id, peer.id)]);

  const channel = dmChannel(me.id, peer.id);
  const seed = DM_SEEDS[peer.id] ?? [];

  const { messages, online, reads, onlinePeople, error, send, react, reload } =
    useThread({ channel, seed });
  const call = useCall(channel);

  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<null | {
    uri: string;
    kind: 'image' | 'video';
    width?: number;
    height?: number;
  }>(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [wallOpen, setWallOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [callOpen, setCallOpen] = useState(false);
  const [reacting, setReacting] = useState<Message | null>(null);

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const skinKey = savedSkin ?? DEFAULT_SKIN;
  const skin = skinOf(skinKey);
  const wall = dark ? skin.night : skin.colors;

  useEffect(() => {
    openDm(peer.id);
  }, [openDm, peer.id]);

  const last = messages[messages.length - 1];
  useEffect(() => {
    if (last) noteDm(peer.id, last);
  }, [last, noteDm, peer.id]);

  const scrollDown = (animated = true) => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated }), 80);
  };

  const sendNow = async () => {
    const body = draft.trim();
    if (!body && !attachment) return;
    setDraft('');
    const media = attachment;
    setAttachment(null);
    scrollDown();
    await send({
      body,
      mediaUri: media?.uri,
      mediaKind: media?.kind,
      mediaWidth: media?.width,
      mediaHeight: media?.height,
    });
  };

  const choose = async (kind: 'image' | 'video') => {
    setAttachOpen(false);
    const picked = await pickMedia(kind, 1);
    const item = picked[0];
    if (item) {
      setAttachment({
        uri: item.uri,
        kind,
        width: item.width,
        height: item.height,
      });
    }
  };

  const peerOnline = onlinePeople.includes(peer.id);
  const peerRead = Object.entries(reads)
    .filter(([userId]) => userId !== me.id)
    .reduce((latest, [, at]) => Math.max(latest, new Date(at).getTime()), 0);

  const mine = messages.filter((m) => m.authorId === me.id);
  const lastMine = mine[mine.length - 1];
  const seenAt =
    lastMine && peerRead >= new Date(lastMine.createdAt).getTime()
      ? new Date(peerRead)
      : null;

  const callPeople = call.peers
    .map((id) => authors[id])
    .filter((a): a is Author => Boolean(a));

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.bg }}>
      {isWide ? <SideRail /> : null}
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: 10,
            paddingVertical: 6,
            width: '100%',
            maxWidth: contentMax,
            alignSelf: 'center',
            backgroundColor: c.surfaceVeil,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: c.hairline,
          }}
        >
          <IconTap icon="chevron-back" onPress={() => router.back()} label="Go back" />
          <Tap
            onPress={() => setDetailsOpen(true)}
            style={{ flex: 1 }}
            accessibilityLabel={`Details for the thread with ${peer.name}`}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Avatar
                name={peer.name}
                hue={peer.hue}
                anonymous={peer.anonymous}
                photo={peer.avatar}
                size={36}
              />
              <View style={{ gap: 1 }}>
                <Text
                  numberOfLines={1}
                  style={{ fontFamily: fonts.medium, fontSize: 15.5, color: c.ink }}
                >
                  {peer.name}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: peerOnline ? c.sage : c.muted,
                    }}
                  />
                  <Text variant="meta" style={{ fontSize: 11.5 }}>
                    {peerOnline
                      ? 'Here with you now'
                      : peer.relation || 'A private thread'}
                  </Text>
                </View>
              </View>
            </View>
          </Tap>
          <IconTap
            icon="call-outline"
            label={`Call ${peer.name}`}
            onPress={() => {
              setCallOpen(true);
              void call.join();
              void call.ring(peer.id);
            }}
          />
          <IconTap
            icon="color-palette-outline"
            label="Change this wall"
            onPress={() => setWallOpen(true)}
          />
          <IconTap
            icon="information-circle-outline"
            label="Thread details"
            onPress={() => setDetailsOpen(true)}
          />
        </View>

        {error ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingHorizontal: 16,
              paddingVertical: 8,
              backgroundColor: c.surfaceAlt,
            }}
          >
            <Ionicons name="cloud-offline-outline" size={14} color={c.muted} />
            <Text variant="meta" style={{ flex: 1 }}>
              Saved on this device. The shared room is not answering.
            </Text>
            <Tap onPress={() => void reload()}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: c.accent }}>
                Try again
              </Text>
            </Tap>
          </View>
        ) : null}

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            paddingHorizontal: 16,
            paddingVertical: 7,
            width: '100%',
            maxWidth: contentMax,
            alignSelf: 'center',
            backgroundColor: dark ? 'rgba(8,14,12,0.42)' : 'rgba(255,255,255,0.5)',
          }}
        >
          <Ionicons name="lock-closed" size={10} color={c.muted} />
          <Text variant="meta" style={{ fontSize: 11, textAlign: 'center' }}>
            Only the two of you. Hold a message to react.
          </Text>
        </View>

        <KeyboardAvoidingView
          style={[{ flex: 1 }, lift ? { paddingBottom: lift } : null]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={8}
        >
          <View style={{ flex: 1 }}>
            <LinearGradient
              colors={wall}
              start={{ x: 0.1, y: 0 }}
              end={{ x: 0.9, y: 1 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <ScrollView
              ref={scrollRef}
              style={{ flex: 1 }}
              contentContainerStyle={{
                padding: isWide ? 28 : 16,
                gap: 2,
                width: '100%',
                maxWidth: contentMax,
                alignSelf: 'center',
                paddingBottom: space.xl,
              }}
              onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
              showsVerticalScrollIndicator={false}
            >
              {messages.length === 0 ? (
                <View style={{ paddingTop: space.xl, gap: 6 }}>
                  <Text variant="body" center>
                    No words here yet. You can start with something small.
                  </Text>
                </View>
              ) : null}

              {messages.map((message, index) => {
                const previous = messages[index - 1];
                const newDay = !previous || dayKey(previous.createdAt) !== dayKey(message.createdAt);
                const showName =
                  !previous ||
                  newDay ||
                  previous.authorId !== message.authorId;
                const author = authorOf(authors, message.authorId);
                const isMine = message.authorId === me.id;
                const isLastMine = lastMine?.id === message.id;
                return (
                  <View key={message.id}>
                    {newDay ? (
                      <View
                        style={{
                          alignSelf: 'center',
                          paddingHorizontal: 11,
                          paddingVertical: 5,
                          borderRadius: radius.pill,
                          backgroundColor: dark
                            ? 'rgba(8,14,12,0.55)'
                            : 'rgba(255,255,255,0.72)',
                          marginTop: space.md,
                          marginBottom: space.sm,
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: fonts.medium,
                            fontSize: 10.5,
                            color: c.muted,
                          }}
                        >
                          {dayLabel(message.createdAt)}
                        </Text>
                      </View>
                    ) : null}

                    <Bubble
                      message={message}
                      meId={me.id}
                      mine={isMine}
                      author={author}
                      showName={showName}
                      width={width}
                      seenLabel={
                        isLastMine
                          ? seenAt
                            ? `Seen ${stamp(seenAt.toISOString())}`
                            : online
                              ? 'Sent'
                              : 'Saved here'
                          : undefined
                      }
                      onReact={() => setReacting(message)}
                      onToggleReaction={(emoji) => react(message.id, emoji)}
                    />
                  </View>
                );
              })}
            </ScrollView>
          </View>

          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: c.hairline,
              backgroundColor: c.surfaceVeil,
              paddingTop: 9,
              paddingBottom: insets.bottom + 9,
              alignItems: 'center',
            }}
          >
            {attachment ? (
              <View
                style={{
                  width: '100%',
                  maxWidth: contentMax,
                  paddingHorizontal: isWide ? 28 : 16,
                  paddingBottom: 8,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <View style={{ position: 'relative' }}>
                  {attachment.kind === 'image' ? (
                    <Image
                      source={{ uri: attachment.uri }}
                      style={{ width: 58, height: 58, borderRadius: 12 }}
                      contentFit="cover"
                    />
                  ) : (
                    <View
                      style={{
                        width: 58,
                        height: 58,
                        borderRadius: 12,
                        backgroundColor: c.accentSoft,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name="videocam" size={22} color={c.accent} />
                    </View>
                  )}
                  <Tap
                    onPress={() => setAttachment(null)}
                    accessibilityLabel="Remove this attachment"
                    style={{ position: 'absolute', top: -7, right: -7 }}
                  >
                    <View
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: 10,
                        backgroundColor: c.ink,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name="close" size={12} color={c.surface} />
                    </View>
                  </Tap>
                </View>
                <Text variant="meta">
                  {attachment.kind === 'video' ? 'A video is ready to send' : 'A photo is ready to send'}
                </Text>
              </View>
            ) : null}

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-end',
                gap: 6,
                width: '100%',
                maxWidth: contentMax,
                paddingHorizontal: isWide ? 24 : 12,
              }}
            >
              <IconTap
                icon="add"
                label="Add a photo or video"
                onPress={() => setAttachOpen(true)}
              />
              <View
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'flex-end',
                  backgroundColor: c.surface,
                  borderRadius: 22,
                  borderWidth: 1,
                  borderColor: c.hairline,
                  paddingLeft: 6,
                }}
              >
                <Tap
                  onPress={() => setEmojiOpen(true)}
                  accessibilityLabel="Add an emoji"
                  style={{
                    width: 34,
                    height: 42,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="happy-outline" size={20} color={c.muted} />
                </Tap>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  placeholder={`Write to ${peer.name.split(' ')[0]}…`}
                  placeholderTextColor={c.muted}
                  multiline
                  numberOfLines={1}
                  maxLength={800}
                  style={{
                    flex: 1,
                    maxHeight: 120,
                    minHeight: 42,
                    paddingHorizontal: 4,
                    paddingVertical: 10,
                    fontFamily: fonts.body,
                    fontSize: 15,
                    lineHeight: 21,
                    color: c.ink,
                  }}
                />
              </View>
              <Tap onPress={() => void sendNow()} accessibilityLabel="Send">
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 21,
                    backgroundColor:
                      draft.trim() || attachment ? c.accent : c.surfaceAlt,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons
                    name="arrow-up"
                    size={19}
                    color={draft.trim() || attachment ? c.onAccent : c.muted}
                  />
                </View>
              </Tap>
            </View>
          </View>
        </KeyboardAvoidingView>

        <Sheet
          visible={attachOpen}
          onClose={() => setAttachOpen(false)}
          title="Send something to look at"
          subtitle="A photo or a short video. It stays inside this thread."
        >
          <View style={{ gap: 10 }}>
            <Button
              label="A photo"
              icon="image-outline"
              variant="secondary"
              onPress={() => void choose('image')}
              full
            />
            <Button
              label="A video"
              icon="videocam-outline"
              variant="secondary"
              onPress={() => void choose('video')}
              full
            />
          </View>
        </Sheet>

        <Sheet
          visible={emojiOpen}
          onClose={() => setEmojiOpen(false)}
          title="A face for the feeling"
        >
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {EMOJI.map((emoji) => (
              <Tap
                key={emoji}
                onPress={() => {
                  setDraft((was) => `${was}${emoji}`);
                  setEmojiOpen(false);
                }}
                accessibilityLabel={`Add ${emoji}`}
                style={{ padding: 6 }}
              >
                <Text style={{ fontSize: 26 }}>{emoji}</Text>
              </Tap>
            ))}
          </View>
        </Sheet>

        <Sheet
          visible={reacting !== null}
          onClose={() => setReacting(null)}
          title="React to this"
          subtitle="A reaction is a hand on the shoulder, not a comment."
        >
          <View style={{ flexDirection: 'row', gap: 8, paddingBottom: space.md }}>
            {REACTIONS.map((emoji) => {
              const count = reacting?.reactions?.[emoji]?.length ?? 0;
              return (
                <Tap
                  key={emoji}
                  onPress={() => {
                    if (reacting) react(reacting.id, emoji);
                    setReacting(null);
                  }}
                  style={{ flex: 1 }}
                  accessibilityLabel={`React with ${emoji}`}
                >
                  <View
                    style={{
                      alignItems: 'center',
                      gap: 3,
                      paddingVertical: 10,
                      borderRadius: radius.md,
                      backgroundColor: count > 0 ? c.accentSoft : c.surfaceAlt,
                      borderWidth: 1,
                      borderColor: count > 0 ? c.accent : c.hairline,
                    }}
                  >
                    <Text style={{ fontSize: 22 }}>{emoji}</Text>
                    {count > 0 ? (
                      <Text style={{ fontFamily: fonts.medium, fontSize: 10, color: c.accent }}>
                        {count}
                      </Text>
                    ) : null}
                  </View>
                </Tap>
              );
            })}
          </View>
        </Sheet>

        <Sheet
          visible={wallOpen}
          onClose={() => setWallOpen(false)}
          title="The wall for this thread"
          subtitle="Only you see this. Pick a colour that makes the words easier to say."
        >
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {CHAT_SKINS.map((item) => {
              const active = item.key === skinKey;
              return (
                <Tap
                  key={item.key}
                  onPress={() => setChatSkin(channel, item.key)}
                  style={{ width: '22%' }}
                  accessibilityLabel={`${item.label} wall`}
                >
                  <View style={{ gap: 5 }}>
                    <LinearGradient
                      colors={dark ? item.night : item.colors}
                      style={{
                        height: 54,
                        borderRadius: radius.md,
                        borderWidth: active ? 2 : 1,
                        borderColor: active ? c.accent : c.hairline,
                      }}
                    />
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                      {active ? (
                        <Ionicons name="checkmark-circle" size={11} color={c.accent} />
                      ) : null}
                      <Text
                        style={{
                          fontFamily: active ? fonts.semibold : fonts.medium,
                          fontSize: 10.5,
                          color: active ? c.accent : c.muted,
                        }}
                      >
                        {item.label}
                      </Text>
                    </View>
                  </View>
                </Tap>
              );
            })}
          </View>
        </Sheet>

        <Sheet
          visible={detailsOpen}
          onClose={() => setDetailsOpen(false)}
          title={peer.name}
        >
          <View style={{ alignItems: 'center', gap: 6, paddingBottom: space.md }}>
            <Avatar
              name={peer.name}
              hue={peer.hue}
              anonymous={peer.anonymous}
              photo={peer.avatar}
              size={64}
            />
            <Text variant="meta">{peer.relation}</Text>
            {peer.bio ? (
              <Text variant="body" center style={{ fontSize: 13.5, marginTop: 4 }}>
                {peer.bio}
              </Text>
            ) : null}
          </View>
          <View style={{ gap: 9 }}>
            <Button
              label="Call them"
              icon="call-outline"
              variant="secondary"
              onPress={() => {
                setDetailsOpen(false);
                setCallOpen(true);
                void call.join();
                void call.ring(peer.id);
              }}
              full
            />
            <Button
              label="Change the wall"
              icon="color-palette-outline"
              variant="secondary"
              onPress={() => {
                setDetailsOpen(false);
                setWallOpen(true);
              }}
              full
            />
            <Button
              label="See their page"
              icon="person-circle-outline"
              variant="secondary"
              onPress={() => {
                setDetailsOpen(false);
                router.push(`/user/${peer.id}`);
              }}
              full
            />
            <Text variant="meta" center style={{ lineHeight: 18 }}>
              A private thread is between two people. It cannot be searched for,
              and it never appears on your page.
            </Text>
          </View>
        </Sheet>

        <CallSheet
          visible={callOpen || Boolean(call.incoming)}
          title={peer.name}
          people={callPeople}
          status={call.status}
          seconds={call.seconds}
          muted={call.muted}
          error={call.error}
          incoming={call.incoming}
          onClose={() => {
            call.leave();
            setCallOpen(false);
          }}
          onEnd={() => {
            call.leave();
            setCallOpen(false);
          }}
          onToggleMute={call.toggleMute}
          onAccept={() => {
            setCallOpen(true);
            void call.accept();
          }}
          onDecline={() => {
            call.decline();
            setCallOpen(false);
          }}
        />
      </View>
    </View>
  );
}

function Bubble({
  message,
  meId,
  mine,
  author,
  showName,
  width,
  seenLabel,
  onReact,
  onToggleReaction,
}: {
  message: Message;
  meId: string;
  mine: boolean;
  author: Author;
  showName: boolean;
  width: number;
  seenLabel?: string;
  onReact: () => void;
  onToggleReaction: (emoji: string) => void;
}) {
  const { c, dark } = useTheme();
  const reactions = Object.entries(message.reactions ?? {}).filter(
    ([, users]) => users.length > 0,
  );
  const mediaWidth = Math.min(250, Math.max(190, width * 0.58));
  const hasMedia = Boolean(message.mediaUrl) && message.kind !== 'text';

  return (
    <View
      style={{
        alignItems: mine ? 'flex-end' : 'flex-start',
        marginTop: showName ? 10 : 3,
      }}
    >
      {!mine && showName ? (
        <Text
          style={{
            fontFamily: fonts.medium,
            fontSize: 11.5,
            color: dark ? 'rgba(245,240,230,0.66)' : c.muted,
            marginBottom: 3,
            marginLeft: 4,
          }}
        >
          {author.name}
        </Text>
      ) : null}

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-end',
          gap: 6,
          maxWidth: '100%',
        }}
      >
        {!mine ? (
          <View style={{ width: 24 }}>
            {showName ? (
              <Avatar
                name={author.name}
                hue={author.hue}
                anonymous={author.anonymous}
                size={24}
              />
            ) : null}
          </View>
        ) : null}

        <Pressable
          onLongPress={onReact}
          delayLongPress={260}
          accessibilityRole="button"
          accessibilityLabel="Hold to react to this message"
          style={{
            flexShrink: 1,
            maxWidth: '100%',
            backgroundColor: mine ? c.accent : c.surface,
            borderWidth: mine ? 0 : 1,
            borderColor: c.hairline,
            paddingHorizontal: hasMedia ? 5 : 13,
            paddingVertical: hasMedia ? 5 : 9,
            borderRadius: 17,
            borderBottomRightRadius: mine ? 5 : 17,
            borderTopLeftRadius: mine ? 17 : 5,
            gap: 5,
          }}
        >
          {hasMedia ? (
            <MediaFrame
              item={{
                id: message.id,
                kind: message.kind === 'video' ? 'video' : 'image',
                uri: mediaSrc(message.mediaUrl) ?? '',
                width: message.mediaWidth,
                height: message.mediaHeight,
              }}
              aspect={
                message.mediaWidth && message.mediaHeight
                  ? Math.min(
                      Math.max(message.mediaWidth / message.mediaHeight, 0.76),
                      1.8,
                    )
                  : 4 / 3
              }
              showCaption={false}
              style={{ width: mediaWidth, borderRadius: 13 }}
            />
          ) : null}

          {message.body ? (
            <Text
              style={{
                fontFamily: fonts.body,
                fontSize: 15,
                lineHeight: 21.5,
                color: mine ? c.onAccent : c.ink,
                paddingHorizontal: hasMedia ? 7 : 0,
                paddingBottom: hasMedia ? 3 : 0,
              }}
            >
              {message.body}
            </Text>
          ) : null}
        </Pressable>

        {width >= 900 ? (
          <Tap onPress={onReact} accessibilityLabel="React to this message">
            <Ionicons
              name="add-circle-outline"
              size={16}
              color={dark ? 'rgba(245,240,230,0.42)' : c.muted}
            />
          </Tap>
        ) : null}
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 7,
          marginTop: 3,
          marginLeft: mine ? 0 : 33,
          marginRight: mine ? 24 : 0,
        }}
      >
        <Text style={{ fontFamily: fonts.body, fontSize: 10, color: c.muted }}>
          {stamp(message.createdAt)}
        </Text>
        {seenLabel ? (
          <Text
            style={{
              fontFamily: fonts.medium,
              fontSize: 10,
              color: seenLabel.startsWith('Seen') ? c.sage : c.muted,
            }}
          >
            {seenLabel}
          </Text>
        ) : null}
        {message.local ? (
          <Text style={{ fontFamily: fonts.medium, fontSize: 10, color: c.muted }}>
            On this device
          </Text>
        ) : null}
      </View>

      {reactions.length > 0 ? (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 4,
            marginTop: 4,
            marginLeft: mine ? 0 : 33,
          }}
        >
          {reactions.map(([emoji, users]) => (
            <Tap
              key={emoji}
              onPress={() => onToggleReaction(emoji)}
              accessibilityLabel={`React with ${emoji}`}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 3,
                  paddingHorizontal: 7,
                  paddingVertical: 2,
                  borderRadius: radius.pill,
                  backgroundColor: users.includes(meId) ? c.accentSoft : c.surface,
                  borderWidth: 1,
                  borderColor: users.includes(meId) ? c.accent : c.hairline,
                }}
              >
                <Text style={{ fontSize: 12 }}>{emoji}</Text>
                <Text
                  style={{
                    fontFamily: fonts.medium,
                    fontSize: 10,
                    color: users.includes(meId) ? c.accent : c.inkSoft,
                  }}
                >
                  {users.length}
                </Text>
              </View>
            </Tap>
          ))}
        </View>
      ) : null}
    </View>
  );
}
