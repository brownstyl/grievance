import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '../../src/store';
import { fonts, radius, space, useTheme, useViewport } from '../../src/theme';
import { daysLabel, daysUntil, formatShortDate, nextOccurrence } from '../../src/time';
import { CandleGlyph } from '../../src/ui/Candle';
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

export default function RitualsScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide } = useViewport();

  const rituals = useApp((s) => s.rituals);
  const lightRitualCandle = useApp((s) => s.lightRitualCandle);
  const toggleRemind = useApp((s) => s.toggleRemind);
  const addRitual = useApp((s) => s.addRitual);
  const childName = useApp((s) => s.tribute.childName);

  const [lit, setLit] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [month, setMonth] = useState('');
  const [day, setDay] = useState('');

  const upcoming = [...rituals]
    .filter((r) => daysUntil(r.date) >= 0)
    .sort((a, b) => daysUntil(a.date) - daysUntil(b.date));

  const soon = upcoming.filter((r) => daysUntil(r.date) <= 30);
  const later = upcoming.filter((r) => daysUntil(r.date) > 30);

  const monthNum = Number(month);
  const dayNum = Number(day);
  const validDate =
    Number.isInteger(monthNum) && monthNum >= 1 && monthNum <= 12 &&
    Number.isInteger(dayNum) && dayNum >= 1 && dayNum <= 31;
  const preview = validDate ? formatShortDate(nextOccurrence(monthNum, dayNum)) : '';

  const submit = () => {
    if (!title.trim() || !validDate) return;
    addRitual({
      title,
      date: nextOccurrence(monthNum, dayNum),
      kind: 'custom',
    });
    setTitle('');
    setMonth('');
    setDay('');
    setAdding(false);
  };

  const renderRitual = (r: (typeof rituals)[number]) => {
    const d = new Date(r.date);
    const isLit = lit.includes(r.id);
    return (
      <Card key={r.id}>
        <View style={{ flexDirection: 'row', gap: space.lg }}>
          <View style={{ width: 46, alignItems: 'center' }}>
            <Text
              style={{
                fontFamily: fonts.display,
                fontSize: 28,
                lineHeight: 32,
                color: c.accent,
              }}
            >
              {d.getDate()}
            </Text>
            <Text variant="caps" style={{ color: c.muted }}>
              {d.toLocaleDateString('en-US', { month: 'short' })}
            </Text>
          </View>

          <View style={{ flex: 1, gap: 6 }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 15.5, lineHeight: 21, color: c.ink }}>
              {r.title}
            </Text>
            <Text variant="meta">
              {daysLabel(r.date)} · {r.candles} candles for {r.childName}
            </Text>

            {r.note ? (
              <Text variant="quote" style={{ fontSize: 15, lineHeight: 22, color: c.inkSoft }}>
                “{r.note}”
              </Text>
            ) : null}

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                marginTop: 4,
                flexWrap: 'wrap',
              }}
            >
              <Tap
                onPress={() => {
                  if (isLit) return;
                  lightRitualCandle(r.id);
                  setLit([...lit, r.id]);
                }}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: radius.pill,
                    backgroundColor: isLit ? c.flameSoft : 'transparent',
                    borderWidth: 1,
                    borderColor: isLit ? c.ember : c.hairlineStrong,
                  }}
                >
                  <CandleGlyph lit={isLit} scale={0.42} />
                  <Text
                    style={{
                      fontFamily: fonts.medium,
                      fontSize: 12,
                      color: isLit ? c.ember : c.inkSoft,
                    }}
                  >
                    {isLit ? 'Candle lit' : 'Light a candle'}
                  </Text>
                </View>
              </Tap>

              <Tap onPress={() => toggleRemind(r.id)}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: radius.pill,
                    backgroundColor: r.remind ? c.accentSoft : 'transparent',
                    borderWidth: 1,
                    borderColor: r.remind ? c.accent : c.hairline,
                  }}
                >
                  <Ionicons
                    name={r.remind ? 'notifications' : 'notifications-off-outline'}
                    size={13}
                    color={r.remind ? c.accent : c.muted}
                  />
                  <Text
                    style={{
                      fontFamily: fonts.medium,
                      fontSize: 12,
                      color: r.remind ? c.accent : c.muted,
                    }}
                  >
                    {r.remind ? 'We’ll check in' : 'Quiet'}
                  </Text>
                </View>
              </Tap>
            </View>
          </View>
        </View>
      </Card>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Page
        sticky={
          isWide ? undefined : (
            <View
              pointerEvents="box-none"
              style={{ position: 'absolute', left: 0, right: 0, bottom: 14, alignItems: 'center' }}
            >
              <Tap onPress={() => setAdding(true)}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 7,
                    backgroundColor: c.accent,
                    paddingHorizontal: 18,
                    paddingVertical: 13,
                    borderRadius: radius.pill,
                  }}
                >
                  <Ionicons name="add" size={18} color={c.onAccent} />
                  <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: c.onAccent }}>
                    Add a date
                  </Text>
                </View>
              </Tap>
            </View>
          )
        }
      >
        <PageHeader
          eyebrow="Dates that matter"
          title="Nobody warns you about the calendar."
          subtitle="The birthday. The anniversary. The first day of school she never got to. We keep them, so you don’t have to hold them alone."
          right={
            isWide ? (
              <Button label="Add a date" icon="add" onPress={() => setAdding(true)} />
            ) : undefined
          }
        />

        <Gutter style={{ gap: space.md }}>
          <Text variant="caps">Next 30 days</Text>
          {soon.length === 0 ? (
            <Card tone="alt">
              <Text variant="body">
                Nothing hard is coming up in the next month. That is allowed to feel
                like relief.
              </Text>
            </Card>
          ) : (
            soon.map(renderRitual)
          )}

          {later.length > 0 ? (
            <>
              <Text variant="caps" style={{ marginTop: space.lg }}>
                Further out
              </Text>
              {later.map(renderRitual)}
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
            <Ionicons name="moon-outline" size={17} color={c.muted} />
            <Text variant="meta" style={{ flex: 1 }}>
              We only remind you about dates you added, and you can turn any of them
              quiet. Nothing is sent to anyone else.
            </Text>
          </View>
        </Gutter>
      </Page>

      <Sheet visible={adding} onClose={() => setAdding(false)} title="Add a date">
        <View style={{ gap: space.md }}>
          <Field
            label="What is it?"
            value={title}
            onChangeText={setTitle}
            placeholder={`e.g. ${childName}’s due date`}
            autoFocus
          />
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Month"
                value={month}
                onChangeText={setMonth}
                placeholder="MM"
                keyboardType="number-pad"
                maxLength={2}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Day"
                value={day}
                onChangeText={setDay}
                placeholder="DD"
                keyboardType="number-pad"
                maxLength={2}
              />
            </View>
          </View>
          <Text variant="meta">
            {preview ? `Next one falls on ${preview}. It repeats every year.` : 'It repeats every year, starting with the next one.'}
          </Text>
          <Button
            label="Keep this date"
            onPress={submit}
            disabled={!title.trim() || !validDate}
            full
          />
        </View>
      </Sheet>
    </View>
  );
}
