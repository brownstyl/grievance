import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { lovesOf, threadOf } from '../comments';
import { authorOf, useApp } from '../store';
import { fonts, radius, useTheme } from '../theme';
import { clockTime, relativeTime } from '../time';
import type { Comment } from '../types';
import { Avatar, Tap, Text } from './primitives';

/** Mine reads as a clock, everyone else's as "2h". The whole app does this. */
export function stampOf(comment: Comment) {
  return comment.authorId === 'me' ? clockTime(comment.createdAt) : relativeTime(comment.createdAt);
}

/**
 * The heart, small and thumb sized. Filled means you loved it, and the count
 * moves in the same write so a phone never shows a filled heart beside a stale
 * number. Tapping again takes it back, because a heart is not a commitment.
 */
export function CommentHeart({
  postId,
  comment,
  size = 15,
}: {
  postId: string;
  comment: Comment;
  size?: number;
}) {
  const { c } = useTheme();
  const loveComment = useApp((s) => s.loveComment);
  const { count, mine } = lovesOf(comment);

  return (
    <Tap
      onPress={() => loveComment(postId, comment.id)}
      hitSlop={10}
      accessibilityLabel={mine ? 'Take back the heart' : 'Love this comment'}
      style={{ alignSelf: 'flex-start' }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 5 }}>
        <Ionicons name={mine ? 'heart' : 'heart-outline'} size={size} color={mine ? c.heart : c.muted} />
        <Text
          style={{
            fontFamily: fonts.body,
            fontSize: 11.5,
            lineHeight: 15,
            color: mine ? c.heart : c.muted,
          }}
        >
          {count}
        </Text>
      </View>
    </Tap>
  );
}

/** "Replying to Priya", with a way out of it. */
export function ReplyChip({ name, onClear }: { name: string; onClear: () => void }) {
  const { c } = useTheme();
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        maxWidth: '100%',
        backgroundColor: c.accentSoft,
        borderRadius: radius.pill,
        paddingLeft: 11,
        paddingRight: 5,
        paddingVertical: 4,
      }}
    >
      <Text
        numberOfLines={1}
        style={{ flexShrink: 1, fontFamily: fonts.medium, fontSize: 11.5, color: c.accent }}
      >
        Replying to {name}
      </Text>
      <Tap onPress={onClear} hitSlop={10} accessibilityLabel="Stop replying">
        <View style={{ padding: 3 }}>
          <Ionicons name="close" size={13} color={c.accent} />
        </View>
      </Tap>
    </View>
  );
}

function CommentRow({
  postId,
  comment,
  reply,
  answering,
  onReply,
}: {
  postId: string;
  comment: Comment;
  /** Replies sit under their parent with less weight and a smaller face. */
  reply?: boolean;
  /** Set when this answers another answer, so the thread still reads. */
  answering?: string;
  onReply: (comment: Comment) => void;
}) {
  const { c } = useTheme();
  const authors = useApp((s) => s.authors);
  const author = authorOf(authors, comment.authorId);

  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 9 }}>
      <Avatar
        name={author.name}
        hue={author.hue}
        anonymous={author.anonymous}
        photo={author.avatar}
        size={reply ? 26 : 32}
      />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 13.5, color: c.ink }}>
            {author.name}
          </Text>
          <Text variant="meta" style={{ flexShrink: 0, fontSize: 11.5 }}>
            {stampOf(comment)}
          </Text>
        </View>
        {answering ? (
          <Text variant="meta" style={{ fontSize: 11.5 }}>
            Replying to {answering}
          </Text>
        ) : null}
        <Text style={{ fontFamily: fonts.body, fontSize: 14.5, lineHeight: 21, color: c.inkSoft }}>
          {comment.body}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 1 }}>
          <CommentHeart postId={postId} comment={comment} />
          <Tap
            onPress={() => onReply(comment)}
            hitSlop={10}
            accessibilityLabel={`Reply to ${author.name}`}
          >
            <Text
              style={{
                fontFamily: fonts.medium,
                fontSize: 11.5,
                color: c.muted,
                paddingVertical: 5,
              }}
            >
              Reply
            </Text>
          </Tap>
        </View>
      </View>
    </View>
  );
}

/**
 * The whole conversation, one level of answers deep. Reads the comments it is
 * given and leaves writing to the screen that owns the composer. Every answer
 * to a comment appears here, however many there are and whichever answer it
 * was written under; only the indentation stays one step.
 */
export function CommentThread({
  postId,
  comments,
  onReply,
  empty,
}: {
  postId: string;
  comments: Comment[];
  onReply: (comment: Comment) => void;
  empty?: ReactNode;
}) {
  const authors = useApp((s) => s.authors);
  const { roots, repliesOf } = threadOf(comments);

  if (roots.length === 0) return <>{empty ?? null}</>;

  return (
    <View style={{ gap: 16 }}>
      {roots.map((root) => {
        const replies = repliesOf(root.id);
        return (
          <View key={root.id} style={{ gap: 10 }}>
            <CommentRow postId={postId} comment={root} onReply={onReply} />
            {replies.length > 0 ? (
              <View
                style={{
                  gap: 12,
                  // One indent, not a tree. Under the parent's face is where a
                  // phone expects the answers, and a second indent eats a
                  // third of a narrow screen.
                  marginLeft: 41,
                }}
              >
                {replies.map((reply) => {
                  // An answer to an answer is shown here too, with the name it
                  // was written for, so replying never silently drops a line.
                  const parent = reply.parentId
                    ? comments.find((cm) => cm.id === reply.parentId)
                    : undefined;
                  const answering =
                    parent && parent.id !== root.id
                      ? authorOf(authors, parent.authorId).name
                      : undefined;
                  return (
                    <CommentRow
                      key={reply.id}
                      postId={postId}
                      comment={reply}
                      reply
                      answering={answering}
                      onReply={onReply}
                    />
                  );
                })}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
