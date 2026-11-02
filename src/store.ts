import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_SKIN } from './chat/skins';
import { DM_ORDER } from './chat/dmSeed';
import { api, type NetEvent } from './net';
import {
  authors as seedAuthors,
  asks as seedAsks,
  circles as seedCircles,
  followGraph as seedFollowGraph,
  followOut as seedFollowOut,
  me as seedMe,
  posts as seedPosts,
  rituals as seedRituals,
  tribute as seedTribute,
} from './seed';
import type {
  AskKind,
  Author,
  Circle,
  CircleVisibility,
  Comment,
  Intent,
  MediaItem,
  Me,
  Message,
  Mood,
  MusicTrack,
  Post,
  ReportReason,
  Ritual,
  RitualKind,
  Tribute,
  VillageAsk,
} from './types';

const STORAGE_KEY = 'still-with-me-v1';

const uid = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Deep copy the seed so actions can never mutate the module constants. */
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export type AppState = {
  hydrated: boolean;
  me: Me;
  /** Global speaker switch. Sound never starts on its own until this is on. */
  soundOn: boolean;
  /** The room the app is lit in. Null means the system gets to decide. */
  mood: Mood | null;
  authors: Record<string, Author>;
  posts: Post[];
  circles: Circle[];
  rituals: Ritual[];
  asks: VillageAsk[];
  tribute: Tribute;
  blocked: string[];
  reported: string[];
  /** Authors you follow. Following is one-way; a friendship needs both. */
  following: string[];
  /** Who follows whom, by id, so follower lists are real names anyone can open. */
  followGraph: Record<string, string[]>;
  /** Who each person follows, the other direction of the same map. */
  followOut: Record<string, string[]>;
  /** The private conversations you have opened, newest first. */
  recentDms: string[];
  /** The last thing said in a private thread, so the inbox is not a guess. */
  dmLast: Record<string, Message>;
  /** The wall chosen for a conversation, by channel, on this device. */
  chatSkins: Record<string, string>;

  setHydrated: () => void;
  setSoundOn: (on: boolean) => void;
  setMood: (mood: Mood | null) => void;

  candle: (postId: string) => void;
  /** A comment on a post, or an answer to one when a parent is given. */
  addComment: (postId: string, body: string, parentId?: string) => void;
  /** A heart on a comment, the way a phone lets you love one. */
  loveComment: (postId: string, commentId: string) => void;
  addPost: (input: {
    intent: Intent;
    body: string;
    childName?: string;
    circleId?: string;
    media?: MediaItem[];
    music?: MusicTrack;
  }) => boolean;
  editPost: (
    postId: string,
    patch: {
      intent?: Intent;
      body?: string;
      media?: MediaItem[];
      music?: MusicTrack;
    },
  ) => void;
  deletePost: (postId: string) => void;
  syncPosts: () => Promise<void>;
  applyPostEvent: (event: NetEvent) => void;
  toggleSave: (postId: string) => void;
  reportPost: (postId: string, reason: ReportReason) => void;
  blockAuthor: (authorId: string) => void;
  toggleFollow: (authorId: string) => void;

  joinCircle: (circleId: string) => void;
  createCircle: (input: {
    name: string;
    blurb: string;
    visibility?: CircleVisibility;
  }) => string | null;
  sendMessage: (circleId: string, body: string, extra?: Partial<Message>) => void;
  updateCircle: (circleId: string, patch: Partial<Circle>) => void;
  addCircleMembers: (circleId: string, authorIds: string[]) => void;
  openDm: (authorId: string) => void;
  noteDm: (authorId: string, message: Message) => void;
  setChatSkin: (channel: string, skin: string) => void;

  toggleRemind: (ritualId: string) => void;
  lightRitualCandle: (ritualId: string) => void;
  addRitual: (input: {
    title: string;
    date: string;
    kind: RitualKind;
    note?: string;
  }) => void;

  helpAsk: (askId: string) => void;
  addAsk: (input: {
    title: string;
    detail: string;
    kind: AskKind;
    neededBy: string;
  }) => void;

  lightTributeCandle: () => void;
  addMemory: (input: { title: string; body: string }) => void;

  setMe: (patch: Partial<Me>) => void;
  resetAll: () => void;
};

