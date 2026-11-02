import { useColorScheme, useWindowDimensions } from 'react-native';

import { useApp } from './store';
import type { Mood } from './types';

/**
 * Still With Me — design language.
 *
 * Mature, not mournful. Warm stone paper with real pigment in it, warm-white
 * cards so they read as paper laid on paper, near-black ink for actual contrast,
 * and one deep evergreen for anything interactive. Brass is reserved for
 * candlelight and memory, oxblood for harm — so colour always means something.
 */
export type Palette = {
  bg: string;
  bgAlt: string;
  surface: string;
  surfaceAlt: string;
  /** A card is paper laid on paper, so the ground shows a little through it. */
  surfaceVeil: string;
  ink: string;
  inkSoft: string;
  muted: string;
  hairline: string;
  hairlineStrong: string;
  accent: string;
  accentSoft: string;
  accentEdge: string;
  onAccent: string;
  ember: string;
  flame: string;
  flameSoft: string;
  sage: string;
  sageSoft: string;
  violet: string;
  violetSoft: string;
  dusk: string;
  night: string;
  onNight: string;
  danger: string;
  /** A comment someone loved. Red, but this app's kind of red. */
  heart: string;
  rail: string;
  onRail: string;
  railMuted: string;
  railHairline: string;
  railActive: string;
  railDanger: string;
};

export const palette: { light: Palette; dark: Palette; grieve: Palette } = {
  light: {
    // Daylight paper with a little more pigment in it, and pure white cards
    // laid on top. The gap between ground and card is what makes the page read
    // as a surface with things standing on it rather than one flat wash.
    bg: '#EFE9DD',
    bgAlt: '#E4DCCB',
    surface: '#FFFFFF',
    // A field, a chip, a quiet block: one clear step below the card it sits
    // in, so an input reads as something you type into and not as a hole in
    // the page.
    surfaceAlt: '#F4EEE2',
    surfaceVeil: 'rgba(255,255,255,0.96)',
    ink: '#14170F',
    inkSoft: '#3B4036',
    muted: '#5F5B4D',
    hairline: 'rgba(20,23,15,0.13)',
    hairlineStrong: 'rgba(20,23,15,0.27)',
    accent: '#1B3A31',
    accentSoft: '#DCE5D9',
    accentEdge: 'rgba(27,58,49,0.40)',
    onAccent: '#FCF8EE',
    ember: '#8A5A2B',
    flame: '#C08A3E',
    flameSoft: 'rgba(192,138,62,0.22)',
    sage: '#46583F',
    sageSoft: 'rgba(70,88,63,0.18)',
    violet: '#514157',
    violetSoft: 'rgba(81,65,87,0.16)',
    dusk: '#22302B',
    night: '#10150F',
    onNight: '#F3EDE1',
    danger: '#7A2F27',
    heart: '#A8423A',
    rail: '#22302B',
    onRail: '#F6F0E3',
    railMuted: 'rgba(246,240,227,0.66)',
    railHairline: 'rgba(246,240,227,0.16)',
    railActive: 'rgba(246,240,227,0.12)',
    railDanger: '#E9B2A3',
  },
  dark: {
    // Night, not black: a deep pine that keeps the warmth of the paper theme.
    // Cards sit one clear step above the ground so edges are legible without
    // any border doing the work.
    bg: '#081110',
    bgAlt: '#0E1A18',
    surface: '#16241F',
    surfaceAlt: '#1E2E28',
    surfaceVeil: 'rgba(22,36,31,0.95)',
    ink: '#F5F0E6',
    inkSoft: '#CDC8B9',
    muted: '#9A9C90',
    hairline: 'rgba(245,240,230,0.15)',
    hairlineStrong: 'rgba(245,240,230,0.30)',
    accent: '#8BD3B2',
    accentSoft: '#22453A',
    accentEdge: 'rgba(143,211,180,0.42)',
    onAccent: '#062019',
    ember: '#E0B074',
    flame: '#EFC079',
    // Kept low: a warm block at full strength turns olive over pine.
    flameSoft: 'rgba(239,192,121,0.12)',
    sage: '#8FB39A',
    sageSoft: 'rgba(143,179,154,0.16)',
    violet: '#C0A8C6',
    violetSoft: 'rgba(192,168,198,0.16)',
    dusk: '#0E1A16',
    night: '#050B09',
    onNight: '#F3EEE2',
    danger: '#E08A7C',
    heart: '#E8847B',
    rail: '#0B1512',
    onRail: '#F6F0E3',
    railMuted: 'rgba(246,240,227,0.55)',
    railHairline: 'rgba(246,240,227,0.12)',
    railActive: 'rgba(246,240,227,0.09)',
    railDanger: '#E9B2A3',
  },
  grieve: {
    // The vigil: a dark room, one candle, and cloth that used to be bright.
    // Same structure as night, but every pigment is warm and the accents are
    // candle gold and dried rose instead of mint.
    bg: '#0A080E',
    bgAlt: '#120D15',
    surface: '#1A1420',
    surfaceAlt: '#241B27',
    surfaceVeil: 'rgba(26,20,32,0.95)',
    ink: '#F5EAE2',
    inkSoft: '#D4C6C0',
    muted: '#A0959A',
    hairline: 'rgba(245,234,226,0.14)',
    hairlineStrong: 'rgba(245,234,226,0.28)',
    accent: '#EBAE72',
    accentSoft: '#3B2A1D',
    accentEdge: 'rgba(228,167,107,0.42)',
    onAccent: '#241206',
    ember: '#E8B583',
    flame: '#F0C289',
    flameSoft: 'rgba(240,194,137,0.16)',
    sage: '#9DB0A2',
    sageSoft: 'rgba(157,176,162,0.14)',
    violet: '#B9A6D4',
    violetSoft: 'rgba(185,166,212,0.15)',
    dusk: '#1C141E',
    night: '#070509',
    onNight: '#F2E8E0',
    danger: '#E38E8E',
    heart: '#E0928F',
    rail: '#130D15',
    onRail: '#F2E8E0',
    railMuted: 'rgba(242,232,224,0.55)',
    railHairline: 'rgba(242,232,224,0.12)',
    railActive: 'rgba(242,232,224,0.08)',
    railDanger: '#EBA6A6',
  },
};

