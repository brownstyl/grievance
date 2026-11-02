import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DEFAULT_SKIN, skinOf } from '../../src/chat/skins';
import { useApp } from '../../src/store';
import { fonts, radius, space, useTheme } from '../../src/theme';
import { relativeTime } from '../../src/time';
import type { Circle, CircleVisibility } from '../../src/types';
import {
  Button,
  Card,
  Field,
  Gutter,
  Page,
  PageHeader,
  SectionLabel,
  Sheet,
  Tap,
  Text,
} from '../../src/ui/primitives';

export default function CirclesScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();

  const circles = useApp((s) => s.circles);
  const joinCircle = useApp((s) => s.joinCircle);
  const createCircle = useApp((s) => s.createCircle);
  const me = useApp((s) => s.me);

  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [blurb, setBlurb] = useState('');
  const [visibility, setVisibility] = useState<CircleVisibility>('public');

  const joined = circles.filter((x) => x.joined);
  const rest = circles.filter((x) => !x.joined);

  const submit = () => {
    const id = createCircle({ name, blurb, visibility });
    if (!id) return;
    setName('');
    setBlurb('');
    setVisibility('public');
    setCreating(false);
    router.push(`/chat/${id}`);
  };

  const aside = (
    <View style={{ gap: 18 }}>
      <View>
        <SectionLabel>A room of your own</SectionLabel>
        <Text variant="body" style={{ fontSize: 14 }}>
          A circle can be two people. Name it after something true: “Mothers of
          sons”, “The first year”, “People who know the 4th of August”. You do not
          need a crowd.
        </Text>
        <Button
          label="Open a circle"
          icon="add"
          onPress={() => setCreating(true)}
          style={{ marginTop: 12 }}
        />
      </View>

      <View>
        <SectionLabel>What we promise</SectionLabel>
        <Text variant="meta" style={{ lineHeight: 19 }}>
          Nothing you write in a circle appears on your profile. Every room has a
          human moderator and an hourly check on the ones that need it. You can
          leave without explaining.
        </Text>
      </View>

      <View
        style={{
          padding: 14,
          borderRadius: radius.md,
          backgroundColor: c.surfaceAlt,
          gap: 6,
        }}
      >
        <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: c.ink }}>
          {joined.length} {joined.length === 1 ? 'room' : 'rooms'} held
        </Text>
        <Text variant="meta" style={{ lineHeight: 18 }}>
          You are carrying {joined.length === 0 ? 'nothing yet' : 'these with other people'}.
        </Text>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Page aside={aside}>
        <PageHeader
          eyebrow="Circles"
          title="Small rooms, not a crowd."
          subtitle="You don’t have to say it to everybody. Join one room, open one of your own, and stay as long as you need."
          right={
            <Tap onPress={() => setCreating(true)} accessibilityLabel="Create a circle">
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 7,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderRadius: radius.pill,
                  backgroundColor: c.accent,
                }}
              >
                <Ionicons name="add" size={15} color={c.onAccent} />
                <Text
                  style={{ fontFamily: fonts.semibold, fontSize: 12.5, color: c.onAccent }}
                >
                  Create
                </Text>
              </View>
            </Tap>
          }
        />

        <Gutter style={{ gap: space.md }}>
          {joined.length > 0 ? (
            <>
              <SectionLabel>Rooms you’re in</SectionLabel>
              {joined.map((circle) => (
                <JoinedCircle
                  key={circle.id}
                  circle={circle}
                  mine={circle.createdBy === me.id}
                />
              ))}
            </>
          ) : null}

          <View style={{ height: space.sm }} />
          <SectionLabel>{joined.length > 0 ? 'Open to step into' : 'Rooms open to you'}</SectionLabel>
          <Text variant="meta" style={{ marginBottom: 2 }}>
            Open rooms anyone can join. A room marked invite only needs someone
            inside to bring you in.
          </Text>

          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: space.sm,
            }}
          >
            {rest.map((circle) => {
              const locked = circle.visibility === 'private';
              return (
              <View
                key={circle.id}
                style={{ flexGrow: 1, flexBasis: 260, maxWidth: '100%' }}
              >
                <Card tone="alt" style={{ height: '100%' }}>
                  <View style={{ gap: space.sm }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Text
                        style={{
                          fontFamily: fonts.medium,
                          fontSize: 15,
                          color: c.ink,
                          flex: 1,
                        }}
                      >
                        {circle.name}
                      </Text>
                      {locked ? (
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 8,
                            paddingVertical: 3,
                            borderRadius: radius.pill,
                            backgroundColor: c.surfaceAlt,
                          }}
                        >
                          <Ionicons name="lock-closed" size={9} color={c.muted} />
                          <Text
                            style={{ fontFamily: fonts.semibold, fontSize: 9.5, color: c.muted }}
                          >
                            INVITE ONLY
                          </Text>
                        </View>
                      ) : null}
                      {circle.moderated ? (
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 8,
                            paddingVertical: 3,
                            borderRadius: radius.pill,
                            backgroundColor: c.sageSoft,
                          }}
                        >
                          <Ionicons name="shield-checkmark" size={10} color={c.sage} />
                          <Text
                            style={{ fontFamily: fonts.semibold, fontSize: 9.5, color: c.sage }}
                          >
                            MODERATED
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text variant="body" style={{ fontSize: 13.5, lineHeight: 21 }}>
                      {circle.blurb}
                    </Text>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginTop: 2,
                      }}
                    >
                      <Text variant="meta">
                        {circle.memberCount.toLocaleString('en-US')} people
                      </Text>
                      {locked ? (
                        <Tap
                          onPress={() => router.push(`/chat/${circle.id}`)}
                          accessibilityLabel={`Ask to enter ${circle.name}`}
                        >
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 5,
                              paddingHorizontal: 12,
                              paddingVertical: 7,
                              borderRadius: radius.pill,
                              borderWidth: StyleSheet.hairlineWidth,
                              borderColor: c.hairline,
                            }}
                          >
                            <Ionicons name="lock-closed-outline" size={11} color={c.muted} />
                            <Text
                              style={{ fontFamily: fonts.medium, fontSize: 12, color: c.muted }}
                            >
                              By invite
                            </Text>
                          </View>
                        </Tap>
                      ) : (
                        <Button
                          label="Join"
                          size="sm"
                          onPress={() => joinCircle(circle.id)}
                        />
                      )}
                    </View>
                  </View>
                </Card>
              </View>
              );
            })}
          </View>

          <Card tone="alt" style={{ marginTop: space.md }}>
            <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: c.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="add" size={19} color={c.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 14.5, color: c.ink }}>
                  Nothing fits?
                </Text>
                <Text variant="meta" style={{ marginTop: 2 }}>
                  Open a room and invite the two people who actually know.
                </Text>
              </View>
              <Button label="Create" size="sm" onPress={() => setCreating(true)} />
            </View>
          </Card>
        </Gutter>
      </Page>

      <Sheet
        visible={creating}
        onClose={() => {
          setCreating(false);
          setVisibility('public');
        }}
        title="Open a circle"
        subtitle="You set the temperature of this room. It starts quiet, with only you in it."
      >
        <View style={{ gap: 14 }}>
          <Field
            label="What is it called?"
            value={name}
            onChangeText={setName}
            placeholder="The first year"
            maxLength={48}
            autoFocus
          />
          <Field
            label="One line about who it’s for"
            value={blurb}
            onChangeText={setBlurb}
            placeholder="For anyone whose child should be starting school this month."
            multiline
            maxLength={180}
            style={{ minHeight: 64 }}
          />

          <View style={{ gap: 8 }}>
            <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: c.ink }}>
              Who can walk in?
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Choice
                active={visibility === 'public'}
                icon="earth-outline"
                title="Open"
                body="Any member can find it and bring a friend."
                onPress={() => setVisibility('public')}
              />
              <Choice
                active={visibility === 'private'}
                icon="lock-closed-outline"
                title="Invite only"
                body="Only people you bring in can enter."
                onPress={() => setVisibility('private')}
              />
            </View>
            <Text variant="meta" style={{ lineHeight: 18 }}>
              {visibility === 'private'
                ? 'A private room is invisible in the open list. You can change this later if the family decides otherwise.'
                : 'An open room can be found by anyone in the village. You can lock it later if it grows too loud.'}
            </Text>
          </View>

          <View
            style={{
              gap: 6,
              padding: 12,
              borderRadius: radius.md,
              backgroundColor: c.surfaceAlt,
            }}
          >
            <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: c.ink }}>
              What happens next
            </Text>
            <Text variant="meta" style={{ lineHeight: 18 }}>
              {visibility === 'private'
                ? 'The room opens with you as the only member. Share its short link with the people you trust. No one else can find it by searching.'
                : 'The room opens with you as the only member. Anyone with the link can step in, and you stay the one who holds the key.'}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button
              label="Open the room"
              onPress={submit}
              disabled={!name.trim()}
              style={{ flex: 1, alignSelf: 'stretch' }}
            />
            <Button label="Cancel" variant="ghost" onPress={() => setCreating(false)} />
          </View>
        </View>
      </Sheet>
    </View>
  );
}

