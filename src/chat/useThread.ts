import { useCallback, useEffect, useRef, useState } from 'react';

import {
  api,
  subscribe,
  uploadMedia,
  type NetCircle,
  type NetMessage,
} from '../net';
import { useApp } from '../store';
import type { Message } from '../types';

/**
 * One conversation, with the service as the shared copy and the device as the
 * floor it falls back to. Sending is optimistic: the bubble appears before the
 * round trip, then the service's answer replaces it. A failed send keeps the
 * bubble and marks it local rather than throwing it away.
 */

const toMessage = (m: NetMessage): Message => ({
  id: m.id,
  clientId: m.clientId,
  authorId: m.authorId,
  body: m.body ?? '',
  createdAt: m.createdAt,
  kind: m.kind ?? 'text',
  mediaUrl: m.mediaUrl,
  mediaWidth: m.mediaWidth,
  mediaHeight: m.mediaHeight,
  reactions: m.reactions ?? {},
  local: false,
});

function upsert(list: Message[], incoming: Message): Message[] {
  if (incoming.clientId) {
    const byClient = list.findIndex((m) => m.clientId === incoming.clientId);
    if (byClient >= 0) {
      const next = [...list];
      next[byClient] = incoming;
      return next;
    }
  }
  const at = list.findIndex((m) => m.id === incoming.id);
  if (at >= 0) {
    const next = [...list];
    next[at] = incoming;
    return next;
  }
  return [...list, incoming];
}

export type SendArgs = {
  body?: string;
  mediaUri?: string;
  mediaKind?: 'image' | 'video';
  mediaWidth?: number;
  mediaHeight?: number;
};

export function useThread({
  channel,
  seed,
  circleId,
  onCircle,
}: {
  channel: string;
  seed: Message[];
  circleId?: string;
  onCircle?: (circle: NetCircle) => void;
}) {
  const me = useApp((s) => s.me);
  const [messages, setMessages] = useState<Message[]>(seed);
  const [online, setOnline] = useState(false);
  const [ready, setReady] = useState(false);
  const [reads, setReads] = useState<Record<string, string>>({});
  const [onlinePeople, setOnlinePeople] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const seedRef = useRef(seed);
  const onCircleRef = useRef(onCircle);
  onCircleRef.current = onCircle;
  const lastRead = useRef(0);

  const load = useCallback(async () => {
    setReady(false);
    setError(null);
    try {
      const data = await api.history(channel, me.id);
      setOnline(true);
      if (data.messages.length === 0 && seedRef.current.length > 0) {
        // The first time a room is opened, whatever is on this device becomes
        // the shared history. After that the service is the copy.
        await api.importMessages(channel, seedRef.current).catch(() => null);
        setMessages(seedRef.current);
      } else {
        setMessages(data.messages.map(toMessage));
      }
      setReads(data.reads ?? {});
      setOnlinePeople((data.online ?? []).filter((id) => id !== me.id));
      if (data.circle) onCircleRef.current?.(data.circle);
    } catch (err) {
      setOnline(false);
      setMessages(seedRef.current);
      setError(
        err instanceof Error ? err.message : 'The shared room is not answering.',
      );
    } finally {
      setReady(true);
    }
  }, [channel, me.id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(
    () =>
      subscribe(me.id, (event) => {
        const data = event.data;
        if (!data) return;
        if (event.type === 'message' && data.channel === channel) {
          setMessages((list) => upsert(list, toMessage(data as NetMessage)));
          setOnline(true);
          setError(null);
        }
        if (event.type === 'reaction' && data.channel === channel) {
          setMessages((list) =>
            list.map((m) =>
              m.id === data.messageId
                ? { ...m, reactions: data.reactions as Record<string, string[]> }
                : m,
            ),
          );
        }
        if (event.type === 'read' && data.channel === channel) {
          setReads((current) => ({ ...current, [data.userId]: data.at }));
        }
        if (event.type === 'circle' && circleId && data.id === circleId) {
          onCircleRef.current?.(data as NetCircle);
        }
      }),
    [channel, circleId, me.id],
  );

  useEffect(() => {
    if (!ready || messages.length === 0) return;
    const now = Date.now();
    if (now - lastRead.current < 1200) return;
    lastRead.current = now;
    setReads((current) => ({ ...current, [me.id]: new Date(now).toISOString() }));
    api.read(channel, me.id).catch(() => {
      // Reading a room offline is not a failure anyone needs told about.
    });
  }, [channel, me.id, messages.length, ready]);

  const send = useCallback(
    async (args: SendArgs) => {
      const body = (args.body ?? '').trim();
      if (!body && !args.mediaUri) return;

      const clientId = `c_${Date.now().toString(36)}${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      let mediaUrl = args.mediaUri;
      let mediaLocal = false;
      if (args.mediaUri && args.mediaKind) {
        const uploaded = await uploadMedia(args.mediaUri, args.mediaKind);
        mediaUrl = uploaded.url;
        mediaLocal = uploaded.local;
      }

      const optimistic: Message = {
        id: `tmp_${clientId}`,
        clientId,
        authorId: me.id,
        body,
        createdAt: new Date().toISOString(),
        kind: args.mediaKind ?? 'text',
        mediaUrl,
        mediaWidth: args.mediaWidth,
        mediaHeight: args.mediaHeight,
        reactions: {},
        local: mediaLocal,
      };
      setMessages((list) => [...list, optimistic]);

      try {
        const saved = await api.send({
          channel,
          authorId: me.id,
          clientId,
          kind: args.mediaKind ?? 'text',
          body,
          mediaUrl: args.mediaUri ? mediaUrl : undefined,
          mediaKind: args.mediaKind,
          mediaWidth: args.mediaWidth,
          mediaHeight: args.mediaHeight,
        });
        setOnline(true);
        setError(null);
        setMessages((list) => upsert(list, toMessage(saved)));
      } catch (err) {
        setOnline(false);
        setError(
          err instanceof Error
            ? err.message
            : 'This message is staying on this device.',
        );
        setMessages((list) =>
          list.map((m) => (m.clientId === clientId ? { ...m, local: true } : m)),
        );
      }
    },
    [channel, me.id],
  );

  const react = useCallback(
    (messageId: string, emoji: string) => {
      setMessages((list) =>
        list.map((m) => {
          if (m.id !== messageId) return m;
          const current = m.reactions ?? {};
          const users = current[emoji] ?? [];
          const mine = users.includes(me.id);
          const nextUsers = mine
            ? users.filter((id) => id !== me.id)
            : [...users, me.id];
          const next = { ...current };
          if (nextUsers.length > 0) next[emoji] = nextUsers;
          else delete next[emoji];
          return { ...m, reactions: next };
        }),
      );
      api.react(channel, messageId, me.id, emoji).catch(() => {
        // The next frame from the service puts the true count back.
      });
    },
    [channel, me.id],
  );

  const markRead = useCallback(() => {
    const now = Date.now();
    if (now - lastRead.current < 1200) return;
    lastRead.current = now;
    setReads((current) => ({ ...current, [me.id]: new Date(now).toISOString() }));
    api.read(channel, me.id).catch(() => {});
  }, [channel, me.id]);

  return {
    messages,
    online,
    ready,
    reads,
    onlinePeople,
    error,
    send,
    react,
    markRead,
    reload: load,
  };
}
