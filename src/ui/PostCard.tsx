import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ReactNode, useState } from 'react';
import { Share, TextInput, View } from 'react-native';

import { displayLink, postLink } from '../links';
import { commentsLabel, threadOf } from '../comments';
import { authorOf, followerCount, useApp } from '../store';
import { fonts, radius, space, useTheme, useViewport } from '../theme';
import { relativeTime } from '../time';
import { INTENTS, type Comment, type Post, type ReportReason } from '../types';
import { CandleGlyph } from './Candle';
import { CommentHeart, ReplyChip, stampOf } from './Comments';
import { FollowChip, followersLabel } from './Follow';
import { intentStyle } from './intent';
import { MediaGrid } from './Media';
import { MusicRow } from './Music';
import { Avatar, Card, Divider, Sheet, Tap, Text } from './primitives';
import { useOnScreen } from './useOnScreen';

function ActionRow({
  children,
  onPress,
  active,
}: {
  children: ReactNode;
  onPress: () => void;
  active?: boolean;
}) {
  return (
    <Tap onPress={onPress} style={{ flex: 1, minWidth: 0 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 7,
          paddingVertical: 11,
          paddingHorizontal: 2,
          opacity: active ? 1 : 0.88,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, minWidth: 0 }}>
          {children}
        </View>
      </View>
    </Tap>
  );
}

function MenuRow({
  icon,
  label,
  onPress,
  danger,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Tap onPress={onPress}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingVertical: 14,
          borderBottomWidth: 1,
          borderBottomColor: c.hairline,
        }}
      >
        <Ionicons name={icon as never} size={19} color={danger ? c.danger : c.inkSoft} />
        <Text variant="bodyStrong" style={{ color: danger ? c.danger : c.ink }}>
          {label}
        </Text>
      </View>
    </Tap>
  );
}

const REASONS: { key: ReportReason; label: string }[] = [
  { key: 'harassment', label: 'Cruel or harassing' },
  { key: 'scam', label: 'Scam or asking for money' },
  { key: 'graphic', label: 'Graphic images or details' },
  { key: 'unsafe', label: 'Someone may be in danger' },
  { key: 'other', label: 'Something else' },
];

const isMine = (post: Post) => post.authorId === 'me' || post.authorId === 'me-anon';

