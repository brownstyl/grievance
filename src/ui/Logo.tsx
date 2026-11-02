import { useId } from 'react';
import { View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import { Flicker } from './motion';

/**
 * Every coordinate below is lifted from `assets/logo/mark.svg`, which is the
 * master: a 64-unit grid, the same one the favicon and the app icon are cut
 * from. Keeping the numbers identical is the whole point — the mark in the rail
 * and the mark in the browser tab are the same drawing, not two impressions of
 * one.
 */
const GRID = 64;

/** The niche, without its closing line: an arch standing on two feet. */
const NICHE = 'M18 50V34a14 14 0 0 1 28 0v16';
/** A teardrop, not a lozenge. Its point is the top of the flame. */
const FLAME =
  'M32 25.4c-4.4 5.6-5.9 8.8-5.9 12.1 0 4 2.7 6.9 5.9 6.9s5.9-2.9 5.9-6.9c0-3.3-1.5-6.5-5.9-12.1Z';

/**
 * `onDark` is the tile's own palette, sample for sample, so the mark on the rail
 * is the icon. `onPaper` re-inks the niche evergreen, because on paper every
 * structural line in this app is evergreen.
 */
const TONES = {
  onDark: {
    stone: '#F3E6CB',
    stoneOpacity: 0.8,
    sole: 0.42,
    recess: 0.05,
    wick: '#F3EEE2',
    wickOpacity: 0.5,
  },
  onPaper: {
    stone: '#1F4038',
    stoneOpacity: 0.66,
    sole: 0.34,
    recess: 0.05,
    wick: '#1F4038',
    wickOpacity: 0.45,
  },
} as const;

/**
 * The mark: a lit candle standing in an open niche.
 *
 * The niche is the keep — a place built to hold something — and the flame
 * inside it is the person still spoken of. Two shapes and a shelf, so it
 * survives a browser tab at sixteen pixels and still reads at ninety-six.
 *
 * `tile` puts it on its own field of pine for paper surfaces; on the dark rail
 * the niche is drawn straight onto the rail instead, so there is no seam. The
 * flame can breathe, using the same frame loop as every other candle here.
 */
export function LogoMark({
  size = 40,
  tile = false,
  tone = 'onDark',
  animated = true,
}: {
  size?: number;
  tile?: boolean;
  /** Which surface the mark is standing on. Ignored when it sits on a tile. */
  tone?: 'onDark' | 'onPaper';
  animated?: boolean;
}) {
  const ink = TONES[tone];

  // Gradient ids live in the document on the web, so two marks on one page would
  // collide. `useId` makes each instance name its own.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const glowId = `keepGlow${uid}`;
  const flameId = `keepFlame${uid}`;

  return (
    <View style={{ width: size, height: size, pointerEvents: 'none' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${GRID} ${GRID}`}>
        <Defs>
          {/* A little light spilling out of the niche. */}
          <RadialGradient id={glowId}>
            <Stop offset={0} stopColor="#EFC079" stopOpacity={0.3} />
            <Stop offset={0.55} stopColor="#EFC079" stopOpacity={0.09} />
            <Stop offset={1} stopColor="#EFC079" stopOpacity={0} />
          </RadialGradient>
        </Defs>

        {tile ? <Rect width={GRID} height={GRID} rx={15} fill="#15251F" /> : null}
        {tile ? (
          <Rect
            x={0.6}
            y={0.6}
            width={62.8}
            height={62.8}
            rx={14.4}
            fill="none"
            stroke="#F3EEE2"
            strokeOpacity={0.12}
            strokeWidth={1.2}
          />
        ) : null}

        <Circle cx={32} cy={35} r={16} fill={`url(#${glowId})`} />

        {/* The niche: a recess, then the single line that draws it. */}
        <Path d={`${NICHE}Z`} fill={ink.stone} fillOpacity={ink.recess} />
        <Path
          d={NICHE}
          fill="none"
          stroke={ink.stone}
          strokeOpacity={ink.stoneOpacity}
          strokeWidth={2.9}
          strokeLinecap="round"
        />

        {/* The shelf the candle stands on, and the wick holding the light. */}
        <Path
          d="M16 54h32"
          stroke={ink.stone}
          strokeOpacity={ink.sole}
          strokeWidth={2.2}
          strokeLinecap="round"
        />
        <Path
          d="M32 45v3.7"
          stroke={ink.wick}
          strokeOpacity={ink.wickOpacity}
          strokeWidth={2}
          strokeLinecap="round"
        />
      </Svg>

      {/*
        The flame lives on its own layer, exactly filling the same box, so it can
        breathe without touching the niche. Same viewBox, so the shape lands
        where the master puts it at any size.
      */}
      <Flicker
        active={animated}
        style={{ position: 'absolute', left: 0, top: 0, width: size, height: size }}
      >
        <Svg width={size} height={size} viewBox={`0 0 ${GRID} ${GRID}`}>
          <Defs>
            <LinearGradient id={flameId} x1={0.5} y1={0} x2={0.5} y2={1}>
              <Stop offset={0} stopColor="#FBE4B8" />
              <Stop offset={0.5} stopColor="#EFC079" />
              <Stop offset={1} stopColor="#DA9A59" />
            </LinearGradient>
          </Defs>
          <Path d={FLAME} fill={`url(#${flameId})`} />
        </Svg>
      </Flicker>
    </View>
  );
}
