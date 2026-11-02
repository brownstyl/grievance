import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { api, subscribe } from '../net';
import { useApp } from '../store';

/**
 * Voice for two or for a room.
 *
 * The service only carries the handshake; the sound itself goes browser to
 * browser. Everyone who joins is connected to everyone else, so four people in
 * a circle can hear each other at once without a media server. Video is left
 * out on purpose: the microphone is the part people asked for first.
 */

export type CallStatus = 'idle' | 'joining' | 'waiting' | 'live';

const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];

export function useCall(channel: string) {
  const me = useApp((s) => s.me);
  const meId = me.id;
  const displayName = me.anonymous ? me.anonymousName : me.name;

  const [status, setStatus] = useState<CallStatus>('idle');
  const [peers, setPeers] = useState<string[]>([]);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [incoming, setIncoming] = useState<{ from: string; name: string } | null>(null);
  const [seconds, setSeconds] = useState(0);

  const pcs = useRef(new Map<string, RTCPeerConnection>());
  const media = useRef<MediaStream | null>(null);
  const audio = useRef(new Map<string, HTMLAudioElement>());
  const active = useRef(false);
  const startedAt = useRef(0);

  const ensurePeer = useCallback(
    (peerId: string) => {
      if (typeof RTCPeerConnection === 'undefined') return null;
      const existing = pcs.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: ICE });
      pcs.current.set(peerId, pc);

      const stream = media.current;
      stream?.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        api
          .signal({
            channel,
            from: meId,
            to: peerId,
            kind: 'ice',
            data: event.candidate.toJSON(),
          })
          .catch(() => {});
      };

      pc.ontrack = (event) => {
        if (Platform.OS !== 'web' || typeof document === 'undefined') return;
        let element = audio.current.get(peerId);
        if (!element) {
          element = document.createElement('audio');
          element.autoplay = true;
          element.style.display = 'none';
          document.body.appendChild(element);
          audio.current.set(peerId, element);
        }
        element.srcObject = event.streams[0] ?? null;
        void element.play().catch(() => {});
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setStatus('live');
          if (!startedAt.current) startedAt.current = Date.now();
        }
      };

      return pc;
    },
    [channel, meId],
  );

  const offerTo = useCallback(
    async (peerId: string) => {
      try {
        const pc = ensurePeer(peerId);
        if (!pc) return;
        const offer = await pc.createOffer({ offerToReceiveAudio: true });
        await pc.setLocalDescription(offer);
        await api.signal({
          channel,
          from: meId,
          to: peerId,
          kind: 'offer',
          data: pc.localDescription,
        });
      } catch {
        // A peer that leaves mid handshake is not an error worth a dialog.
      }
    },
    [channel, ensurePeer, meId],
  );

  /**
   * The smaller id opens the handshake, so two people joining at the same
   * second do not both send an offer and deadlock each other.
   */
  const applyRoster = useCallback(
    (members: Record<string, boolean>) => {
      const others = Object.keys(members ?? {}).filter((id) => id !== meId);
      setPeers(others);
      others.forEach((id) => {
        if (meId < id && !pcs.current.has(id)) void offerTo(id);
      });
      if (others.length > 0 && !startedAt.current) startedAt.current = Date.now();
    },
    [meId, offerTo],
  );

  const join = useCallback(async () => {
    if (active.current) return;
    setError(null);
    setStatus('joining');
    try {
      if (
        Platform.OS !== 'web' ||
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof RTCPeerConnection === 'undefined'
      ) {
        throw new Error('Voice calls are currently supported on web browsers.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      });
      media.current = stream;
      active.current = true;
      setStatus('waiting');
      const call = await api.joinCall(channel, {
        id: meId,
        name: displayName,
        hue: me.hue,
      });
      applyRoster(call.members ?? {});
    } catch (err) {
      active.current = false;
      media.current?.getTracks().forEach((track) => track.stop());
      media.current = null;
      setStatus('idle');
      setError(
        err instanceof Error
          ? err.message
          : 'The microphone was not available.',
      );
    }
  }, [applyRoster, channel, displayName, me.hue, meId]);

  const leave = useCallback(() => {
    active.current = false;
    pcs.current.forEach((pc) => pc.close());
    pcs.current.clear();
    media.current?.getTracks().forEach((track) => track.stop());
    media.current = null;
    audio.current.forEach((element) => {
      element.srcObject = null;
      element.remove();
    });
    audio.current.clear();
    startedAt.current = 0;
    setPeers([]);
    setSeconds(0);
    setMuted(false);
    setStatus('idle');
    api.leaveCall(channel, meId).catch(() => {});
  }, [channel, meId]);

  const toggleMute = useCallback(() => {
    setMuted((was) => {
      const next = !was;
      media.current?.getAudioTracks().forEach((track) => {
        track.enabled = !next;
      });
      return next;
    });
  }, []);

  const ring = useCallback(
    async (to: string) => {
      await api.ring(channel, meId, to, displayName).catch(() => {});
    },
    [channel, displayName, meId],
  );

  useEffect(
    () =>
      subscribe(meId, (event) => {
        const data = event.data;
        if (!data) return;

        if (event.type === 'signal' && data.channel === channel) {
          const from = String(data.from ?? '');
          if (!from || from === meId) return;
          if (
            typeof RTCPeerConnection === 'undefined' ||
            typeof RTCSessionDescription === 'undefined' ||
            typeof RTCIceCandidate === 'undefined'
          ) {
            return;
          }
          if (data.kind === 'offer') {
            void (async () => {
              try {
                const pc = ensurePeer(from);
                if (!pc) return;
                await pc.setRemoteDescription(new RTCSessionDescription(data.data));
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                await api.signal({
                  channel,
                  from: meId,
                  to: from,
                  kind: 'answer',
                  data: pc.localDescription,
                });
              } catch {
                // The other side will try again on the next join.
              }
            })();
          } else if (data.kind === 'answer') {
            pcs.current
              .get(from)
              ?.setRemoteDescription(new RTCSessionDescription(data.data))
              .catch(() => {});
          } else if (data.kind === 'ice') {
            const pc = pcs.current.get(from);
            if (pc) void pc.addIceCandidate(new RTCIceCandidate(data.data)).catch(() => {});
          }
        }

        if (event.type === 'call' && data.channel === channel) {
          applyRoster(data.members ?? {});
        }

        if (
          event.type === 'ring' &&
          data.channel === channel &&
          data.from !== meId
        ) {
          setIncoming({
            from: String(data.from),
            name: data.name ? String(data.name) : 'Someone in the room',
          });
        }
      }),
    [applyRoster, channel, ensurePeer, meId],
  );

  useEffect(() => {
    if (status !== 'live') return;
    const timer = setInterval(() => {
      if (startedAt.current) {
        setSeconds(Math.floor((Date.now() - startedAt.current) / 1000));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [status]);

  useEffect(
    () => () => {
      active.current = false;
      pcs.current.forEach((pc) => pc.close());
      pcs.current.clear();
      media.current?.getTracks().forEach((track) => track.stop());
      media.current = null;
      audio.current.forEach((element) => {
        element.srcObject = null;
        element.remove();
      });
      audio.current.clear();
      api.leaveCall(channel, meId).catch(() => {});
    },
    [channel, meId],
  );

  return {
    status,
    peers,
    muted,
    error,
    incoming,
    seconds,
    join,
    leave,
    toggleMute,
    ring,
    accept: useCallback(async () => {
      setIncoming(null);
      await join();
    }, [join]),
    decline: useCallback(() => setIncoming(null), []),
  };
}
