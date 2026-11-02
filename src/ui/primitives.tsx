import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text as RNText,
  TextInput,
  TextInputProps,
  TextProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { mediaSrc } from '../net';
import {
  avatarColors,
  fonts,
  layout,
  radius,
  shadow,
  space,
  useTheme,
  useViewport,
} from '../theme';
import { Backdrop } from './Backdrop';
import { LogoMark } from './Logo';

type Variant =
  | 'display'
  | 'title'
  | 'subtitle'
  | 'body'
  | 'bodyStrong'
  | 'meta'
  | 'label'
  | 'quote'
  | 'caps';

const VARIANTS: Record<Variant, TextStyle> = {
  display: {
    fontFamily: fonts.display,
    fontSize: 29,
    lineHeight: 36,
    letterSpacing: -0.5,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 27,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontFamily: fonts.medium,
    fontSize: 15,
    lineHeight: 22,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 15.5,
    lineHeight: 25,
  },
  bodyStrong: {
    fontFamily: fonts.medium,
    fontSize: 15.5,
    lineHeight: 25,
  },
  meta: {
    fontFamily: fonts.body,
    fontSize: 12.5,
    lineHeight: 18,
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.6,
  },
  quote: {
    fontFamily: fonts.displayItalic,
    fontSize: 18,
    lineHeight: 28,
  },
  caps: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
};

type TextCmpProps = TextProps & {
  variant?: Variant;
  color?: string;
  center?: boolean;
};

export function Text({ variant = 'body', color, center, style, ...rest }: TextCmpProps) {
  const { c } = useTheme();
  const baseColor =
    variant === 'meta' || variant === 'caps' || variant === 'label'
      ? c.muted
      : variant === 'body' || variant === 'subtitle'
        ? c.inkSoft
        : c.ink;

  return (
    <RNText
      {...rest}
      style={[
        VARIANTS[variant],
        { color: color ?? baseColor },
        center ? { textAlign: 'center' as const } : null,
        style,
      ]}
    />
  );
}

export function Screen({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  return <View style={[{ flex: 1, backgroundColor: c.bg }, style]}>{children}</View>;
}

/**
 * The single layout primitive. On a phone it is a full-width column; on a
 * laptop it holds a comfortable measure and, where a screen offers one, a
 * fixed aside column for context that should not scroll away.
 */
export function Page({
  children,
  footerSpace = 128,
  sticky,
  aside,
  onScroll,
}: {
  children: ReactNode;
  footerSpace?: number;
  sticky?: ReactNode;
  aside?: ReactNode;
  /** Lets a screen react to how far the page has been read, without owning
   *  the scroll view itself. */
  onScroll?: (offset: number) => void;
}) {
  const { c } = useTheme();
  const { isDesktop, contentMax } = useViewport();

  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <Backdrop rightVeil={isDesktop && aside ? 0.5 : 0} />
      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={32}
        onScroll={
          onScroll ? (e) => onScroll(e.nativeEvent.contentOffset.y) : undefined
        }
        contentContainerStyle={{ paddingBottom: footerSpace }}
      >
        <View
          style={{
            width: '100%',
            maxWidth: contentMax,
            alignSelf: 'center',
          }}
        >
          {children}
        </View>
      </ScrollView>

      {aside && isDesktop ? (
        <View
          style={{
            width: layout.asideWidth,
            borderLeftWidth: StyleSheet.hairlineWidth,
            borderLeftColor: c.hairline,
          }}
        >
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ padding: 22, paddingBottom: 60 }}
          >
            {aside}
          </ScrollView>
        </View>
      ) : null}

      {sticky}
    </View>
  );
}

