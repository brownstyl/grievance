import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import type { CallStatus } from '../chat/useCall';
import { fonts, radius, space, useTheme } from '../theme';
import { Avatar, Button, Sheet, Text } from './primitives';

export type CallPerson = {
  id: string;
  name: string;
  hue: number;
  anonymous?: boolean;
  photo?: string;
};

function clock(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${mins}:${rest.toString().padStart(2, '0')}`;
}

/**
 * The one screen that is allowed to be plain: a call needs a face, a state and
 * two buttons, not a page of controls. Closing it always ends the call, so a
 * microphone is never left open behind a screen nobody is looking at.
 */
export function CallSheet({
  visible,
  title,
  people,
  status,
  seconds,
  muted,
  error,
  onClose,
  onEnd,
  onToggleMute,
  incoming,
  onAccept,
  onDecline,
}: {
  visible: boolean;
  title: string;
  people: CallPerson[];
  status: CallStatus;
  seconds: number;
  muted: boolean;
  error: string | null;
  onClose: () => void;
  onEnd: () => void;
  onToggleMute: () => void;
  incoming: { from: string; name: string } | null;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const { c } = useTheme();

  if (incoming) {
    return (
      <Sheet visible={visible} onClose={onDecline} title="A voice call is here">
        <View style={{ alignItems: 'center', gap: 6, paddingBottom: space.md }}>
          <View
            style={{
              width: 74,
              height: 74,
              borderRadius: 37,
              backgroundColor: c.accentSoft,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 6,
            }}
          >
            <Ionicons name="call" size={30} color={c.accent} />
          </View>
          <Text style={{ fontFamily: fonts.display, fontSize: 22, color: c.ink }}>
            {incoming.name}
          </Text>
          <Text variant="meta">is calling you in {title}</Text>
          <Text
            variant="meta"
            style={{ textAlign: 'center', marginTop: 10, lineHeight: 19 }}
          >
            Your microphone turns on only if you answer.
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Answer" icon="call" onPress={onAccept} grow />
          <Button label="Not now" variant="ghost" onPress={onDecline} grow />
        </View>
      </Sheet>
    );
  }

  const waiting = status === 'waiting' || status === 'joining';
  const label = error
    ? error
    : status === 'live'
      ? clock(seconds)
      : status === 'joining'
        ? 'Reaching for your microphone'
        : 'Calling. The room is open.';

  return (
    <Sheet visible={visible} onClose={onClose} title="Voice call">
      <View style={{ alignItems: 'center', paddingBottom: space.md }}>
        <View
          style={{
            width: 96,
            height: 96,
            borderRadius: 48,
            borderWidth: 1,
            borderColor: status === 'live' ? c.accent : c.hairline,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: space.md,
          }}
        >
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: 36,
              backgroundColor: status === 'live' ? c.accent : c.accentSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons
              name={muted ? 'mic-off' : 'call'}
              size={28}
              color={status === 'live' ? c.onAccent : c.accent}
            />
          </View>
        </View>

        <Text
          center
          style={{ fontFamily: fonts.display, fontSize: 22, color: c.ink }}
        >
          {title}
        </Text>
        <Text
          variant="meta"
          style={{
            marginTop: 4,
            color: error ? c.danger : c.muted,
            textAlign: 'center',
            lineHeight: 19,
          }}
        >
          {label}
        </Text>

        {people.length > 0 ? (
          <View
            style={{
              flexDirection: 'row',
              marginTop: space.md,
              alignItems: 'center',
            }}
          >
            {people.slice(0, 4).map((person, index) => (
              <View
                key={person.id}
                style={{
                  marginLeft: index === 0 ? 0 : -8,
                  borderWidth: 2,
                  borderColor: c.surface,
                  borderRadius: 22,
                }}
              >
                <Avatar
                  name={person.name}
                  hue={person.hue}
                  anonymous={person.anonymous}
                  photo={person.photo}
                  size={36}
                />
              </View>
            ))}
            <Text variant="meta" style={{ marginLeft: 8 }}>
              {people.length === 1 ? `${people[0].name} is here` : `${people.length} here`}
            </Text>
          </View>
        ) : waiting ? (
          <Text variant="meta" style={{ marginTop: space.sm }}>
            Waiting for someone to pick up.
          </Text>
        ) : null}
      </View>

      {error ? (
        <View
          style={{
            padding: 12,
            borderRadius: radius.md,
            backgroundColor: c.surfaceAlt,
            marginBottom: space.md,
          }}
        >
          <Text variant="meta" style={{ lineHeight: 19 }}>
            Sound needs a browser that allows the microphone. You can still write
            to each other here.
          </Text>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {status === 'idle' ? (
          <Button label="Start the call" icon="call" onPress={onAccept} grow />
        ) : (
          <>
            <Button
              label={muted ? 'Sound on' : 'Mute'}
              icon={muted ? 'mic-off' : 'mic'}
              variant="tonal"
              onPress={onToggleMute}
              grow
            />
            <Button label="End" icon="call" variant="danger" onPress={onEnd} grow />
          </>
        )}
      </View>

      <Text
        variant="meta"
        style={{ marginTop: space.md, textAlign: 'center', lineHeight: 18 }}
      >
        Voice only for now. No camera opens, and nothing is recorded.
      </Text>
    </Sheet>
  );
}
