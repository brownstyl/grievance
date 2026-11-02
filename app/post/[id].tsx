import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { commentsLabel } from '../../src/comments';
import { authorOf, useApp } from '../../src/store';
import { fonts, radius, space, useTheme, useViewport } from '../../src/theme';
import type { Comment } from '../../src/types';
import { PostCard } from '../../src/ui/PostCard';
import { Backdrop } from '../../src/ui/Backdrop';
import { CommentThread, ReplyChip } from '../../src/ui/Comments';
import { SideRail } from '../../src/ui/SideRail';
import {
  DetailHeader,
  EmptyState,
  Divider,
  Tap,
  Text,
} from '../../src/ui/primitives';

export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { contentMax, isWide } = useViewport();

  const posts = useApp((s) => s.posts);
  const authors = useApp((s) => s.authors);
  const addComment = useApp((s) => s.addComment);

  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const composer = useRef<ComponentRef<typeof TextInput>>(null);

  const post = posts.find((p) => p.id === id);

  if (!post) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
        <DetailHeader onBack={() => router.back()} title="Post" />
        <EmptyState
          icon="leaf-outline"
          title="This post is gone"
          body="It may have been removed by its author or by a moderator."
        />
      </View>
    );
  }

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    addComment(post.id, text, replyTo?.id);
    setDraft('');
    setReplyTo(null);
  };

  const startReply = (comment: Comment) => {
    setReplyTo(comment);
    composer.current?.focus();
  };

  const replyName = replyTo ? authorOf(authors, replyTo.authorId).name : '';
  const padding = isWide ? 28 : 16;

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.bg }}>
      {isWide ? <SideRail /> : null}
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
        <Backdrop />
        <DetailHeader onBack={() => router.back()} title="Reading" />

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: padding,
              paddingTop: 4,
              gap: space.lg,
              paddingBottom: space.xxl,
              width: '100%',
              maxWidth: contentMax,
              alignSelf: 'center',
            }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* The card draws the post itself; the conversation below is this
                screen's, so the card is told to leave it alone. Otherwise the
                page carries two composers and the preview twice over. */}
            <PostCard
              post={post}
              clamp={false}
              showComments={false}
              onComment={() => composer.current?.focus()}
            />

            <View style={{ gap: space.md }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <Text variant="title">Comments</Text>
                <Text variant="meta" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {commentsLabel(post.comments.length)}
                </Text>
              </View>

              <CommentThread
                postId={post.id}
                comments={post.comments}
                onReply={startReply}
                empty={
                  <View
                    style={{
                      padding: space.lg,
                      borderRadius: radius.md,
                      backgroundColor: c.surfaceAlt,
                    }}
                  >
                    <Text variant="body">
                      Sometimes the kindest thing is a single line: “I read this, and I
                      am still here.” You do not need to have the right words.
                    </Text>
                  </View>
                }
              />
            </View>

            <Divider />

            <Text variant="meta" center>
              If you are not sure what to say, ask first: “Do you want ideas, or do
              you want company?”
            </Text>
          </ScrollView>

          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: c.hairline,
              paddingTop: 10,
              paddingBottom: insets.bottom + 10,
              paddingHorizontal: padding,
            }}
          >
            <View
              style={{
                width: '100%',
                maxWidth: contentMax - padding * 2,
                alignSelf: 'center',
                gap: 8,
              }}
            >
              {replyTo ? (
                <ReplyChip name={replyName} onClear={() => setReplyTo(null)} />
              ) : null}
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                <TextInput
                  ref={composer}
                  value={draft}
                  onChangeText={setDraft}
                  placeholder={replyTo ? `Reply to ${replyName}` : 'Add a comment'}
                  placeholderTextColor={c.muted}
                  multiline
                  maxLength={600}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    maxHeight: 120,
                    minHeight: 44,
                    backgroundColor: c.surfaceAlt,
                    borderRadius: 22,
                    paddingHorizontal: 16,
                    paddingVertical: 11,
                    fontFamily: fonts.body,
                    fontSize: 15,
                    lineHeight: 21,
                    color: c.ink,
                    borderWidth: 1,
                    borderColor: c.hairline,
                  }}
                />
                <Tap onPress={send} accessibilityLabel="Send this comment">
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 22,
                      backgroundColor: draft.trim() ? c.accent : c.surfaceAlt,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons
                      name="arrow-up"
                      size={19}
                      color={draft.trim() ? c.onAccent : c.muted}
                    />
                  </View>
                </Tap>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </View>
  );
}