export function Gutter({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { gutter } = useViewport();
  return <View style={[{ paddingHorizontal: gutter }, style]}>{children}</View>;
}

export function Card({
  children,
  style,
  tone = 'surface',
  padded = true,
  flat,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: 'surface' | 'alt' | 'accent' | 'night';
  padded?: boolean;
  flat?: boolean;
}) {
  const { c, dark } = useTheme();
  const bg =
    tone === 'alt'
      ? c.surfaceAlt
      : tone === 'accent'
        ? c.accentSoft
        : tone === 'night'
          ? c.night
          : c.surfaceVeil;

  return (
    <View
      style={[
        {
          backgroundColor: bg,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: tone === 'accent' ? 'transparent' : c.hairline,
          padding: padded ? space.lg + 2 : 0,
          boxShadow:
            flat || tone === 'night' || tone === 'accent'
              ? undefined
              : dark
                ? 'inset 0 1px 0 rgba(255,255,255,0.05), 0 2px 4px rgba(0,0,0,0.35), 0 16px 34px rgba(0,0,0,0.38)'
                : shadow.card,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Tap({
  children,
  onPress,
  style,
  disabled,
  accessibilityLabel,
  hitSlop = 8,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** Reach past the visible box, so a small word is still a target. */
  hitSlop?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      hitSlop={hitSlop}
      onPress={onPress}
      style={({ pressed }) => [
        style,
        pressed ? { opacity: 0.72 } : null,
        disabled ? { opacity: 0.45 } : null,
      ]}
    >
      {children}
    </Pressable>
  );
}

type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'tonal' | 'ghost' | 'danger' | 'onNight';
  icon?: string;
  size?: 'md' | 'sm';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  full?: boolean;
  /** Spread to fill a row, for the buttons that sit side by side on a phone. */
  grow?: boolean;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  size = 'md',
  loading,
  disabled,
  style,
  full,
  grow,
}: ButtonProps) {
  const { c } = useTheme();
  const isDisabled = Boolean(disabled || loading);

  const bg = isDisabled
    ? // An unavailable button is still a button: it keeps the accent's
      // identity at low strength instead of going the colour of the page.
      variant === 'danger'
      ? c.surfaceAlt
      : c.accentSoft
    : variant === 'primary'
      ? c.accent
      : variant === 'secondary'
        ? c.surface
        : variant === 'tonal'
          ? c.accentSoft
          : variant === 'danger'
            ? c.danger
            : variant === 'onNight'
              ? c.onNight
              : 'transparent';

  const fg = isDisabled
    ? variant === 'danger'
      ? c.muted
      : c.accent
    : variant === 'primary' || variant === 'danger'
      ? c.onAccent
      : variant === 'onNight'
        ? c.night
        : variant === 'tonal'
          ? c.accent
          : c.inkSoft;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          borderRadius: radius.sm,
          backgroundColor: bg,
          // A button is a thumb's target before it is a rectangle.
          minHeight: size === 'sm' ? 40 : 46,
          paddingVertical: size === 'sm' ? 9 : 11,
          paddingHorizontal: size === 'sm' ? 15 : 18,
          borderWidth:
            variant === 'ghost' || variant === 'tonal' || variant === 'secondary' || isDisabled
              ? 1
              : 0,
          borderColor: isDisabled
            ? variant === 'danger'
              ? c.hairline
              : c.accentEdge
            : variant === 'tonal'
              ? c.accentEdge
              : c.hairlineStrong,
          boxShadow:
            !isDisabled && (variant === 'primary' || variant === 'secondary')
              ? shadow.card
              : undefined,
          opacity: pressed ? 0.86 : 1,
          alignSelf: grow ? 'auto' : full ? 'stretch' : 'flex-start',
          flex: grow ? 1 : undefined,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <>
          {icon ? (
            <Ionicons name={icon as never} size={size === 'sm' ? 15 : 17} color={fg} />
          ) : null}
          <RNText
            style={{
              fontFamily: fonts.semibold,
              fontSize: size === 'sm' ? 13 : 14.5,
              letterSpacing: 0.1,
              color: fg,
            }}
          >
            {label}
          </RNText>
        </>
      )}
    </Pressable>
  );
}

export function Pill({
  label,
  icon,
  active,
  onPress,
}: {
  label: string;
  icon?: string;
  active?: boolean;
  onPress?: () => void;
}) {
  const { c } = useTheme();
  const fg = active ? c.onAccent : c.inkSoft;

  return (
    <Tap onPress={onPress}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          // A filter is a thumb's target too, so it keeps a 40 pixel floor
          // even when the label is one short word.
          minHeight: 40,
          paddingVertical: 9,
          paddingHorizontal: 15,
          borderRadius: radius.pill,
          backgroundColor: active ? c.accent : c.surface,
          borderWidth: 1,
          borderColor: active ? c.accent : c.hairline,
        }}
      >
        {icon ? <Ionicons name={icon as never} size={14} color={fg} /> : null}
        <RNText style={{ fontFamily: fonts.medium, fontSize: 13, color: fg }}>
          {label}
        </RNText>
      </View>
    </Tap>
  );
}