/** The three rooms, described the way the person picking one will say them. */
export const MOODS: {
  key: Mood;
  label: string;
  name: string;
  hint: string;
  swatch: [string, string, string];
}[] = [
  {
    key: 'light',
    label: 'Light',
    name: 'Paper',
    hint: 'Warm daylight, pigment in the washes',
    swatch: ['#EFE9DD', '#E09A6E', '#1B3A31'],
  },
  {
    key: 'dark',
    label: 'Dark',
    name: 'Night',
    hint: 'Deep water, window light, electric edge',
    swatch: ['#081110', '#8BD3B2', '#5E7FD6'],
  },
  {
    key: 'grieve',
    label: 'Grief',
    name: 'Vigil',
    hint: 'A dark room with one candle in it',
    swatch: ['#0A080E', '#E8B583', '#C46E82'],
  },
];

export const fonts = {
  display: 'Fraunces_600SemiBold',
  displayLight: 'Fraunces_400Regular',
  displayItalic: 'Fraunces_400Regular_Italic',
  body: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
};

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
};

export const radius = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
};

export const layout = {
  railWidth: 252,
  /** The rail folded down to icons, for laptops that need the width back. */
  railCompact: 80,
  asideWidth: 296,
  phoneGutter: 18,
  contentMax: 660,
  midMax: 700,
  wideMax: 760,
  fullMax: 830,
  dialogMax: 520,
};

export const breakpoints = {
  /** Past this the shell is a laptop: rail instead of a bottom bar. */
  wide: 900,
  /** Past this there is room for the third column beside the feed, so a
   *  laptop at 1024 does not read as a phone with empty margins. */
  desktop: 1000,
  /** Past this the rail has room to spell its own links out again. */
  full: 1360,
};

export const shadow = {
  card: '0 1px 2px rgba(21,24,15,0.06), 0 12px 28px rgba(21,24,15,0.09)',
  float: '0 10px 30px rgba(16,21,15,0.22)',
  dialog: '0 24px 64px rgba(11,14,12,0.32)',
};

export function useTheme() {
  const scheme = useColorScheme();
  // The person's choice wins; before they have made one, the system does.
  const chosen = useApp((s) => s.mood);
  const mood: Mood = chosen ?? (scheme === 'dark' ? 'dark' : 'light');
  const dark = mood !== 'light';
  return { c: palette[mood], dark, mood };
}

/**
 * One source of truth for layout. Every screen reads this, so a laptop gets a
 * rail and a comfortable measure, and a phone gets a single column.
 */
export function useViewport() {
  const { width, height } = useWindowDimensions();
  const isWide = width >= breakpoints.wide;
  const isDesktop = width >= breakpoints.desktop;
  const isFull = width >= breakpoints.full;
  // A small phone, where a third of a screen is not much: the gutter gives a
  // little back and a row of three labels gets a smaller voice.
  const tight = width < 360;
  const gutter = isWide ? 32 : tight ? 16 : layout.phoneGutter;
  // A single column gets one more step of width once there is a big screen to
  // hold it, so a laptop does not read as a phone with empty margins.
  const contentMax = isFull
    ? layout.fullMax
    : isDesktop
      ? layout.wideMax
      : isWide
        ? layout.midMax
        : layout.contentMax;

  return { width, height, isWide, isDesktop, isFull, gutter, contentMax, tight };
}

export function avatarColors(hue: number, dark: boolean) {
  // Pigment, not candy: every face is the same distance from its own letter,
  // so a row of people reads as one set rather than a bag of sweets.
  return dark
    ? { bg: `hsl(${hue}, 22%, 29%)`, fg: `hsl(${hue}, 36%, 88%)` }
    : { bg: `hsl(${hue}, 30%, 72%)`, fg: `hsl(${hue}, 42%, 19%)` };
}
