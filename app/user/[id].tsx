import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { profileLink } from '../../src/links';
import { authorOf, followerCount, useApp } from '../../src/store';
import { fonts, radius, space, useTheme, useViewport } from '../../src/theme';
import { LogoMark } from '../../src/ui/Logo';
import { PeopleSheet } from '../../src/ui/People';
import { PostCard } from '../../src/ui/PostCard';
import { Avatar, Card, Divider, Tap, Text } from '../../src/ui/primitives';

const TABS = [
  { key: 'posts', label: 'Posts' },
  { key: 'sounds', label: 'Sounds' },
  { key: 'about', label: 'About' },
] as const;

type TabKey = (typeof TABS)[number]['key'];

/**
 * A profile, the way every real social app builds one: a cover, a face that
 * overlaps it, counts you can open, then tabs. Your page is the same page
 * everyone else sees, which is the whole point.
 */
export default function ProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide, contentMax } = useViewport();
  // One inset for the whole page, so the face, the name and the tabs all sit on
  // the same line as the posts underneath them.
  const inset = isWide ? 20 : 16;

  const authors = useApp((s) => s.authors);
  const posts = useApp((s) => s.posts);
  const following = useApp((s) => s.following);
  const followOut = useApp((s) => s.followOut);
  const toggleFollow = useApp((s) => s.toggleFollow);

  const [people, setPeople] = useState<null | 'followers' | 'following'>(null);
  const [tab, setTab] = useState<TabKey>('posts');

  const authorId = typeof id === 'string' && id ? id : 'me';
  const mine = authorId === 'me' || authorId === 'me-anon';
  const author = authorOf(authors, authorId);

  const theirPosts = posts
    .filter((p) => p.authorId === authorId && !p.hidden)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  const followersTotal = followerCount(author, following);
  const followingTotal = mine ? following.length : (followOut[authorId]?.length ?? 0);
  const isFollowing = following.includes(authorId);

  // Every distinct sound this person has posted with.
  const sounds = theirPosts.reduce<
    { id: string; title: string; artist: string; artworkUrl?: string; posts: number }[]
  >((list, post) => {
    if (!post.music) return list;
    const found = list.find((s) => s.id === post.music!.id);
    if (found) found.posts += 1;
    else
      list.push({
        id: post.music.id,
        title: post.music.title,
        artist: post.music.artist,
        artworkUrl: post.music.artworkUrl,
        posts: 1,
      });
    return list;
  }, []);

  const sharePage = async () => {
    const url = profileLink(authorId);
    try {
      await Share.share({
        message: `${author.name} on Still With Me · ${url.replace(/^https?:\/\//, '')}`,
        url,
      });
    } catch {
      // A cancelled share sheet is not an error.
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          maxWidth: contentMax,
          width: '100%',
          alignSelf: 'center',
          paddingHorizontal: inset,
          paddingVertical: 9,
        }}
      >
        <Tap
          onPress={() => router.back()}
          accessibilityLabel={mine ? 'Close your profile' : 'Back'}
        >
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
            <Ionicons name={mine ? 'close' : 'arrow-back'} size={19} color={c.inkSoft} />
          </View>
        </Tap>
        <Text variant="caps">{mine ? 'Your page' : 'Profile'}</Text>
        <Tap onPress={sharePage} accessibilityLabel="Share this page">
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
            <Ionicons name="share-social-outline" size={17} color={c.inkSoft} />
          </View>
        </Tap>
      </View>

      <ScrollView
        contentContainerStyle={{
          maxWidth: contentMax,
          width: '100%',
          alignSelf: 'center',
          paddingHorizontal: inset,
          paddingBottom: insets.bottom + 72,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Cover: the room this person keeps, washed in their own hue so the
            band belongs to them and never reads as an empty banner. */}
        <View style={{ borderRadius: radius.md, overflow: 'hidden' }}>
          <LinearGradient
            colors={[
              `hsl(${author.hue}, 26%, 30%)`,
              `hsl(${author.hue}, 30%, 17%)`,
              c.night,
            ]}
            locations={[0, 0.55, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ height: isWide ? 190 : 158 }}
          >
            <View style={{ position: 'absolute', right: -26, bottom: -34, opacity: 0.16 }}>
              <LogoMark size={190} animated={false} />
            </View>
            <View style={{ position: 'absolute', left: 18, top: 14 }}>
              <Text
                style={{
                  fontFamily: fonts.semibold,
                  fontSize: 9.5,
                  letterSpacing: 1.8,
                  color: 'rgba(242,233,222,0.55)',
                }}
              >
                STILL WITH ME
              </Text>
            </View>
          </LinearGradient>
        </View>

        {/* The face, half over the cover, ringed so it reads as a photo. */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            paddingHorizontal: 0,
            marginTop: isWide ? -62 : -46,
            gap: 12,
          }}
        >
          <View
            style={{
              padding: 3,
              borderRadius: 999,
              backgroundColor: c.bg,
            }}
          >
            <Avatar
              name={author.name}
              hue={author.hue}
              anonymous={author.anonymous}
              photo={author.avatar}
              size={isWide ? 118 : 92}
            />
          </View>

          {/* On a phone the buttons drop below the name, the way Facebook does it. */}
          {isWide ? (
            <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 6 }}>
              <ProfileActions
                mine={mine}
                isFollowing={isFollowing}
                onFollow={() => toggleFollow(authorId)}
                onEdit={() => router.push('/me')}
                onMessage={() => router.push(`/dm/${authorId}`)}
              />
            </View>
          ) : null}
        </View>

        <View style={{ paddingTop: 12, gap: 5 }}>
          <Text
            variant="display"
            style={{ fontSize: isWide ? 30 : 26, lineHeight: isWide ? 36 : 32 }}
          >
            {author.name}
          </Text>
          {author.relation ? <Text variant="body">{author.relation}</Text> : null}
          {author.bio ? (
            <Text variant="meta" style={{ maxWidth: 460 }}>
              {author.bio}
            </Text>
          ) : null}

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 2 }}>
            <Stat
              count={theirPosts.length}
              label={theirPosts.length === 1 ? 'post' : 'posts'}
              onPress={() => setTab('posts')}
            />
            <Stat
              count={followersTotal}
              label={followersTotal === 1 ? 'follower' : 'followers'}
              onPress={() => setPeople('followers')}
            />
            <Stat
              count={followingTotal}
              label="following"
              onPress={() => setPeople('following')}
            />
          </View>

          {!isWide ? (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <ProfileActions
                mine={mine}
                isFollowing={isFollowing}
                onFollow={() => toggleFollow(authorId)}
                onEdit={() => router.push('/me')}
                onMessage={() => router.push(`/dm/${authorId}`)}
                stretch
              />
            </View>
          ) : null}
        </View>

        {/* Tabs: the whole page changes underneath them. */}
        <View
          style={{
            flexDirection: 'row',
            marginTop: 14,
            borderBottomWidth: 1,
            borderBottomColor: c.hairline,
          }}
        >
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <Tap key={t.key} onPress={() => setTab(t.key)} style={{ flex: 1 }}>
                <View
                  style={{
                    alignItems: 'center',
                    paddingVertical: 11,
                    borderBottomWidth: 2,
                    borderBottomColor: active ? c.accent : 'transparent',
                    marginBottom: -1,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: fonts.semibold,
                      fontSize: 13.5,
                      color: active ? c.accent : c.muted,
                    }}
                  >
                    {t.label}
                  </Text>
                </View>
              </Tap>
            );
          })}
        </View>

        <View style={{ paddingTop: space.md }}>
          {tab === 'posts' ? (
            <View style={{ gap: space.md }}>
              {theirPosts.length === 0 ? (
                <Text variant="body" style={{ color: c.muted, padding: 18 }}>
                  {mine
                    ? 'Nothing here yet. What you write first will gather on this page.'
                    : 'Nothing shared with everyone here yet.'}
                </Text>
              ) : (
                theirPosts.map((post) => <PostCard key={post.id} post={post} />)
              )}
            </View>
          ) : null}

          {tab === 'sounds' ? (
            <Card padded={false} style={{ overflow: 'hidden' }}>
              {sounds.length === 0 ? (
                <Text variant="body" style={{ color: c.muted, padding: 18 }}>
                  No sound has been given to this page yet. A song is allowed to be
                  the whole message.
                </Text>
              ) : (
                sounds.map((sound, i) => (
                  <View key={sound.id}>
                    {i > 0 ? <Divider /> : null}
                    <Tap onPress={() => router.push(`/sound/${sound.id}`)}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 11,
                          padding: 12,
                        }}
                      >
                        {sound.artworkUrl ? (
                          <Image
                            source={{ uri: sound.artworkUrl }}
                            style={{ width: 44, height: 44, borderRadius: radius.xs }}
                            contentFit="cover"
                          />
                        ) : (
                          <View
                            style={{
                              width: 44,
                              height: 44,
                              borderRadius: radius.xs,
                              backgroundColor: c.surfaceAlt,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Ionicons name="musical-notes" size={17} color={c.muted} />
                          </View>
                        )}
                        <View style={{ flex: 1 }}>
                          <Text
                            numberOfLines={1}
                            style={{ fontFamily: fonts.medium, fontSize: 13.5, color: c.ink }}
                          >
                            {sound.title}
                          </Text>
                          <Text variant="meta" numberOfLines={1}>
                            {sound.artist} · {sound.posts}{' '}
                            {sound.posts === 1 ? 'post' : 'posts'}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={15} color={c.muted} />
                      </View>
                    </Tap>
                  </View>
                ))
              )}
            </Card>
          ) : null}

          {tab === 'about' ? (
            <Card>
              <AboutRow
                icon="heart-outline"
                label="Who they are here"
                value={author.relation || 'No relation given'}
              />
              <Divider />
              <AboutRow
                icon="people-outline"
                label="Gathered under this name"
                value={`${followersTotal.toLocaleString()} ${
                  followersTotal === 1 ? 'follower' : 'followers'
                }`}
              />
              <Divider />
              <AboutRow
                icon="person-add-outline"
                label="Keeps in view"
                value={`${followingTotal.toLocaleString()} people`}
              />
              <Divider />
              <AboutRow
                icon="chatbubble-ellipses-outline"
                label="Posts given to the room"
                value={String(theirPosts.length)}
              />
              <Divider />
              <AboutRow
                icon="lock-open-outline"
                label="What is public"
                value="This page and its posts are open to everyone here."
              />
            </Card>
          ) : null}
        </View>
      </ScrollView>

      <PeopleSheet
        visible={people !== null}
        onClose={() => setPeople(null)}
        personId={people ? authorId : null}
        startTab={people ?? 'followers'}
      />
    </View>
  );
}