/** A rectangular selectable option, for forms rather than filters. */
export function Choice({
  label,
  icon,
  active,
  onPress,
  hint,
  tone,
}: {
  label: string;
  icon?: string;
  active?: boolean;
  onPress?: () => void;
  hint?: string;
  tone?: string;
}) {
  const { c } = useTheme();
  const activeColor = tone ?? c.accent;

  return (
    <Tap onPress={onPress}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 9,
          paddingVertical: 9,
          paddingHorizontal: 12,
          borderRadius: radius.sm,
          backgroundColor: active ? c.accentSoft : 'transparent',
          borderWidth: 1,
          borderColor: active ? activeColor : c.hairlineStrong,
        }}
      >
        {icon ? (
          <Ionicons name={icon as never} size={14} color={active ? activeColor : c.muted} />
        ) : null}
        <View style={{ gap: 1 }}>
          <RNText
            style={{
              fontFamily: fonts.medium,
              fontSize: 13,
              color: active ? activeColor : c.inkSoft,
            }}
          >
            {label}
          </RNText>
          {hint ? (
            <RNText style={{ fontFamily: fonts.body, fontSize: 11, color: c.muted }}>
              {hint}
            </RNText>
          ) : null}
        </View>
      </View>
    </Tap>
  );
}

export function Avatar({
  name,
  hue,
  size = 38,
  anonymous,
  photo,
}: {
  name: string;
  hue: number;
  size?: number;
  anonymous?: boolean;
  /** A chosen face. An anonymous person never shows one, by design. */
  photo?: string;
}) {
  const { dark } = useTheme();
  const { bg, fg } = avatarColors(hue, dark);
  const initial = name.replace(/[^A-Za-z]/g, '').charAt(0).toUpperCase() || '·';

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {photo && !anonymous ? (
        <Image
          source={{ uri: mediaSrc(photo) }}
          style={{ width: size, height: size }}
          contentFit="cover"
          transition={140}
        />
      ) : anonymous ? (
        <Ionicons name="leaf-outline" size={size * 0.42} color={fg} />
      ) : (
        <RNText
          style={{ fontFamily: fonts.semibold, fontSize: size * 0.36, color: fg }}
        >
          {initial}
        </RNText>
      )}
      {/* A face needs an edge. Without the ring a pale face dissolves into
          paper of almost the same value. */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          borderRadius: size / 2,
          borderWidth: 1,
          borderColor: dark ? 'rgba(245,240,230,0.16)' : 'rgba(21,24,15,0.12)',
        }}
      />
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <View
      style={[{ height: StyleSheet.hairlineWidth, backgroundColor: c.hairline }, style]}
    />
  );
}