export function PostCard({
  post,
  clamp = true,
  showComments = true,
  onComment,
}: {
  post: Post;
  clamp?: boolean;
  /** The post page draws its own conversation, so the card leaves it alone. */
  showComments?: boolean;
  /** A comment button the post page can point at its own composer. */
  onComment?: () => void;
}) {
  const { c } = useTheme();
  const { ref: cardRef, onScreen } = useOnScreen();
  const { width, tight } = useViewport();
  const authors = useApp((s) => s.authors);
  const circles = useApp((s) => s.circles);
  const me = useApp((s) => s.me);
  const hideCounts = useApp((s) => s.me.hideCandleCounts);
  const following = useApp((s) => s.following);
  const candle = useApp((s) => s.candle);
  const addComment = useApp((s) => s.addComment);
  const toggleSave = useApp((s) => s.toggleSave);
  const reportPost = useApp((s) => s.reportPost);
  const blockAuthor = useApp((s) => s.blockAuthor);

  const [menu, setMenu] = useState(false);
  const [reasons, setReasons] = useState(false);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<Comment | null>(null);

  const writerMe = authorOf(authors, me.anonymous ? 'me-anon' : 'me');
  // The last two threads, answers included. Every answer to a comment belongs
  // under it; the feed only shortens how many conversations it shows, never
  // what a conversation contains.
  const threads = threadOf(post.comments);
  const preview = threads.roots
    .slice(-2)
    .flatMap((root) => [root, ...threads.repliesOf(root.id)]);
  const replyName = replyTo ? authorOf(authors, replyTo.authorId).name : '';

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    addComment(post.id, text, replyTo?.id);
    setDraft('');
    setReplyTo(null);
  };

  const author = authorOf(authors, post.authorId);
  const intent = INTENTS[post.intent];
  const tone = intentStyle(post.intent, c);
  const circle = post.circleId ? circles.find((x) => x.id === post.circleId) : undefined;
  const mine = isMine(post);
  // Below this the follow chip moves under the name, or the name has nowhere
  // to go and the line under it ends in an ellipsis.
  const narrow = width < 404;
  const actionSize = tight ? 11.5 : 12.5;

  // The row of actions says what a tap does. How many people did it is the
  // quiet line above, so "214 holding space" never has to fit a third of a
  // narrow phone next to two other labels.
  const candleLabel = post.candled ? 'Candle lit' : 'Hold space';

  const commentLabel = commentsLabel(post.comments.length);

  /** One short link, never a file. What a recipient opens is a preview card. */
  const onShare = async () => {
    const url = postLink(post.id);
    const opening = post.body.split('\n')[0].slice(0, 160);
    try {
      await Share.share({
        message: `“${opening}”\n\n${url}\n\nShared from Still With Me · ${displayLink(url)}`,
        url,
      });
    } catch {
      // A cancelled share sheet is not an error.
    }
  };

  const openPost = () => router.push(`/post/${post.id}`);

  return (
    <View ref={cardRef}>
      <Card padded={false} style={{ overflow: 'hidden' }}>
        <View style={{ padding: space.lg, gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: narrow ? 'flex-start' : 'center', gap: 11 }}>
          <Tap
            onPress={() => router.push(`/user/${post.authorId}`)}
            accessibilityLabel="Open this person's page"
          >
            <Avatar
              name={author.name}
              hue={author.hue}
              anonymous={author.anonymous}
              photo={author.avatar}
              size={40}
            />
          </Tap>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Tap
              onPress={() => router.push(`/user/${post.authorId}`)}
              accessibilityLabel="Open this person's page"
              style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
            >
              {/* Two lines, so "Someone who understands" is still a name on
                  the smallest phone rather than "Someone who...". */}
              <Text
                style={{ fontFamily: fonts.medium, fontSize: 14.5, color: c.ink }}
                numberOfLines={2}
              >
                {author.name}
              </Text>
            </Tap>
            {/* Two lines, so a narrow phone never cuts "213 follo...". */}
            <Text variant="meta" numberOfLines={2}>
              {author.relation ? `${author.relation} · ` : ''}
              {followersLabel(followerCount(author, following))} · {relativeTime(post.createdAt)}
              {post.editedAt ? ' · edited' : ''}
            </Text>
            {/* On a narrow phone the chip would squeeze the name to nothing,
                so it drops to its own line and the name keeps the width. */}
            {narrow ? (
              <View style={{ alignSelf: 'flex-start', marginTop: 7 }}>
                <FollowChip authorId={post.authorId} size="sm" />
              </View>
            ) : null}
          </View>
          {narrow ? null : <FollowChip authorId={post.authorId} size="sm" />}
          <Tap onPress={() => setMenu(true)} accessibilityLabel="Post options">
            <View style={{ padding: 6 }}>
              <Ionicons name="ellipsis-horizontal" size={18} color={c.muted} />
            </View>
          </Tap>
        </View>

        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              backgroundColor: tone.bg,
              paddingVertical: 5,
              paddingHorizontal: 10,
              borderRadius: radius.pill,
            }}
          >
            <Ionicons name={intent.icon as never} size={12.5} color={tone.fg} />
            <Text
              style={{
                fontFamily: fonts.semibold,
                fontSize: 11,
                letterSpacing: 0.3,
                color: tone.fg,
              }}
            >
              {intent.short}
            </Text>
          </View>
          {post.childName ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                backgroundColor: c.surfaceAlt,
                paddingVertical: 5,
                paddingHorizontal: 10,
                borderRadius: radius.pill,
              }}
            >
              <Ionicons name="flame-outline" size={12} color={c.muted} />
              <Text style={{ fontFamily: fonts.medium, fontSize: 11, color: c.muted }}>
                for {post.childName}
              </Text>
            </View>
          ) : null}
          {circle ? (
            <View
              style={{
                paddingVertical: 5,
                paddingHorizontal: 10,
                borderRadius: radius.pill,
                backgroundColor: c.surfaceAlt,
              }}
            >
              <Text style={{ fontFamily: fonts.medium, fontSize: 11, color: c.muted }}>
                {circle.name}
              </Text>
            </View>
          ) : null}
        </View>

        {post.body ? (
          <Tap onPress={openPost}>
            <Text
              style={{
                fontFamily: fonts.body,
                fontSize: 15.8,
                lineHeight: 25,
                color: c.ink,
              }}
              numberOfLines={clamp ? 7 : undefined}
            >
              {post.body}
            </Text>
          </Tap>
        ) : null}

        <MediaGrid media={post.media} onPress={openPost} />
      </View>

      {post.music ? (
        <MusicRow track={post.music} bleed active={onScreen} />
      ) : null}

      {/* The summary line every real feed carries: holds and comments at a glance. */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          paddingHorizontal: space.lg,
          paddingTop: 10,
          paddingBottom: 4,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <CandleGlyph lit={post.candled} scale={0.42} />
          {hideCounts ? null : (
            <Text variant="meta" style={{ fontSize: 11.5 }}>
              {post.candleCount.toLocaleString()}
            </Text>
          )}
        </View>
        <Text variant="meta" numberOfLines={1} style={{ flexShrink: 1, fontSize: 11.5 }}>
          {showComments ? commentLabel : null}
        </Text>
      </View>

      <Divider />

      <View style={{ flexDirection: 'row', paddingHorizontal: 6 }}>
        <ActionRow onPress={() => candle(post.id)} active={post.candled}>
          <CandleGlyph lit={post.candled} scale={0.52} />
          <Text
            numberOfLines={1}
            style={{
              flexShrink: 1,
              fontFamily: post.candled ? fonts.medium : fonts.body,
              fontSize: actionSize,
              color: post.candled ? c.ember : c.muted,
            }}
          >
            {candleLabel}
          </Text>
        </ActionRow>

        <ActionRow onPress={onComment ?? openPost}>
          <Ionicons name="chatbubble-ellipses-outline" size={16} color={c.muted} />
          <Text
            numberOfLines={1}
            style={{
              flexShrink: 1,
              fontFamily: fonts.body,
              fontSize: actionSize,
              color: c.muted,
            }}
          >
            Comment
          </Text>
        </ActionRow>

        <ActionRow onPress={onShare}>
          <Ionicons name="share-social-outline" size={17} color={c.muted} />
          <Text
            numberOfLines={1}
            style={{
              flexShrink: 1,
              fontFamily: fonts.body,
              fontSize: actionSize,
              color: c.muted,
            }}
          >
            Share
          </Text>
        </ActionRow>
      </View>

      {/* The conversation so far, and the place to add to it. */}
      {showComments ? (
        <>
          <Divider />
          <View
            style={{
              paddingHorizontal: space.lg,
              paddingTop: 10,
              paddingBottom: space.md,
              gap: 9,
            }}
          >
            {preview.map((comment) => {
              const writer = authorOf(authors, comment.authorId);
              return (
                <View
                  key={comment.id}
                  style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}
                >
                  <Avatar
                    name={writer.name}
                    hue={writer.hue}
                    anonymous={writer.anonymous}
                    photo={writer.avatar}
                    size={28}
                  />
                  {/* Tapping what someone said answers them. It is the shortest
                      way to a reply on a phone. */}
                  <Tap
                    onPress={() => setReplyTo(comment)}
                    accessibilityLabel={`Reply to ${writer.name}`}
                    style={{ flex: 1, minWidth: 0 }}
                  >
                    <View
                      style={{
                        backgroundColor: c.surfaceAlt,
                        borderRadius: radius.md,
                        paddingHorizontal: 11,
                        paddingVertical: 7,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                        <Text
                          numberOfLines={2}
                          style={{
                            flexShrink: 1,
                            fontFamily: fonts.semibold,
                            fontSize: 11.5,
                            color: c.ink,
                          }}
                        >
                          {writer.name}
                        </Text>
                        {/* The stamp never gives up width, so "3d ago" is
                            never squeezed into "3d ag". The name wraps. */}
                        <Text
                          variant="meta"
                          numberOfLines={1}
                          style={{ flexShrink: 0, fontSize: 10.5 }}
                        >
                          {stampOf(comment)}
                        </Text>
                      </View>
                      <Text
                        numberOfLines={3}
                        style={{
                          fontFamily: fonts.body,
                          fontSize: 13,
                          lineHeight: 19,
                          color: c.inkSoft,
                        }}
                      >
                        {comment.body}
                      </Text>
                    </View>
                  </Tap>
                  <CommentHeart postId={post.id} comment={comment} size={14} />
                </View>
              );
            })}

            {post.comments.length > preview.length ? (
              <Tap onPress={openPost} style={{ alignSelf: 'flex-start', paddingVertical: 7 }}>
                <Text variant="meta" style={{ color: c.accent }}>
                  See all {commentLabel}
                </Text>
              </Tap>
            ) : null}

            {replyTo ? (
              <View style={{ paddingLeft: 36 }}>
                <ReplyChip name={replyName} onClear={() => setReplyTo(null)} />
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 1 }}>
              <Avatar
                name={writerMe.name}
                hue={writerMe.hue}
                anonymous={writerMe.anonymous}
                photo={writerMe.avatar}
                size={28}
              />
              <View
                style={{
                  flex: 1,
                  minWidth: 0,
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: c.surfaceAlt,
                  borderRadius: radius.pill,
                  paddingLeft: 12,
                  paddingRight: 3,
                }}
              >
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  placeholder={replyTo ? `Reply to ${replyName}` : 'Say something kind'}
                  placeholderTextColor={c.muted}
                  onSubmitEditing={send}
                  returnKeyType="send"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    paddingVertical: 8,
                    fontFamily: fonts.body,
                    fontSize: 13,
                    color: c.ink,
                  }}
                />
                <Tap
                  onPress={send}
                  disabled={!draft.trim()}
                  accessibilityLabel="Send this comment"
                >
                  <View
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 15,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: draft.trim() ? c.accent : 'transparent',
                    }}
                  >
                    <Ionicons
                      name="send"
                      size={14}
                      color={draft.trim() ? c.onAccent : c.muted}
                    />
                  </View>
                </Tap>
              </View>
            </View>
          </View>
        </>
      ) : null}

      <Sheet visible={menu} onClose={() => setMenu(false)} title="This post">
        {mine ? (
          <MenuRow
            icon="create-outline"
            label="Edit what you wrote"
            onPress={() => {
              setMenu(false);
              router.push(`/edit/${post.id}`);
            }}
          />
        ) : null}
        <MenuRow
          icon="link-outline"
          label="Share as a short link"
          onPress={() => {
            setMenu(false);
            onShare();
          }}
        />
        <MenuRow
          icon={post.saved ? 'bookmark' : 'bookmark-outline'}
          label={post.saved ? 'Remove from saved' : 'Save for later'}
          onPress={() => {
            toggleSave(post.id);
            setMenu(false);
          }}
        />
        <MenuRow
          icon="flag-outline"
          label="Report this post"
          onPress={() => {
            setMenu(false);
            setReasons(true);
          }}
        />
        {!mine ? (
          <MenuRow
            icon="person-remove-outline"
            label={`Block ${author.name}`}
            danger
            onPress={() => {
              blockAuthor(author.id);
              setMenu(false);
            }}
          />
        ) : null}
      </Sheet>

      <Sheet visible={reasons} onClose={() => setReasons(false)} title="What’s wrong?">
        {REASONS.map((r) => (
          <MenuRow
            key={r.key}
            icon="ellipse-outline"
            label={r.label}
            onPress={() => {
              reportPost(post.id, r.key);
              setReasons(false);
            }}
          />
        ))}
        <Text variant="meta" style={{ marginTop: space.md }}>
          A moderator reads every report. If someone may be in danger, we act
          immediately and send help resources.
        </Text>
      </Sheet>
      </Card>
    </View>
  );
}
