import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { circleChannel } from '../../src/chat/channel';
import { dayKey, dayLabel, stamp } from '../../src/chat/format';
import { CHAT_SKINS, DEFAULT_SKIN, skinOf } from '../../src/chat/skins';
import { useCall } from '../../src/chat/useCall';
import { useThread } from '../../src/chat/useThread';
import { circleLink } from '../../src/links';
import { pickMedia } from '../../src/media';
import { api, mediaSrc, type NetCircle } from '../../src/net';
import { authorOf, useApp } from '../../src/store';
import { fonts, radius, space, useTheme, useViewport } from '../../src/theme';
import type { Author, Circle, Message } from '../../src/types';
import { CallSheet } from '../../src/ui/CallSheet';
import { useKeyboardLift } from '../../src/ui/keyboard';
import { MediaFrame } from '../../src/ui/Media';
import { SideRail } from '../../src/ui/SideRail';
import {
  Avatar,
  Button,
  DetailHeader,
  Divider,
  EmptyState,
  Field,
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
];

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const circle = useApp((s) =>
    s.circles.find((x) => x.id === (typeof id === 'string' ? id : '')),
  );

  if (!circle) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
        <DetailHeader onBack={() => router.back()} title="Circle" />
        <EmptyState
          icon="people-outline"
          title="This circle closed"
          body="Rooms open and close as the people in them need."
        />
      </View>
    );
  }

  if (circle.visibility === 'private' && !circle.joined) {
    return <InviteOnly circle={circle} />;
  }

  return <CircleThread circle={circle} />;
}

function InviteOnly({ circle }: { circle: Circle }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <DetailHeader onBack={() => router.back()} title="Invite only" />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 10 }}>
        <View
          style={{
            width: 66,
            height: 66,
            borderRadius: 33,
            backgroundColor: c.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 6,
          }}
        >
          <Ionicons name="lock-closed" size={26} color={c.accent} />
        </View>
        <Text center style={{ fontFamily: fonts.display, fontSize: 25, color: c.ink }}>
          {circle.name}
        </Text>
        <Text variant="body" center style={{ maxWidth: 380 }}>
          This room is held by the family who opened it. Someone inside has to
          bring you in, with a link or with your name.
        </Text>
        <Button
          label="Back to circles"
          variant="secondary"
          onPress={() => router.replace('/circles')}
          style={{ marginTop: 8 }}
        />
      </View>
    </View>
  );
}