/** Editorial section rule: small caps label, hairline, optional action. */
export function SectionLabel({
  children,
  right,
  icon,
}: {
  children: string;
  right?: ReactNode;
  icon?: string;
}) {
  const { c } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 10,
      }}
    >
      {icon ? <Ionicons name={icon as never} size={12} color={c.muted} /> : null}
      <Text variant="caps">{children}</Text>
      <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: c.hairline }} />
      {right}
    </View>
  );
}

export function SectionTitle({
  children,
  action,
  onAction,
}: {
  children: string;
  action?: string;
  onAction?: () => void;
}) {
  const { c } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        marginBottom: space.sm,
      }}
    >
      <Text variant="title">{children}</Text>
      {action ? (
        <Tap onPress={onAction}>
          <RNText style={{ fontFamily: fonts.medium, fontSize: 12.5, color: c.accent }}>
            {action}
          </RNText>
        </Tap>
      ) : null}
    </View>
  );
}

export function IconTap({
  icon,
  onPress,
  label,
  size = 19,
  color,
}: {
  icon: string;
  onPress?: () => void;
  label: string;
  size?: number;
  color?: string;
}) {
  const { c } = useTheme();
  return (
    <Tap onPress={onPress} accessibilityLabel={label}>
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: radius.sm,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.hairline,
        }}
      >
        <Ionicons name={icon as never} size={size} color={color ?? c.inkSoft} />
      </View>
    </Tap>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  right,
  mark,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  /** Put the mark in front of the eyebrow. A phone has no rail to carry it. */
  mark?: boolean;
}) {
  const { c, dark } = useTheme();
  const { isWide } = useViewport();

  return (
    <Gutter style={{ paddingTop: isWide ? space.xl : space.md, paddingBottom: space.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
        <View style={{ flex: 1 }}>
          {eyebrow ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              {mark ? (
                <LogoMark size={18} tone={dark ? 'onDark' : 'onPaper'} animated={false} />
              ) : (
                <View style={{ width: 14, height: 1, backgroundColor: c.accent }} />
              )}
              <RNText
                style={{
                  fontFamily: fonts.semibold,
                  fontSize: 10,
                  letterSpacing: 1.8,
                  color: c.accent,
                }}
              >
                {eyebrow.toUpperCase()}
              </RNText>
            </View>
          ) : null}
          <Text
            variant="display"
            style={isWide ? { fontSize: 34, lineHeight: 42 } : undefined}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text variant="body" style={{ marginTop: 8, maxWidth: 560 }}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right ? <View style={{ paddingTop: 4 }}>{right}</View> : null}
      </View>
    </Gutter>
  );
}

