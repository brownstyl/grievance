import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, usePathname } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APP_NAME, APP_TAGLINE } from '../config';
import { useApp } from '../store';
import { fonts, layout, radius, space, useTheme } from '../theme';
import { LogoMark } from './Logo';
import { Avatar, Tap, Text } from './primitives';

const NAV = [
  { href: '/', label: 'Today', icon: 'home-outline', active: 'home' },
  { href: '/messages', label: 'Messages', icon: 'chatbubbles-outline', active: 'chatbubbles' },
  { href: '/circles', label: 'Circles', icon: 'people-outline', active: 'people' },
  { href: '/rituals', label: 'Dates', icon: 'flame-outline', active: 'flame' },
  { href: '/village', label: 'The village', icon: 'hand-left-outline', active: 'hand-left' },
  { href: '/me', label: 'You', icon: 'person-outline', active: 'person' },
];

// The smaller list under the nav, the way a real app fills its rail with the
// places you keep coming back to.
const SHORTCUTS = [
  { href: '/user/me', label: 'Your page', icon: 'person-circle-outline' },
  { href: '/people', label: 'Everyone here', icon: 'people-circle-outline' },
  { href: '/saved', label: 'Saved', icon: 'bookmark-outline' },
];

/**
 * The laptop navigation. A phone gets a bottom bar; anything wider gets a rail,
 * which is what makes the app feel built for the screen it is on rather than
 * stretched.
 *
 * Between 900 and 1180 the rail folds down to icons only. A laptop that size
 * needs the width for the column, and an icon rail is a shape people already
 * know how to read. It opens back up the moment there is room to name things.
 *
 * The rail is the one dark surface in the app. Everything else is paper, so the
 * shell frames the page instead of blending into it.
 */