function JoinedCircle({ circle, mine }: { circle: Circle; mine: boolean }) {
  const { c, dark } = useTheme();
  const last = circle.messages[circle.messages.length - 1];
  const skin = skinOf(circle.background ?? DEFAULT_SKIN);
  const wall = dark ? skin.night : skin.colors;

  return (
    <Tap onPress={() => router.push(`/chat/${circle.id}`)}>
      <Card>
        <LinearGradient
          colors={wall}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            height: 4,
            borderRadius: 2,
            marginBottom: space.md,
          }}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View
            style={{
              width: 46,
              height: 46,
              borderRadius: 23,
              backgroundColor: `hsla(${circle.hue}, 34%, ${dark ? 60 : 44}%, ${dark ? 0.22 : 0.2})`,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons
              name={circle.moderated ? 'shield-outline' : 'people-outline'}
              size={20}
              color={`hsl(${circle.hue}, 34%, ${dark ? 74 : 38}%)`}
            />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text
                numberOfLines={2}
                style={{
                  fontFamily: fonts.medium,
                  fontSize: 15,
                  color: c.ink,
                  flexShrink: 1,
                }}
              >
                {circle.name}
              </Text>
              {mine ? (
                <Ionicons name="key" size={12} color={c.accent} />
              ) : null}
              {circle.visibility === 'private' ? (
                <Ionicons name="lock-closed" size={11} color={c.muted} />
              ) : null}
            </View>
            {/* Two lines, so the last thing said reads as a sentence instead of
                a chopped word at the end of one. */}
            <Text variant="meta" numberOfLines={2}>
              {mine ? 'You host · ' : ''}
              {last
                ? last.body
                : `${circle.memberCount} ${circle.memberCount === 1 ? 'person' : 'people'} · quiet so far`}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            {last ? (
              <Text variant="meta" style={{ fontSize: 10.5 }}>
                {relativeTime(last.createdAt)}
              </Text>
            ) : null}
            <Ionicons name="chevron-forward" size={15} color={c.muted} />
          </View>
        </View>
      </Card>
    </Tap>
  );
}

/** Two doors, said plainly: one anyone can push, one only a key opens. */
function Choice({
  active,
  icon,
  title,
  body,
  onPress,
}: {
  active: boolean;
  icon: 'earth-outline' | 'lock-closed-outline';
  title: string;
  body: string;
  onPress: () => void;
}) {
  const { c } = useTheme();

  return (
    <Tap
      onPress={onPress}
      accessibilityLabel={`${title}. ${body}`}
      style={{ flex: 1 }}
    >
      <View
        style={{
          flex: 1,
          gap: 5,
          padding: 12,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: active ? c.accent : c.hairline,
          backgroundColor: active ? c.accentSoft : 'transparent',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name={icon} size={14} color={active ? c.accent : c.muted} />
          <Text
            style={{
              fontFamily: fonts.semibold,
              fontSize: 12.5,
              color: active ? c.accent : c.ink,
            }}
          >
            {title}
          </Text>
        </View>
        <Text variant="meta" style={{ fontSize: 11, lineHeight: 16 }}>
          {body}
        </Text>
      </View>
    </Tap>
  );
}
