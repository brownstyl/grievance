import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_SKIN } from './chat/skins';
import { DM_ORDER } from './chat/dmSeed';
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

      candle: (postId) =>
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
        })),

      addComment: (postId, body, parentId) => {
        const text = body.trim();
        if (!text) return;
        set((state) => ({
          posts: state.posts.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  comments: [
                    ...p.comments,
                    {
                      id: uid('cm'),
                      authorId: 'me',
                      body: text,
                      createdAt: new Date().toISOString(),
                      parentId,
                      loveCount: 0,
                      loved: false,
                    },
                  ],
                }
              : p,
          ),
        }));
      },

      /**
       * A heart, toggled. The count moves with it in the same write, so a phone
       * never shows a filled heart next to an old number.
       */
      loveComment: (postId, commentId) =>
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
        })),

      addPost: ({ intent, body, childName, circleId, media, music }) => {
        const text = body.trim();
        if (!text && !(media && media.length > 0)) return false;
        const authorId = get().me.anonymous ? 'me-anon' : 'me';
        const post: Post = {
          id: uid('p'),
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
        return true;
      },

      editPost: (postId, patch) =>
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
        })),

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