export function SideRail({ compact = false }: { compact?: boolean }) {
  const { c, dark, mood } = useTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const me = useApp((s) => s.me);

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    <LinearGradient
      colors={
        mood === 'grieve'
          ? ['#251723', '#120C14']
          : dark
            ? ['#182A23', '#0B1612']
            : ['#2D4038', '#1B2721']
      }
      start={{ x: 0.35, y: 0 }}
      end={{ x: 0.65, y: 1 }}
      style={{
        width: compact ? layout.railCompact : layout.railWidth,
        borderRightWidth: 1,
        borderRightColor: c.railHairline,
        // The rail stands a little proud of the page, so the seam reads even
        // when both surfaces are dark. In the vigil the seam is candlelit.
        boxShadow:
          mood === 'grieve'
            ? 'inset -1px 0 0 rgba(232,181,131,0.14)'
            : dark
              ? 'inset -1px 0 0 rgba(255,255,255,0.06)'
              : undefined,
        paddingTop: insets.top + (compact ? 14 : 22),
        paddingBottom: insets.bottom + 16,
        paddingHorizontal: compact ? 10 : 16,
        justifyContent: 'space-between',
      }}
    >
      {/* The light starts at the top of the rail, where the mark stands. */}
      <LinearGradient
        pointerEvents="none"
        colors={
          mood === 'grieve'
            ? ['rgba(236,178,112,0.24)', 'rgba(236,178,112,0)']
            : ['rgba(239,192,121,0.16)', 'rgba(239,192,121,0)']
        }
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 200 }}
      />
      <View>
        {compact ? (
          <Tap onPress={() => router.push('/')} accessibilityLabel={APP_NAME}>
            <View style={{ alignItems: 'center', paddingVertical: 2 }}>
              <LogoMark size={32} />
            </View>
          </Tap>
        ) : (
          <View
            style={{ flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 4 }}
          >
            <LogoMark size={40} />
            <View>
              <Text
                style={{
                  fontFamily: fonts.display,
                  fontSize: 19,
                  lineHeight: 24,
                  letterSpacing: 0.2,
                  color: c.onRail,
                }}
              >
                {APP_NAME}
              </Text>
              <Text variant="caps" style={{ fontSize: 9, color: c.railMuted }}>
                {APP_TAGLINE}
              </Text>
            </View>
          </View>
        )}

        <View style={{ marginTop: compact ? 16 : 22 }}>
          <Tap onPress={() => router.push('/compose')} accessibilityLabel="Write something">
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                // Warm paper on the daylight rail, the room's own accent once
                // the rail is dark and paper would glare.
                backgroundColor: dark ? c.accent : c.onRail,
                borderRadius: compact ? radius.pill : radius.sm,
                height: compact ? 44 : undefined,
                paddingVertical: compact ? 0 : 11,
              }}
            >
              <Ionicons
                name="pencil"
                size={compact ? 17 : 14}
                color={dark ? c.onAccent : c.rail}
              />
              {compact ? null : (
                <Text
                  style={{
                    fontFamily: fonts.semibold,
                    fontSize: 13.5,
                    color: dark ? c.onAccent : c.rail,
                  }}
                >
                  Write something
                </Text>
              )}
            </View>
          </Tap>
        </View>

        <View style={{ marginTop: compact ? 16 : 22, gap: 2 }}>
          {NAV.map((item) => {
            const active = isActive(item.href);
            return (
              <Tap
                key={item.href}
                onPress={() => router.push(item.href as never)}
                accessibilityLabel={item.label}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: compact ? 'center' : 'flex-start',
                    gap: 11,
                    height: compact ? 44 : undefined,
                    paddingVertical: compact ? 0 : 9,
                    paddingHorizontal: compact ? 0 : 10,
                    borderRadius: compact ? radius.md : radius.sm,
                    backgroundColor: active ? c.railActive : 'transparent',
                  }}
                >
                  <Ionicons
                    name={(active ? item.active : item.icon) as never}
                    size={compact ? 22 : 17}
                    color={active ? c.flame : c.railMuted}
                  />
                  {compact ? null : (
                    <Text
                      style={{
                        fontFamily: active ? fonts.semibold : fonts.medium,
                        fontSize: 13.5,
                        color: active ? c.onRail : c.railMuted,
                      }}
                    >
                      {item.label}
                    </Text>
                  )}
                </View>
              </Tap>
            );
          })}
        </View>

        {compact ? null : (
          <View
            style={{
              marginTop: 16,
              paddingTop: 14,
              borderTopWidth: 1,
              borderTopColor: c.railHairline,
              gap: 1,
            }}
          >
            <Text
              variant="caps"
              style={{ fontSize: 9.5, color: c.railMuted, paddingHorizontal: 10, marginBottom: 4 }}
            >
              Your shortcuts
            </Text>
            {SHORTCUTS.map((item) => (
              <Tap key={item.href} onPress={() => router.push(item.href as never)}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 11,
                    paddingVertical: 7,
                    paddingHorizontal: 10,
                    borderRadius: radius.sm,
                  }}
                >
                  <Ionicons name={item.icon as never} size={16} color={c.railMuted} />
                  <Text style={{ fontFamily: fonts.medium, fontSize: 12.5, color: c.railMuted }}>
                    {item.label}
                  </Text>
                </View>
              </Tap>
            ))}
          </View>
        )}
      </View>

      <View
        style={{
          gap: compact ? 8 : 10,
          borderTopWidth: 1,
          borderTopColor: c.railHairline,
          paddingTop: compact ? 12 : 14,
        }}
      >
        <Tap onPress={() => router.push('/crisis')} accessibilityLabel="I'm not okay right now">
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: compact ? 'center' : 'flex-start',
              gap: 9,
              height: compact ? 42 : undefined,
              paddingVertical: compact ? 0 : 10,
              paddingHorizontal: compact ? 0 : 10,
              borderRadius: radius.sm,
              borderWidth: 1,
              borderColor: c.railHairline,
              backgroundColor: c.railActive,
            }}
          >
            <Ionicons
              name="heart-half-outline"
              size={compact ? 17 : 15}
              color={c.railDanger}
            />
            {compact ? null : (
              <Text style={{ fontFamily: fonts.medium, fontSize: 12.5, color: c.railDanger }}>
                I’m not okay right now
              </Text>
            )}
          </View>
        </Tap>

        <Tap onPress={() => router.push('/me')} accessibilityLabel="Your account">
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: compact ? 'center' : 'flex-start',
              gap: 10,
              paddingHorizontal: compact ? 0 : 4,
              paddingVertical: compact ? 4 : 0,
            }}
          >
            <Avatar
              name={me.name}
              hue={me.hue}
              anonymous={me.anonymous}
              photo={me.avatar}
              size={compact ? 34 : 32}
            />
            {compact ? null : (
              <>
                <View style={{ flex: 1 }}>
                  <Text
                    numberOfLines={1}
                    style={{ fontFamily: fonts.medium, fontSize: 13, color: c.onRail }}
                  >
                    {me.name}
                  </Text>
                  <Text
                    variant="meta"
                    numberOfLines={1}
                    style={{ fontSize: 11, color: c.railMuted }}
                  >
                    {me.anonymous ? 'Posting anonymously' : 'Posting under your name'}
                  </Text>
                </View>
                <Ionicons name="settings-outline" size={15} color={c.railMuted} />
              </>
            )}
          </View>
        </Tap>

        {compact ? null : (
          <Text
            variant="meta"
            style={{ fontSize: 10.5, lineHeight: 15, color: c.railMuted, paddingHorizontal: 4 }}
          >
            Not a substitute for professional care. 988, any hour, free.
          </Text>
        )}
      </View>
    </LinearGradient>
  );
}

export const railSpacing = space.lg;
