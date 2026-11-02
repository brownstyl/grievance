import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { askKinds } from '../../src/seed';
import { authorOf, useApp } from '../../src/store';
import { fonts, radius, space, useTheme, useViewport } from '../../src/theme';
import { daysLabel } from '../../src/time';
import type { AskKind } from '../../src/types';
import {
  Button,
  Card,
  Field,
  Gutter,
  Page,
  PageHeader,
  Sheet,
  Tap,
  Text,
} from '../../src/ui/primitives';

const WHEN = [
  { label: 'Tomorrow', days: 1 },
  { label: 'In a few days', days: 3 },
  { label: 'This week', days: 7 },
  { label: 'Next week', days: 14 },
];

const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(9, 0, 0, 0);
  return d.toISOString();
};

export default function VillageScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide } = useViewport();

  const asks = useApp((s) => s.asks);
  const authors = useApp((s) => s.authors);
  const helpAsk = useApp((s) => s.helpAsk);
  const addAsk = useApp((s) => s.addAsk);

  const [asking, setAsking] = useState(false);
  const [kind, setKind] = useState<AskKind>('meal');
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [days, setDays] = useState(3);

  const open = asks.filter((a) => !a.fulfilled);
  const done = asks.filter((a) => a.fulfilled);

  const submit = () => {
    if (!title.trim()) return;
    addAsk({ title, detail, kind, neededBy: inDays(days) });
    setTitle('');
    setDetail('');
    setKind('meal');
    setDays(3);
    setAsking(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Page>
        <PageHeader
          eyebrow="The village"
          title="Ask for a thing, not for sympathy."
          subtitle="People here want to help and don’t know how. “A ride on Thursday” is easier to answer than “I’m struggling.”"
          right={
            isWide ? (
              <Button label="Ask for help" icon="hand-left" onPress={() => setAsking(true)} />
            ) : undefined
          }
        />

        {/* On a phone the action gets its own full width row under the
            subtitle, so it never squeezes the title or floats over a card. */}
        {isWide ? null : (
          <Gutter style={{ paddingBottom: space.md }}>
            <Button
              label="Ask for help"
              icon="hand-left"
              full
              onPress={() => setAsking(true)}
            />
          </Gutter>
        )}

        <Gutter style={{ gap: space.md }}>
          <Text variant="caps">Open asks</Text>

          {open.map((ask) => {
            const author = authorOf(authors, ask.authorId);
            const kindInfo = askKinds[ask.kind];
            return (
              <Card key={ask.id}>
                <View style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        paddingHorizontal: 9,
                        paddingVertical: 4,
                        borderRadius: radius.pill,
                        backgroundColor: c.accentSoft,
                      }}
                    >
                      <Ionicons name={kindInfo.icon as never} size={11} color={c.accent} />
                      <Text style={{ fontFamily: fonts.semibold, fontSize: 10.5, color: c.accent }}>
                        {kindInfo.label.toUpperCase()}
                      </Text>
                    </View>
                    <Text variant="meta">needed {daysLabel(ask.neededBy)}</Text>
                  </View>

                  <Text style={{ fontFamily: fonts.medium, fontSize: 15.5, lineHeight: 21, color: c.ink }}>
                    {ask.title}
                  </Text>
                  <Text variant="body" style={{ fontSize: 14, color: c.inkSoft }}>
                    {ask.detail}
                  </Text>

                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginTop: 6,
                      gap: space.md,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text variant="meta" numberOfLines={1}>
                        {author.name}
                      </Text>
                      <Text variant="meta" style={{ color: c.sage }}>
                        {ask.helpers === 0
                          ? 'No one has offered yet'
                          : `${ask.helpers} ${ask.helpers === 1 ? 'person' : 'people'} offered`}
                      </Text>
                    </View>
                    <Button
                      size="sm"
                      label={ask.iAmHelping ? 'You’re helping' : 'I can help'}
                      variant={ask.iAmHelping ? 'tonal' : 'primary'}
                      icon={ask.iAmHelping ? 'checkmark' : undefined}
                      onPress={() => helpAsk(ask.id)}
                    />
                  </View>
                </View>
              </Card>
            );
          })}

          {done.length > 0 ? (
            <>
              <Text variant="caps" style={{ marginTop: space.lg }}>
                Handled
              </Text>
              {done.map((ask) => (
                <Card key={ask.id} tone="alt">
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Ionicons name="checkmark-circle" size={18} color={c.sage} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: fonts.medium, fontSize: 14.5, color: c.inkSoft }}>
                        {ask.title}
                      </Text>
                      <Text variant="meta">{ask.helpers} people showed up</Text>
                    </View>
                  </View>
                </Card>
              ))}
            </>
          ) : null}

          <View
            style={{
              flexDirection: 'row',
              gap: 10,
              marginTop: space.md,
              padding: space.md,
              borderRadius: radius.md,
              backgroundColor: c.surfaceAlt,
            }}
          >
            <Ionicons name="lock-closed-outline" size={16} color={c.muted} />
            <Text variant="meta" style={{ flex: 1 }}>
              There is no money here. Not in this version, and never as a
              requirement. If someone asks you for cash, report it. That is the one
              thing this place does not tolerate.
            </Text>
          </View>
        </Gutter>
      </Page>

      <Sheet visible={asking} onClose={() => setAsking(false)} title="What do you need?">
        <View style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(Object.keys(askKinds) as AskKind[]).map((k) => {
              const active = kind === k;
              return (
                <Tap key={k} onPress={() => setKind(k)}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: radius.pill,
                      backgroundColor: active ? c.accentSoft : c.surfaceAlt,
                      borderWidth: 1,
                      borderColor: active ? c.accent : 'transparent',
                    }}
                  >
                    <Ionicons
                      name={askKinds[k].icon as never}
                      size={13}
                      color={active ? c.accent : c.muted}
                    />
                    <Text
                      style={{
                        fontFamily: fonts.medium,
                        fontSize: 12.5,
                        color: active ? c.accent : c.inkSoft,
                      }}
                    >
                      {askKinds[k].label}
                    </Text>
                  </View>
                </Tap>
              );
            })}
          </View>

          <Field
            label="What is it?"
            value={title}
            onChangeText={setTitle}
            placeholder="A ride to the cemetery on the 4th"
          />
          <Field
            label="Anything they should know?"
            value={detail}
            onChangeText={setDetail}
            placeholder="Twenty minutes each way. I shouldn’t drive that morning."
            multiline
            style={{ minHeight: 80 }}
          />

          <View style={{ gap: 8 }}>
            <Text variant="caps">Needed by</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {WHEN.map((w) => (
                <Tap key={w.days} onPress={() => setDays(w.days)}>
                  <View
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: radius.pill,
                      backgroundColor: days === w.days ? c.accentSoft : c.surfaceAlt,
                      borderWidth: 1,
                      borderColor: days === w.days ? c.accent : 'transparent',
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: fonts.medium,
                        fontSize: 12.5,
                        color: days === w.days ? c.accent : c.inkSoft,
                      }}
                    >
                      {w.label}
                    </Text>
                  </View>
                </Tap>
              ))}
            </View>
          </View>

          <Button label="Ask the village" onPress={submit} disabled={!title.trim()} full />
        </View>
      </Sheet>
    </View>
  );
}