function initialState() {
  return {
    me: clone(seedMe),
    authors: clone(seedAuthors),
    posts: clone(seedPosts),
    circles: clone(seedCircles),
    rituals: clone(seedRituals),
    asks: clone(seedAsks),
    tribute: clone(seedTribute),
    blocked: [] as string[],
    reported: [] as string[],
    following: [] as string[],
    followGraph: clone(seedFollowGraph),
    followOut: clone(seedFollowOut),
    recentDms: [...DM_ORDER],
    dmLast: {} as Record<string, Message>,
    chatSkins: {} as Record<string, string>,
  };
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      hydrated: false,
      soundOn: false,
      mood: null,
      ...initialState(),

      setHydrated: () => set({ hydrated: true }),

      setSoundOn: (on) => set({ soundOn: on }),

      setMood: (mood) => set({ mood }),

      candle: (postId) => {
        const meId = get().me.anonymous ? 'me-anon' : 'me';
        set((state) => ({
          posts: state.posts.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  candled: !p.candled,
                  candleCount: Math.max(0, p.candleCount + (p.candled ? -1 : 1)),
                }
              : p,
          ),
        }));
        api.toggleCandle(postId, meId).catch(() => {});
      },

      addComment: (postId, body, parentId) => {
        const text = body.trim();
        if (!text) return;
        const authorId = get().me.anonymous ? 'me-anon' : 'me';
        const tempId = uid('cm');
        const newComment: Comment = {
          id: tempId,
          authorId,
          body: text,
          createdAt: new Date().toISOString(),
          parentId,
          loveCount: 0,
          loved: false,
        };
        set((state) => ({
          posts: state.posts.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  comments: [...p.comments, newComment],
                }
              : p,
          ),
        }));
        api
          .addComment({ postId, authorId, body: text, parentId })
          .then((cm) => {
            if (cm?.id && cm.id !== tempId) {
              set((state) => ({
                posts: state.posts.map((p) =>
                  p.id === postId
                    ? {
                        ...p,
                        comments: p.comments.map((c) => (c.id === tempId ? { ...c, id: cm.id } : c)),
                      }
                    : p,
                ),
              }));
            }
          })
          .catch(() => {});
      },

      /**
       * A heart, toggled. The count moves with it in the same write, so a phone
       * never shows a filled heart next to an old number.
       */
      loveComment: (postId, commentId) => {
        const meId = get().me.anonymous ? 'me-anon' : 'me';
        set((state) => ({
          posts: state.posts.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  comments: p.comments.map((cm) =>
                    cm.id === commentId
                      ? {
                          ...cm,
                          loved: !cm.loved,
                          loveCount: Math.max(0, (cm.loveCount ?? 0) + (cm.loved ? -1 : 1)),
                        }
                      : cm,
                  ),
                }
              : p,
          ),
        }));
        api.loveComment(postId, commentId, meId).catch(() => {});
      },

      addPost: ({ intent, body, childName, circleId, media, music }) => {
        const text = body.trim();
        if (!text && !(media && media.length > 0)) return false;
        const me = get().me;
        const authorId = me.anonymous ? 'me-anon' : 'me';
        const authorName = me.anonymous ? 'Someone here' : (me.name || 'Someone');
        const authorHue = me.hue ?? 210;
        const tempId = uid('p');
        const post: Post = {
          id: tempId,
          authorId,
          intent,
          body: text,
          createdAt: new Date().toISOString(),
          candleCount: 0,
          candled: false,
          saved: false,
          hidden: false,
          comments: [],
          childName: childName?.trim() || undefined,
          circleId,
          media: media && media.length > 0 ? media : undefined,
          music,
        };
        set((state) => ({ posts: [post, ...state.posts] }));
        api
          .createPost({
            authorId,
            authorName,
            authorHue,
            intent,
            body: text,
            childName: childName?.trim() || undefined,
            circleId,
            media: media && media.length > 0 ? media : undefined,
            music,
          })
          .then((serverPost) => {
            if (serverPost?.id) {
              set((state) => ({
                posts: state.posts.map((p) =>
                  p.id === tempId ? { ...p, id: serverPost.id } : p,
                ),
              }));
            }
          })
          .catch(() => {});
        return true;
      },

      editPost: (postId, patch) => {
        set((state) => ({
          posts: state.posts.map((p) => {
            if (p.id !== postId) return p;
            const body = patch.body !== undefined ? patch.body.trim() : p.body;
            const media = patch.media !== undefined ? patch.media : p.media;
            // A post cannot become empty: it needs words or something to look at.
            if (!body && (!media || media.length === 0)) return p;
            return {
              ...p,
              intent: patch.intent ?? p.intent,
              body,
              media: media && media.length > 0 ? media : undefined,
              music: patch.music !== undefined ? patch.music : p.music,
              editedAt: new Date().toISOString(),
            };
          }),
        }));
        const meId = get().me.anonymous ? 'me-anon' : 'me';
        api
          .editPost({
            postId,
            authorId: meId,
            intent: patch.intent,
            body: patch.body,
            media: patch.media,
            music: patch.music,
          })
          .catch(() => {});
      },

      deletePost: (postId) => {
        const meId = get().me.anonymous ? 'me-anon' : 'me';
        set((state) => ({ posts: state.posts.filter((p) => p.id !== postId) }));
        api.deletePost(postId, meId).catch(() => {});
      },

      syncPosts: async () => {
        try {
          const meId = get().me.anonymous ? 'me-anon' : 'me';
          const res = await api.posts(meId);
          if (res && Array.isArray(res.posts) && res.posts.length > 0) {
            set((state) => {
              const localMap = new Map(state.posts.map((p) => [p.id, p]));
              const merged = res.posts.map((sp) => {
                const loc = localMap.get(sp.id);
                return {
                  ...sp,
                  saved: loc ? loc.saved : false,
                  hidden: loc ? loc.hidden : false,
                };
              });
              const serverIds = new Set(res.posts.map((p) => p.id));
              const localOnly = state.posts.filter((p) => !serverIds.has(p.id));
              return { posts: [...localOnly, ...merged] };
            });
          }
        } catch {
          // Offline fallback
        }
      },

      applyPostEvent: ({ type, data }) => {
        if (!data) return;
        const meId = get().me.anonymous ? 'me-anon' : 'me';
        if (type === 'post') {
          const sp = data as Post;
          set((state) => {
            const idx = state.posts.findIndex((p) => p.id === sp.id);
            if (idx >= 0) {
              const loc = state.posts[idx];
              const updated = [...state.posts];
              updated[idx] = { ...sp, saved: loc.saved, hidden: loc.hidden };
              return { posts: updated };
            }
            return { posts: [sp, ...state.posts] };
          });
        } else if (type === 'postDeleted') {
          const { postId } = data;
          set((state) => ({ posts: state.posts.filter((p) => p.id !== postId) }));
        } else if (type === 'candle') {
          const { postId, candleCount, userId, candled } = data;
          set((state) => ({
            posts: state.posts.map((p) =>
              p.id === postId
                ? {
                    ...p,
                    candleCount,
                    candled: userId === meId ? candled : p.candled,
                  }
                : p,
            ),
          }));
        } else if (type === 'comment') {
          const { postId, id, authorId, body, createdAt, parentId, loveCount, loved } = data;
          set((state) => ({
            posts: state.posts.map((p) => {
              if (p.id !== postId) return p;
              if (p.comments.some((c) => c.id === id)) return p;
              return {
                ...p,
                comments: [
                  ...p.comments,
                  {
                    id,
                    authorId,
                    body,
                    createdAt,
                    parentId,
                    loveCount: loveCount ?? 0,
                    loved: loved ?? false,
                  },
                ],
              };
            }),
          }));
        } else if (type === 'love') {
          const { postId, commentId, loveCount, userId, loved } = data;
          set((state) => ({
            posts: state.posts.map((p) => {
              if (p.id !== postId) return p;
              return {
                ...p,
                comments: p.comments.map((c) =>
                  c.id === commentId
                    ? {
                        ...c,
                        loveCount,
                        loved: userId === meId ? loved : c.loved,
                      }
                    : c,
                ),
              };
            }),
          }));
        }
      },

      toggleSave: (postId) =>
        set((state) => ({
          posts: state.posts.map((p) =>
            p.id === postId ? { ...p, saved: !p.saved } : p,
          ),
        })),

      reportPost: (postId, _reason) =>
        set((state) => ({
          posts: state.posts.map((p) => (p.id === postId ? { ...p, hidden: true } : p)),
          reported: [...state.reported, postId],
        })),

      blockAuthor: (authorId) =>
        set((state) => ({
          blocked: state.blocked.includes(authorId)
            ? state.blocked
            : [...state.blocked, authorId],
        })),

      toggleFollow: (authorId) =>
        set((state) => {
          const wasFollowing = state.following.includes(authorId);
          const following = wasFollowing
            ? state.following.filter((id) => id !== authorId)
            : [...state.following, authorId];
          // You join (or leave) their visible follower list under the name you
          // post under, so other people see the same map you do.
          const mine = state.me.anonymous ? 'me-anon' : 'me';
          const list = state.followGraph[authorId] ?? [];
          return {
            following,
            followGraph: {
              ...state.followGraph,
              [authorId]: wasFollowing
                ? list.filter((id) => id !== mine)
                : [...list, mine],
            },
            followOut: { ...state.followOut, me: following },
          };
        }),

      joinCircle: (circleId) =>
        set((state) => ({
          circles: state.circles.map((c) =>
            c.id === circleId
              ? {
                  ...c,
                  joined: !c.joined,
                  memberCount: Math.max(0, c.memberCount + (c.joined ? -1 : 1)),
                }
              : c,
          ),
        })),

      createCircle: ({ name, blurb, visibility }) => {
        const clean = name.trim();
        if (!clean) return null;
        const id = uid('c');
        // A stable hue from the name, so a room keeps its colour across a reset.
        let hash = 0;
        for (let i = 0; i < clean.length; i += 1) {
          hash = (hash * 31 + clean.charCodeAt(i)) % 360;
        }
        const circle: Circle = {
          id,
          name: clean,
          blurb:
            blurb.trim() ||
            'A room you opened. Whoever you invite can find it here.',
          memberCount: 1,
          joined: true,
          hue: hash,
          moderated: false,
          messages: [],
          createdBy: get().me.id,
          memberIds: [get().me.id],
          background: DEFAULT_SKIN,
          visibility: visibility ?? 'public',
        };
        set((state) => ({ circles: [circle, ...state.circles] }));
        return id;
      },

      sendMessage: (circleId, body, extra) => {
        const text = body.trim();
        if (!text && !extra?.mediaUrl) return;
        set((state) => ({
          circles: state.circles.map((c) =>
            c.id === circleId
              ? {
                  ...c,
                  messages: [
                    ...c.messages,
                    {
                      ...extra,
                      id: extra?.id ?? uid('m'),
                      authorId: 'me',
                      body: text,
                      createdAt: new Date().toISOString(),
                    },
                  ],
                }
              : c,
          ),
        }));
      },

      updateCircle: (circleId, patch) =>
        set((state) => ({
          circles: state.circles.map((c) =>
            c.id === circleId ? { ...c, ...patch } : c,
          ),
        })),

      addCircleMembers: (circleId, authorIds) =>
        set((state) => ({
          circles: state.circles.map((c) => {
            if (c.id !== circleId) return c;
            const known = new Set(c.memberIds ?? []);
            const added = authorIds.filter((id) => !known.has(id));
            if (added.length === 0) return c;
            return {
              ...c,
              memberIds: [...(c.memberIds ?? []), ...added],
              memberCount: c.memberCount + added.length,
            };
          }),
        })),

      openDm: (authorId) =>
        set((state) => ({
          recentDms: [authorId, ...state.recentDms.filter((id) => id !== authorId)],
        })),

      // The inbox lives outside the thread, so the last thing said is kept here
      // the moment it is written. No second request just to show a preview.
      noteDm: (authorId, message) =>
        set((state) => {
          const known = state.dmLast[authorId];
          if (known && known.id === message.id) return state;
          return { dmLast: { ...state.dmLast, [authorId]: message } };
        }),

      setChatSkin: (channel, skin) =>
        set((state) => ({
          chatSkins: { ...state.chatSkins, [channel]: skin },
        })),

      toggleRemind: (ritualId) =>
        set((state) => ({
          rituals: state.rituals.map((r) =>
            r.id === ritualId ? { ...r, remind: !r.remind } : r,
          ),
        })),

      lightRitualCandle: (ritualId) =>
        set((state) => ({
          rituals: state.rituals.map((r) =>
            r.id === ritualId ? { ...r, candles: r.candles + 1 } : r,
          ),
          tribute: { ...state.tribute, candles: state.tribute.candles + 1 },
        })),

      addRitual: ({ title, date, kind, note }) => {
        const clean = title.trim();
        if (!clean || !date) return;
        set((state) => ({
          rituals: [
            ...state.rituals,
            {
              id: uid('r'),
              childName: state.tribute.childName,
              title: clean,
              kind,
              date,
              recurring: true,
              remind: true,
              candles: 0,
              note: note?.trim() || undefined,
            },
          ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
        }));
      },

      helpAsk: (askId) =>
        set((state) => ({
          asks: state.asks.map((a) =>
            a.id === askId
              ? {
                  ...a,
                  iAmHelping: !a.iAmHelping,
                  helpers: Math.max(0, a.helpers + (a.iAmHelping ? -1 : 1)),
                }
              : a,
          ),
        })),

      addAsk: ({ title, detail, kind, neededBy }) => {
        const clean = title.trim();
        if (!clean) return;
        const ask: VillageAsk = {
          id: uid('v'),
          authorId: get().me.anonymous ? 'me-anon' : 'me',
          kind,
          title: clean,
          detail: detail.trim(),
          neededBy,
          helpers: 0,
          iAmHelping: false,
          fulfilled: false,
          createdAt: new Date().toISOString(),
        };
        set((state) => ({ asks: [ask, ...state.asks] }));
      },

      lightTributeCandle: () =>
        set((state) => ({
          tribute: { ...state.tribute, candles: state.tribute.candles + 1 },
        })),

      addMemory: ({ title, body }) => {
        const clean = title.trim();
        const text = body.trim();
        if (!clean) return;
        set((state) => ({
          tribute: {
            ...state.tribute,
            memories: [
              {
                id: uid('mm'),
                title: clean,
                body: text,
                date: new Date().toISOString().slice(0, 10),
              },
              ...state.tribute.memories,
            ],
          },
        }));
      },

      setMe: (patch) =>
        set((state) => {
          const me = { ...state.me, ...patch };
          return {
            me,
            authors: {
              ...state.authors,
              me: {
                ...state.authors.me,
                name: me.name,
                relation: me.relation,
                anonymous: me.anonymous,
                avatar: me.avatar,
                bio: me.bio,
              },
            },
          };
        }),

      resetAll: () => set({ ...initialState() }),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ hydrated: _hydrated, setHydrated: _set, ...rest }) => rest,
      onRehydrateStorage: () => (state) => {
        state?.setHydrated();
        state?.syncPosts();
      },
    },
  ),
);

/** Fallback author for ids that are missing or blocked. */
export const UNKNOWN_AUTHOR: Author = {
  id: 'unknown',
  name: 'Someone here',
  relation: '',
  anonymous: true,
  hue: 210,
  followers: 0,
};

export function authorOf(
  authors: Record<string, Author>,
  id: string,
): Author {
  return authors[id] ?? UNKNOWN_AUTHOR;
}

/** "318 followers" — the number you see, including yourself once you follow. */
export function followerCount(author: Author, following: string[]): number {
  const base = author?.followers ?? 0;
  return base + (author && following.includes(author.id) ? 1 : 0);
}
