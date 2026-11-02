import { Platform } from 'react-native';

import { liveToken } from './auth/token';
import type { Comment, MediaItem, MusicTrack, Post } from './types';

/**
 * The little wire between the app and the service in ./server.
 *
 * The app is still usable with the service asleep: every caller here is
 * expected to catch, and the screens fall back to what is saved on the device.
 * When the service is up, it is the one true copy of a room, which is what
 * makes two browsers see the same conversation.
 */

export type NetMessage = {
  id: string;
  clientId?: string;
  channel: string;
  authorId: string;
  kind: 'text' | 'image' | 'video';
  body: string;
  mediaUrl?: string;
  mediaKind?: string;
  mediaWidth?: number;
  mediaHeight?: number;
  createdAt: string;
  reactions?: Record<string, string[]>;
};

export type NetMember = { id: string; name: string; hue: number; admin?: boolean };

export type NetCircle = {
  id: string;
  name: string;
  blurb: string;
  hue: number;
  background: string;
  visibility: 'public' | 'private';
  adminId: string;
  members: Record<string, NetMember>;
  createdAt: string;
};

export type NetCall = {
  channel: string;
  members: Record<string, boolean>;
  startedAt?: string;
};

export type NetEvent = {
  type: string;
  // The shapes differ per event; each listener narrows what it needs.
  data: any;
};

export type History = {
  messages: NetMessage[];
  reads: Record<string, string>;
  online: string[];
  circle?: NetCircle;
  call?: NetCall;
};

const FALLBACK = Platform.OS === 'android' ? 'http://10.0.2.2:8090' : 'http://localhost:8090';

/**
 * One address for the app and the service.
 *
 * Checks EXPO_PUBLIC_API_URL first, then localStorage, then current host on web,
 * and falls back to localhost or Android emulator host.
 */
export function apiBase(): string {
  if (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL.replace(/\/+$/, '');
  }
  if (typeof localStorage !== 'undefined') {
    const chosen = localStorage.getItem('swm.api');
    if (chosen) return chosen.replace(/\/+$/, '');
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const here = window.location;
    // A plain http page is a development server of one kind or another. Only
    // the built app on 8083 has the door to the service; the rest knock on
    // 8090 themselves. A tunnel is https, so it always has the door.
    if (here.protocol === 'http:' && here.port !== '8083') {
      return `${here.protocol}//${here.hostname || 'localhost'}:8090`;
    }
    return here.origin || FALLBACK;
  }
  return FALLBACK;
}

/**
 * A file the service kept is stored as a path, not as a whole address, so the
 * same message still finds its photo whether it is read on the laptop that
 * uploaded it or on a phone coming in through a tunnel.
 */