export function DetailHeader({
  title,
  onBack,
  right,
}: {
  title?: string;
  onBack: () => void;
  right?: ReactNode;
}) {
  const { c } = useTheme();
  const { contentMax } = useViewport();

  return (
    <View
      style={{
        width: '100%',
        maxWidth: contentMax,
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        paddingHorizontal: 18,
        paddingVertical: 8,
      }}
    >
      <IconTap icon="chevron-back" onPress={onBack} label="Go back" />
      {title ? (
        <Text variant="subtitle" numberOfLines={1} style={{ flex: 1 }}>
          {title}
        </Text>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      {right}
    </View>
  );
}

/** Bottom sheet on a phone, centred dialog on a laptop. */
export function Sheet({
  visible,
  onClose,
  children,
  title,
  subtitle,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: string;
  subtitle?: string;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide } = useViewport();

  // A closed sheet mounts nothing. react-native-web puts every Modal in its own
  // node on <body> the moment it renders, visible or not, so a feed of ten posts
  // would otherwise carry twenty invisible layers.
  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View
        style={{
          flex: 1,
          justifyContent: isWide ? 'center' : 'flex-end',
          padding: isWide ? 24 : 0,
        }}
      >
        <Pressable
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(12,16,15,0.5)' }]}
        />
        <View
          style={{
            backgroundColor: c.surface,
            borderRadius: isWide ? radius.lg : 0,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            borderWidth: isWide ? StyleSheet.hairlineWidth : 0,
            borderColor: c.hairline,
            paddingTop: isWide ? space.lg : 10,
            paddingBottom: (isWide ? space.lg : insets.bottom + space.lg) as number,
            paddingHorizontal: isWide ? space.lg : 18,
            width: isWide ? layout.dialogMax : '100%',
            maxWidth: '100%',
            maxHeight: '88%',
            alignSelf: 'center',
            boxShadow: isWide ? shadow.dialog : undefined,
          }}
        >
          {!isWide ? (
            <View
              style={{
                alignSelf: 'center',
                width: 34,
                height: 3,
                borderRadius: 2,
                backgroundColor: c.hairlineStrong,
                marginBottom: space.md,
              }}
            />
          ) : null}
          {title ? (
            <Text variant="title" style={{ marginBottom: subtitle ? 4 : space.md }}>
              {title}
            </Text>
          ) : null}
          {subtitle ? (
            <Text variant="meta" style={{ marginBottom: space.md }}>
              {subtitle}
            </Text>
          ) : null}
          {children}
        </View>
      </View>
    </Modal>
  );
}

export function Field({
  label,
  style,
  multiline,
  ...rest
}: TextInputProps & { label?: string; style?: StyleProp<TextStyle> }) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <RNText
          style={{ fontFamily: fonts.medium, fontSize: 12.5, color: c.muted }}
        >
          {label}
        </RNText>
      ) : null}
      <TextInput
        placeholderTextColor={c.muted}
        multiline={multiline}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        {...rest}
        style={[
          {
            backgroundColor: c.surfaceAlt,
            borderRadius: radius.sm,
            borderWidth: 1,
            borderColor: focused ? c.accent : c.hairline,
            paddingHorizontal: 14,
            paddingVertical: 11,
            fontFamily: fonts.body,
            fontSize: 15,
            lineHeight: 22,
            color: c.ink,
            textAlignVertical: multiline ? 'top' : 'center',
            minHeight: multiline ? 76 : 0,
          },
          style,
        ]}
      />
    </View>
  );
}

export function Toggle({
  value,
  onChange,
  label,
  hint,
}: {
  value: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint?: string;
}) {
  const { c } = useTheme();
  return (
    <Tap
      onPress={() => onChange(!value)}
      accessibilityLabel={label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 12 }}
    >
      <View style={{ flex: 1 }}>
        <RNText style={{ fontFamily: fonts.medium, fontSize: 14.5, color: c.ink }}>
          {label}
        </RNText>
        {hint ? (
          <RNText
            style={{
              fontFamily: fonts.body,
              fontSize: 12.5,
              lineHeight: 18,
              color: c.muted,
              marginTop: 3,
            }}
          >
            {hint}
          </RNText>
        ) : null}
      </View>
      <View
        style={{
          width: 42,
          height: 25,
          borderRadius: 13,
          backgroundColor: value ? c.accent : c.hairlineStrong,
          padding: 3,
          alignItems: value ? 'flex-end' : 'flex-start',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: 19,
            height: 19,
            borderRadius: 10,
            backgroundColor: value ? c.onAccent : c.surface,
          }}
        />
      </View>
    </Tap>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: string;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  const { c } = useTheme();
  return (
    <View
      style={{
        alignItems: 'center',
        paddingVertical: space.xl,
        paddingHorizontal: space.lg,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: c.hairline,
        borderRadius: radius.lg,
        backgroundColor: c.surface,
      }}
    >
      <Ionicons name={icon as never} size={22} color={c.accent} />
      <Text variant="subtitle" center style={{ marginTop: 10, color: c.ink }}>
        {title}
      </Text>
      <Text variant="body" center style={{ marginTop: 5, fontSize: 14 }}>
        {body}
      </Text>
      {action ? <View style={{ marginTop: space.lg }}>{action}</View> : null}
    </View>
  );
}