function CircleThread({ circle }: { circle: Circle }) {
  const { c, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide, contentMax, width } = useViewport();
  const lift = useKeyboardLift();

  const me = useApp((s) => s.me);
  const authors = useApp((s) => s.authors);
  const updateCircle = useApp((s) => s.updateCircle);
  const addCircleMembers = useApp((s) => s.addCircleMembers);
  const joinCircle = useApp((s) => s.joinCircle);

  const admin = circle.createdBy === me.id;
  const memberIds = circle.memberIds ?? [
    ...new Set([...circle.messages.map((m) => m.authorId), me.id]),
  ];
  const members = memberIds
    .map((memberId) => authors[memberId])
    .filter((person): person is Author => Boolean(person));
  const others = members.filter((person) => person.id !== me.id);

  const channel = circleChannel(circle.id);
  const onCircle = useCallback(
    (net: NetCircle) => {
      updateCircle(circle.id, {
        name: net.name,
        blurb: net.blurb,
        background: net.background,
        visibility: net.visibility,
        memberIds: Object.keys(net.members),
        createdBy:
          net.adminId === me.id || net.adminId === 'host'
            ? circle.createdBy
            : net.adminId,
      });
    },
    [circle.createdBy, circle.id, me.id, updateCircle],
  );

  const { messages, online, reads, onlinePeople, error, send, react, reload } =
    useThread({
      channel,
      seed: circle.messages,
      circleId: circle.id,
      onCircle,
    });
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
  const [infoOpen, setInfoOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [callOpen, setCallOpen] = useState(false);
  const [reacting, setReacting] = useState<Message | null>(null);
  const [nameDraft, setNameDraft] = useState(circle.name);
  const [invited, setInvited] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const synced = useRef(false);
  const skin = skinOf(circle.background ?? DEFAULT_SKIN);
  const wall = dark ? skin.night : skin.colors;

  // The service learns what this room is the first time anyone opens it. From
  // then on it is the shared copy, which is what lets a grandma on a phone and
  // a brother on a laptop sit in the same room.
  useEffect(() => {
    if (synced.current) return;
    synced.current = true;
    api
      .syncCircle({
        id: circle.id,
        name: circle.name,
        blurb: circle.blurb,
        hue: circle.hue,
        background: circle.background ?? DEFAULT_SKIN,
        visibility: circle.visibility ?? 'public',
        adminId: circle.createdBy ?? 'host',
        members: members.map((person) => ({
          id: person.id,
          name: person.name,
          hue: person.hue,
        })),
      })
      .catch(() => {});
    // Deliberately once per room; later edits go through their own calls.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [circle.id]);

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

  const lastMine = [...messages].reverse().find((m) => m.authorId === me.id);
  const seenBy = lastMine
    ? others.filter((person) => {
        const at = reads[person.id];
        return at && new Date(at).getTime() >= new Date(lastMine.createdAt).getTime();
      }).length
    : 0;

  const callPeople = call.peers
    .map((personId) => authors[personId])
    .filter((person): person is Author => Boolean(person));

  const startCall = () => {
    setCallOpen(true);
    void call.join();
    others.forEach((person) => void call.ring(person.id));
  };

  const saveName = () => {
    const clean = nameDraft.trim();
    if (!clean) return;
    updateCircle(circle.id, { name: clean });
    api.editCircle(circle.id, me.id, { name: clean }).catch(() => {});
    setRenameOpen(false);
  };

  const chooseWall = (key: string) => {
    if (!admin) return;
    updateCircle(circle.id, { background: key });
    api.editCircle(circle.id, me.id, { background: key }).catch(() => {});
  };

  const setVisibility = (visibility: 'public' | 'private') => {
    if (!admin || circle.visibility === visibility) return;
    updateCircle(circle.id, { visibility });
    api.editCircle(circle.id, me.id, { visibility }).catch(() => {});
  };

  const invite = (person: Author) => {
    addCircleMembers(circle.id, [person.id]);
    setInvited((was) => new Set(was).add(person.id));
    api
      .invite(circle.id, me.id, {
        id: person.id,
        name: person.name,
        hue: person.hue,
      })
      .catch(() => {});
  };

  const link = circleLink(circle.id);
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard can refuse. The link is still on screen to select.
    }
  };
  const shareLink = async () => {
    try {
      await Share.share({
        message: `${circle.name} on Still With Me. A room I am in. ${link}`,
        url: link,
      });
    } catch {
      // A cancelled share is not a failure.
    }
  };

  const invitable = Object.values(authors)
    .filter(
      (person) => person.id !== me.id && !memberIds.includes(person.id) && !person.anonymous,
    )
    .slice(0, 10);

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
            onPress={() => setInfoOpen(true)}
            style={{ flex: 1 }}
            accessibilityLabel={`Details for ${circle.name}`}
          >
            <View style={{ gap: 1 }}>
              <Text
                numberOfLines={1}
                style={{ fontFamily: fonts.medium, fontSize: 15.5, color: c.ink }}
              >
                {circle.name}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                {circle.visibility === 'private' ? (
                  <Ionicons name="lock-closed" size={10} color={c.muted} />
                ) : null}
                <Text variant="meta" style={{ fontSize: 11.5 }}>
                  {members.length} in this room
                  {circle.visibility === 'private' ? ' · Invite only' : ''}
                  {admin ? ' · You host' : ''}
                </Text>
              </View>
            </View>
          </Tap>
          <IconTap icon="call-outline" label="Call this circle" onPress={startCall} />
          <IconTap
            icon="information-circle-outline"
            label="Circle details"
            onPress={() => setInfoOpen(true)}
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
            gap: 7,
            paddingHorizontal: 16,
            paddingVertical: 7,
            width: '100%',
            maxWidth: contentMax,
            alignSelf: 'center',
            backgroundColor: dark ? 'rgba(8,14,12,0.42)' : 'rgba(255,255,255,0.5)',
          }}
        >
          <Ionicons
            name={
              circle.visibility === 'private'
                ? 'lock-closed'
                : 'shield-checkmark-outline'
            }
            size={11}
            color={c.sage}
          />
          <Text variant="meta" style={{ flex: 1, fontSize: 11, lineHeight: 16 }}>
            {circle.visibility === 'private'
              ? 'Invite only. Only the people brought in can read or write here.'
              : 'This room stays in this room. Nothing here reaches the feed.'}{' '}
            Hold a message to react.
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
                <Text variant="body" center style={{ marginTop: space.xl }}>
                  No one has spoken here yet. You can be the first.
                </Text>
              ) : null}

              {messages.map((message, index) => {
                const previous = messages[index - 1];
                const newDay =
                  !previous ||
                  dayKey(previous.createdAt) !== dayKey(message.createdAt);
                const showName =
                  !previous || newDay || previous.authorId !== message.authorId;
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

                    <CircleBubble
                      message={message}
                      meId={me.id}
                      mine={isMine}
                      author={author}
                      showName={showName}
                      width={width}
                      seenLabel={
                        isLastMine
                          ? seenBy > 0
                            ? `Seen by ${seenBy}`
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
                  {attachment.kind === 'video'
                    ? 'A video is ready to send'
                    : 'A photo is ready to send'}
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
                  placeholder={
                    width < 560
                      ? 'Write to the room…'
                      : 'Say it plainly. No one here needs polish.'
                  }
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
                    backgroundColor: draft.trim() || attachment ? c.accent : c.surfaceAlt,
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
          title="Share something with the room"
          subtitle="A photo or a short video. It stays inside this circle."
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
          visible={infoOpen}
          onClose={() => setInfoOpen(false)}
          title={circle.name}
          subtitle={circle.blurb}
        >
          <ScrollView style={{ maxHeight: 470 }} showsVerticalScrollIndicator={false}>
            <View style={{ gap: 14, paddingBottom: space.md }}>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Ionicons
                  name={circle.visibility === 'private' ? 'lock-closed' : 'earth-outline'}
                  size={14}
                  color={c.muted}
                />
                <Text variant="meta">
                  {circle.visibility === 'private'
                    ? 'Invite only. Only the people brought in can enter.'
                    : 'Open to the people here. Anyone can step in.'}
                </Text>
              </View>

              {admin ? (
                <View style={{ gap: 6 }}>
                  <Button
                    label="Edit the room name"
                    icon="pencil-outline"
                    variant="secondary"
                    onPress={() => {
                      setNameDraft(circle.name);
                      setRenameOpen(true);
                    }}
                    full
                  />
                  <Text variant="meta" style={{ lineHeight: 18 }}>
                    The name is the one thing everyone sees before they come in.
                    You can change it as often as the room changes.
                  </Text>
                </View>
              ) : null}

              <View>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 8,
                  }}
                >
                  <Text variant="caps">The wall</Text>
                  <Text variant="meta" style={{ fontSize: 10.5 }}>
                    {admin ? skin.label : `${skin.label}, chosen by the host`}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
                  {CHAT_SKINS.map((item) => {
                    const active = item.key === skin.key;
                    return (
                      <Tap
                        key={item.key}
                        onPress={() => chooseWall(item.key)}
                        disabled={!admin}
                        style={{ width: '22%' }}
                        accessibilityLabel={
                          admin ? `Set the ${item.label} wall` : `${item.label} wall`
                        }
                      >
                        <View style={{ gap: 4 }}>
                          <LinearGradient
                            colors={dark ? item.night : item.colors}
                            style={{
                              height: 42,
                              borderRadius: radius.sm,
                              borderWidth: active ? 2 : 1,
                              borderColor: active ? c.accent : c.hairline,
                            }}
                          />
                          <Text
                            style={{
                              fontFamily: active ? fonts.semibold : fonts.medium,
                              fontSize: 9.5,
                              color: active ? c.accent : c.muted,
                            }}
                          >
                            {item.label}
                          </Text>
                        </View>
                      </Tap>
                    );
                  })}
                </View>
                {!admin ? (
                  <Text variant="meta" style={{ marginTop: 6, lineHeight: 17 }}>
                    Only the host can repaint a room, so everyone is looking at
                    the same colour.
                  </Text>
                ) : null}
              </View>

              {admin ? (
                <View style={{ gap: 8 }}>
                  <Text variant="caps">Who can come in</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {(['public', 'private'] as const).map((value) => {
                      const active =
                        (circle.visibility ?? 'public') === value;
                      return (
                        <Tap
                          key={value}
                          onPress={() => setVisibility(value)}
                          style={{ flex: 1 }}
                          accessibilityLabel={
                            value === 'public' ? 'Open the circle' : 'Make the circle invite only'
                          }
                        >
                          <View
                            style={{
                              gap: 3,
                              padding: 11,
                              borderRadius: radius.md,
                              borderWidth: 1.5,
                              borderColor: active ? c.accent : c.hairline,
                              backgroundColor: active ? c.accentSoft : c.surfaceAlt,
                            }}
                          >
                            <Ionicons
                              name={value === 'public' ? 'earth-outline' : 'lock-closed-outline'}
                              size={15}
                              color={active ? c.accent : c.inkSoft}
                            />
                            <Text
                              style={{
                                fontFamily: fonts.semibold,
                                fontSize: 12,
                                color: active ? c.accent : c.ink,
                              }}
                            >
                              {value === 'public' ? 'Open' : 'Invite only'}
                            </Text>
                            <Text variant="meta" style={{ lineHeight: 16 }}>
                              {value === 'public'
                                ? 'Anyone here can find it and step in.'
                                : 'Only people brought in by a member.'}
                            </Text>
                          </View>
                        </Tap>
                      );
                    })}
                  </View>
                  <Text variant="meta" style={{ lineHeight: 18 }}>
                    A family can make a room private when they do not want the
                    rest of the village walking through it.
                  </Text>
                </View>
              ) : null}

              <Divider />

              <View style={{ gap: 8 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <Text variant="caps">In the room</Text>
                  <Text variant="meta">{members.length} you can see</Text>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {members.map((person) => (
                    <View
                      key={person.id}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        paddingRight: 4,
                      }}
                    >
                      <Avatar
                        name={person.name}
                        hue={person.hue}
                        anonymous={person.anonymous}
                        photo={person.avatar}
                        size={26}
                      />
                      <Text
                        numberOfLines={1}
                        style={{
                          fontFamily: fonts.medium,
                          fontSize: 12,
                          color: c.inkSoft,
                          maxWidth: 120,
                        }}
                      >
                        {person.name}
                        {person.id === circle.createdBy ? ' · host' : ''}
                      </Text>
                    </View>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 2 }}>
                  <Button
                    label="Invite people"
                    icon="person-add-outline"
                    size="sm"
                    onPress={() => {
                      setInfoOpen(false);
                      setInviteOpen(true);
                    }}
                    grow
                  />
                  <Button
                    label="Call the room"
                    icon="call-outline"
                    size="sm"
                    variant="secondary"
                    onPress={() => {
                      setInfoOpen(false);
                      startCall();
                    }}
                    grow
                  />
                </View>
              </View>

              <Divider />

              <View style={{ gap: 8 }}>
                <Text variant="caps">The door</Text>
                <View
                  style={{
                    padding: 10,
                    borderRadius: radius.sm,
                    backgroundColor: c.surfaceAlt,
                    borderWidth: 1,
                    borderColor: c.hairline,
                  }}
                >
                  <Text
                    selectable
                    style={{ fontFamily: fonts.body, fontSize: 12, color: c.inkSoft }}
                  >
                    {link}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button
                    label={copied ? 'Copied' : 'Copy the link'}
                    icon={copied ? 'checkmark' : 'link-outline'}
                    size="sm"
                    variant="secondary"
                    onPress={() => void copyLink()}
                    grow
                  />
                  <Button
                    label="Share it"
                    icon="share-outline"
                    size="sm"
                    variant="secondary"
                    onPress={() => void shareLink()}
                    grow
                  />
                </View>
                <Text variant="meta" style={{ lineHeight: 18 }}>
                  Every member can hand this link to someone they trust. In a
                  private room it is the only way in.
                </Text>
              </View>

              <Divider />

              <View style={{ gap: 9 }}>
                <Button
                  label={circle.joined ? 'Leave this circle' : 'Join this circle'}
                  variant={circle.joined ? 'tonal' : 'primary'}
                  onPress={() => {
                    if (circle.joined) {
                      api.leaveCircle(circle.id, me.id).catch(() => {});
                      joinCircle(circle.id);
                      setInfoOpen(false);
                      router.back();
                    } else {
                      joinCircle(circle.id);
                      api
                        .joinCircle(circle.id, {
                          id: me.id,
                          name: me.name,
                          hue: me.hue,
                        })
                        .catch(() => {});
                    }
                  }}
                  full
                />
                <Button
                  label="Report something in here"
                  variant="ghost"
                  icon="flag-outline"
                  onPress={() => {
                    setInfoOpen(false);
                    router.push('/crisis');
                  }}
                  full
                />
              </View>
            </View>
          </ScrollView>
        </Sheet>

        <Sheet
          visible={renameOpen}
          onClose={() => setRenameOpen(false)}
          title="What is this room called?"
          subtitle="The name does not have to explain the room. It only has to be true."
        >
          <View style={{ gap: 12 }}>
            <Field
              label="Room name"
              value={nameDraft}
              onChangeText={setNameDraft}
              maxLength={60}
              placeholder={circle.name}
              autoFocus
            />
            <View style={{ flexDirection: 'row', gap: 9 }}>
              <Button
                label="Save the name"
                onPress={saveName}
                disabled={!nameDraft.trim()}
                grow
              />
              <Button label="Keep it" variant="ghost" onPress={() => setRenameOpen(false)} />
            </View>
          </View>
        </Sheet>

        <Sheet
          visible={inviteOpen}
          onClose={() => setInviteOpen(false)}
          title="Bring someone in"
          subtitle="Any member can do this. A private room trusts the people already inside."
        >
          <View style={{ gap: 10, paddingBottom: space.md }}>
            {invitable.length === 0 ? (
              <Text variant="body">Everyone here is already in this room.</Text>
            ) : (
              invitable.map((person) => {
                const already = invited.has(person.id);
                return (
                  <View
                    key={person.id}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
                  >
                    <Avatar
                      name={person.name}
                      hue={person.hue}
                      anonymous={person.anonymous}
                      photo={person.avatar}
                      size={34}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: fonts.medium, fontSize: 13.5, color: c.ink }}>
                        {person.name}
                      </Text>
                      <Text variant="meta" numberOfLines={1}>
                        {person.relation}
                      </Text>
                    </View>
                    <Button
                      label={already ? 'Invited' : 'Invite'}
                      size="sm"
                      variant={already ? 'tonal' : 'secondary'}
                      disabled={already}
                      onPress={() => invite(person)}
                    />
                  </View>
                );
              })
            )}
            <Button
              label="Copy the invite link"
              icon="link-outline"
              variant="ghost"
              onPress={() => void copyLink()}
              full
            />
          </View>
        </Sheet>

        <CallSheet
          visible={callOpen || Boolean(call.incoming)}
          title={circle.name}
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

function CircleBubble({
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
  const hasMedia = Boolean(message.mediaUrl) && message.kind !== 'text';
  const mediaWidth = Math.min(250, Math.max(190, width * 0.58));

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
            marginLeft: 33,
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
