import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';

import { useTheme } from '../theme';
import { Flicker } from './motion';

/**
 * A candle is how this place says "like".
 *
 * It is deliberately not a heart and deliberately not scored: one flame is
 * one person who read the post and stayed for a second.
 */
export function CandleGlyph({
  lit,
  scale = 1,
  onDark,
}: {
  lit: boolean;
  scale?: number;
  /** Sitting on the dark rail rather than on paper. */
  onDark?: boolean;
}) {
  const { c } = useTheme();
  const w = 10 * scale;
  const h = 26 * scale;
  const outline = onDark ? c.railMuted : c.muted;
  const wick = onDark ? c.railHairline : c.inkSoft;
  const wax = lit ? (onDark ? c.onRail : c.ember) : onDark ? c.railActive : c.surfaceAlt;

  return (
    <View
      style={{
        width: 12 * scale,
        height: h,
        alignItems: 'center',
        justifyContent: 'flex-end',
      }}
    >
      {lit ? (
        // A lit candle breathes; an unlit one is perfectly still.
        <Flicker active style={{ marginBottom: 1.5 * scale }}>
          <LinearGradient
            colors={[c.flame, c.ember]}
            style={{
              width: w * 0.62,
              height: w * 1.05,
              borderTopLeftRadius: w,
              borderTopRightRadius: w,
              borderBottomLeftRadius: w * 0.7,
              borderBottomRightRadius: w * 0.7,
            }}
          />
        </Flicker>
      ) : (
        <View
          style={{
            width: w * 0.62,
            height: w * 1.05,
            borderTopLeftRadius: w,
            borderTopRightRadius: w,
            borderBottomLeftRadius: w * 0.7,
            borderBottomRightRadius: w * 0.7,
            backgroundColor: 'transparent',
            borderWidth: 1.2,
            borderColor: outline,
            opacity: 0.55,
            marginBottom: 1.5 * scale,
          }}
        />
      )}
      <View
        style={{
          width: 1.4 * scale,
          height: 3 * scale,
          backgroundColor: wick,
          opacity: 0.5,
        }}
      />
      <View
        style={{
          width: w * 0.86,
          height: h * 0.46,
          borderTopLeftRadius: 2 * scale,
          borderTopRightRadius: 2 * scale,
          borderBottomLeftRadius: 3 * scale,
          borderBottomRightRadius: 3 * scale,
          backgroundColor: wax,
          borderWidth: lit ? 0 : 1,
          borderColor: onDark ? c.railHairline : c.hairline,
        }}
      />
    </View>
  );
}

/** Three candles at the top of a tribute page, standing in a row. */
export function CandleRow({ lit = 3, scale = 1.35 }: { lit?: number; scale?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 * scale }}>
      {[0, 1, 2].map((i) => (
        <CandleGlyph key={i} lit={i < lit} scale={scale} />
      ))}
    </View>
  );
}