export function mediaSrc(url?: string): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('/')) return `${apiBase()}${url}`;
  return url;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = liveToken();
  const res = await fetch(`${apiBase()}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      // Every call carries who is making it, so the service can tell a signed
      // in phone from a page that simply knows an address.
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let message = 'The room did not answer.';
    try {
      const body = await res.json();
      if (body?.error) message = String(body.error);
    } catch {
      // A non JSON failure is still a failure; the plain line will do.
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export type SendInput = {
  channel: string;
  authorId: string;
  clientId: string;
  kind: 'text' | 'image' | 'video';
  body?: string;
  mediaUrl?: string;
  mediaKind?: string;
  mediaWidth?: number;
  mediaHeight?: number;
};

export const api = {
  health: () => request<{ ok: boolean; online: number; circles: number }>('/api/health'),

  history: (channel: string, user: string) =>
    request<History>(
      `/api/history?channel=${encodeURIComponent(channel)}&user=${encodeURIComponent(user)}`,
    ),

  importMessages: (channel: string, messages: unknown[]) =>
    request<{ added: number; total: number }>('/api/import', {
      method: 'POST',
      body: JSON.stringify({ channel, messages }),
    }),

  send: (input: SendInput) =>
    request<NetMessage>('/api/messages', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  react: (channel: string, messageId: string, userId: string, emoji: string) =>
    request<{ reactions: Record<string, string[]> }>('/api/react', {
      method: 'POST',
      body: JSON.stringify({ channel, messageId, userId, emoji }),
    }),

  read: (channel: string, userId: string, at?: string) =>
    request<{ at: string }>('/api/read', {
      method: 'POST',
      body: JSON.stringify({ channel, userId, at }),
    }),

  syncCircle: (payload: {
    id: string;
    name: string;
    blurb: string;
    hue: number;
    background: string;
    visibility: string;
    adminId: string;
    members: NetMember[];
  }) =>
    request<NetCircle>('/api/circles/sync', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  circle: (id: string, user: string) =>
    request<NetCircle>(
      `/api/circles/${encodeURIComponent(id)}?user=${encodeURIComponent(user)}`,
    ),

  editCircle: (
    id: string,
    userId: string,
    patch: { name?: string; background?: string; visibility?: string },
  ) => {
    const action = patch.name ? 'rename' : patch.background ? 'skin' : 'visibility';
    return request<NetCircle>(`/api/circles/${encodeURIComponent(id)}/${action}`, {
      method: 'POST',
      body: JSON.stringify({ userId, ...patch }),
    });
  },

  joinCircle: (id: string, user: NetMember) =>
    request<NetCircle>(`/api/circles/${encodeURIComponent(id)}/join`, {
      method: 'POST',
      body: JSON.stringify({ user }),
    }),

  leaveCircle: (id: string, userId: string) =>
    request<NetCircle>(`/api/circles/${encodeURIComponent(id)}/leave`, {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),

  invite: (id: string, userId: string, invitee: NetMember) =>
    request<{ invited?: NetMember }>(`/api/circles/${encodeURIComponent(id)}/invite`, {
      method: 'POST',
      body: JSON.stringify({ userId, invitee }),
    }),

  joinCall: (channel: string, user: NetMember) =>
    request<NetCall>('/api/calls/join', {
      method: 'POST',
      body: JSON.stringify({ channel, user }),
    }),

  leaveCall: (channel: string, userId: string) =>
    request<NetCall>('/api/calls/leave', {
      method: 'POST',
      body: JSON.stringify({ channel, userId }),
    }),

  ring: (channel: string, from: string, to: string, name: string) =>
    request<{ ringing: string }>('/api/calls/ring', {
      method: 'POST',
      body: JSON.stringify({ channel, from, to, name }),
    }),

  signal: (input: {
    channel: string;
    from: string;
    to: string;
    kind: 'offer' | 'answer' | 'ice';
    data: unknown;
  }) =>
    request<{ delivered: string }>('/api/calls/signal', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  posts: (user?: string) =>
    request<{ posts: Post[] }>(
      user ? `/api/posts?user=${encodeURIComponent(user)}` : '/api/posts',
    ),

  createPost: (input: {
    authorId: string;
    authorName: string;
    authorHue: number;
    intent: string;
    body: string;
    childName?: string;
    circleId?: string;
    media?: MediaItem[];
    music?: MusicTrack;
  }) =>
    request<Post>('/api/posts', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  editPost: (input: {
    postId: string;
    authorId: string;
    intent?: string;
    body?: string;
    media?: MediaItem[];
    music?: MusicTrack;
  }) =>
    request<Post>('/api/posts/edit', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  deletePost: (postId: string, authorId: string) =>
    request<{ deleted: string }>('/api/posts/delete', {
      method: 'POST',
      body: JSON.stringify({ postId, authorId }),
    }),

  toggleCandle: (postId: string, userId: string) =>
    request<{ postId: string; candleCount: number; userId: string; candled: boolean }>(
      '/api/posts/candle',
      {
        method: 'POST',
        body: JSON.stringify({ postId, userId }),
      },
    ),

  addComment: (input: {
    postId: string;
    authorId: string;
    body: string;
    parentId?: string;
  }) =>
    request<Comment>('/api/posts/comment', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  loveComment: (postId: string, commentId: string, userId: string) =>
    request<{
      postId: string;
      commentId: string;
      loveCount: number;
      userId: string;
      loved: boolean;
    }>('/api/posts/comment/love', {
      method: 'POST',
      body: JSON.stringify({ postId, commentId, userId }),
    }),
};

/**
 * One stream per browser, shared by every screen that needs to hear from the
 * service. It reconnects itself, because a laptop lid closes more often than a
 * server restarts.
 */
const listeners = new Set<(event: NetEvent) => void>();
let source: EventSource | null = null;
let sourceUser: string | null = null;
let retry: ReturnType<typeof setTimeout> | null = null;

function connect(userId: string) {
  if (typeof EventSource === 'undefined') return;
  if (source && sourceUser === userId) return;
  source?.close();
  sourceUser = userId;
  try {
    source = new EventSource(
      `${apiBase()}/api/stream?user=${encodeURIComponent(userId)}`,
    );
  } catch {
    source = null;
    return;
  }

  const types = [
    'hello',
    'message',
    'reaction',
    'read',
    'circle',
    'call',
    'signal',
    'ring',
    'invite',
    'post',
    'postDeleted',
    'candle',
    'comment',
    'love',
  ];
  for (const type of types) {
    source.addEventListener(type, (event) => {
      let data: any = null;
      try {
        data = JSON.parse((event as MessageEvent).data);
      } catch {
        // A frame without a body is a heartbeat, not news.
      }
      listeners.forEach((fn) => fn({ type, data }));
    });
  }

  source.onerror = () => {
    source?.close();
    source = null;
    if (retry) clearTimeout(retry);
    retry = setTimeout(() => {
      if (listeners.size > 0 && sourceUser) connect(sourceUser);
    }, 3500);
  };
}

export function subscribe(userId: string, listener: (event: NetEvent) => void) {
  listeners.add(listener);
  connect(userId);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      source?.close();
      source = null;
      sourceUser = null;
      if (retry) clearTimeout(retry);
    }
  };
}

/**
 * Photos and videos are handed to the service as files. On a phone the picker
 * gives a file:// address that fetch cannot open, so the form carries the
 * address instead of the bytes.
 */
export async function uploadMedia(
  uri: string,
  kind: 'image' | 'video',
): Promise<{ url: string; local: boolean; error?: string }> {
  let name = `upload.${kind === 'video' ? 'mp4' : 'jpg'}`;
  try {
    const form = new FormData();
    if (Platform.OS === 'web') {
      const blob = await (await fetch(uri)).blob();
      // Keep the real suffix so the file is served as what it is, not as a
      // jpeg that happens to contain a png.
      const ext = blob.type.split('/')[1]?.replace('jpeg', 'jpg');
      if (ext && /^[a-z0-9]{2,5}$/.test(ext)) name = `upload.${ext}`;
      form.append('file', blob, name);
    } else {
      form.append('file', {
        uri,
        name,
        type: kind === 'video' ? 'video/mp4' : 'image/jpeg',
      } as unknown as Blob);
    }
    const res = await fetch(`${apiBase()}/api/media`, { method: 'POST', body: form });
    if (!res.ok) throw new Error('the service could not keep that file');
    const body = (await res.json()) as { url: string };
    return { url: body.url, local: false };
  } catch (error) {
    // The bubble still shows on this device, and says so.
    return {
      url: uri,
      local: true,
      error: error instanceof Error ? error.message : 'that file stayed on this device',
    };
  }
}