function ProfileActions({
  mine,
  isFollowing,
  onFollow,
  onEdit,
  onMessage,
  stretch,
}: {
  mine: boolean;
  isFollowing: boolean;
  onFollow: () => void;
  onEdit: () => void;
  onMessage: () => void;
  stretch?: boolean;
}) {
  return (
    <>
      {mine ? (
        <ProfileButton
          icon="create-outline"
          label="Edit your page"
          onPress={onEdit}
          stretch={stretch}
        />
      ) : (
        <>
          <ProfileButton
            icon={isFollowing ? 'checkmark' : 'add'}
            label={isFollowing ? 'Following' : 'Follow'}
            filled={!isFollowing}
            onPress={onFollow}
            stretch={stretch}
          />
          <ProfileButton
            icon="chatbubble-outline"
            label="Message"
            onPress={onMessage}
            stretch={stretch}
          />
        </>
      )}
    </>
  );
}

function ProfileButton({
  icon,
  label,
  onPress,
  filled,
  stretch,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  filled?: boolean;
  stretch?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Tap onPress={onPress} accessibilityLabel={label} style={stretch ? { flex: 1 } : undefined}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          flex: stretch ? 1 : undefined,
          paddingHorizontal: 14,
          paddingVertical: 9,
          borderRadius: radius.sm,
          backgroundColor: filled ? c.accent : c.surface,
          borderWidth: filled ? 0 : 1,
          borderColor: c.hairline,
        }}
      >
        <Ionicons name={icon as never} size={15} color={filled ? c.onAccent : c.inkSoft} />
        <Text
          style={{
            fontFamily: fonts.semibold,
            fontSize: 12.5,
            color: filled ? c.onAccent : c.inkSoft,
          }}
        >
          {label}
        </Text>
      </View>
    </Tap>
  );
}

function Stat({
  count,
  label,
  onPress,
}: {
  count: number;
  label: string;
  onPress: () => void;
}) {
  const { c } = useTheme();
  return (
    <Tap onPress={onPress} accessibilityLabel={`Open ${label}`} style={{ paddingVertical: 5 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
        <Text style={{ fontFamily: fonts.semibold, fontSize: 13.5, color: c.ink }}>
          {count.toLocaleString()}
        </Text>
        <Text variant="meta" style={{ fontSize: 11.5 }}>
          {label}
        </Text>
      </View>
    </Tap>
  );
}

function AboutRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 12 }}>
      <Ionicons name={icon as never} size={17} color={c.muted} />
      <View style={{ flex: 1 }}>
        <Text variant="meta" style={{ fontSize: 10.5 }}>
          {label}
        </Text>
        <Text style={{ fontFamily: fonts.medium, fontSize: 13.5, color: c.ink }}>
          {value}
        </Text>
      </View>
    </View>
  );
}
