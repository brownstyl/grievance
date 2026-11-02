import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import { paperGround } from '../assets';
import { useTheme, useViewport } from '../theme';
import { Breathe } from './motion';

/** The paper the app is printed on. Shared so every wash agrees with it. */
const PAPER = '239,233,221';

/**
 * The ground every screen sits on, in whichever room the person has chosen.
 *
 * All three moods are built the same way, because the way is what makes it feel
 * alive rather than painted: a base gradient with direction, two or three pools
 * of light that breathe against each other on long, slow cycles, a low grain,
 * and a veil where an aside needs quiet. Only the pigments change.
 *
 * - Paper: warm daylight. The pigments at the edges stay low, so the ground
 *   reads as one paper stock instead of a sunrise behind the cards.
 * - Night: deep water. Amber in the window at the top right, an electric teal
 *   rising from the garden, and indigo keeping the far edge from going flat.
 * - Vigil: a dark room with one candle in it. Candle gold, dried rose, and a
 *   violet that only shows if you look for it.
 */
export function Backdrop({
  veil = 0.58,
  rightVeil = 0,
}: {
  veil?: number;
  rightVeil?: number;
}) {
  const { c, mood } = useTheme();
  const { isWide } = useViewport();

  // The texture is an edge presence, not a picture behind the text. A phone
  // gets a heavier wash than a laptop because the column there is the screen.
  const wash = isWide ? Math.min(0.9, veil + 0.24) : Math.min(0.95, veil + 0.3);

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, overflow: 'hidden' }]}
    >
      {mood === 'grieve' ? (
        <>
          <LinearGradient
            colors={['#1D1220', '#130C15', '#0A060C', '#050305']}
            locations={[0, 0.4, 0.76, 1]}
            start={{ x: 0.35, y: 0 }}
            end={{ x: 0.65, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={[
              'rgba(236,178,112,0.26)',
              'rgba(236,178,112,0.06)',
              'rgba(236,178,112,0)',
            ]}
            locations={[0, 0.4, 1]}
            start={{ x: 1, y: 0.02 }}
            end={{ x: 0.2, y: 0.7 }}
            style={StyleSheet.absoluteFill}
          />
          {/* The candle itself: a warmer, slower pool than the other rooms get. */}
          <Breathe period={17000} from={0.5} to={1} style={StyleSheet.absoluteFill}>
            <LinearGradient
              colors={[
                'rgba(240,190,120,0.34)',
                'rgba(240,190,120,0.13)',
                'rgba(240,190,120,0.02)',
                'rgba(240,190,120,0)',
              ]}
              locations={[0, 0.2, 0.48, 1]}
              start={{ x: 1, y: 0 }}
              end={{ x: 0.44, y: 0.62 }}
              style={StyleSheet.absoluteFill}
            />
          </Breathe>
          {/* Dried rose along the floor, where the light falls off. */}
          <Breathe period={26000} from={0.42} to={1} style={StyleSheet.absoluteFill}>
            <LinearGradient
              colors={[
                'rgba(196,110,130,0.22)',
                'rgba(196,110,130,0.06)',
                'rgba(196,110,130,0)',
              ]}
              locations={[0, 0.34, 1]}
              start={{ x: 0, y: 1 }}
              end={{ x: 0.74, y: 0.26 }}
              style={StyleSheet.absoluteFill}
            />
          </Breathe>
          <Breathe period={33000} from={0.45} to={1} style={StyleSheet.absoluteFill}>
            <LinearGradient
              colors={['rgba(134,120,200,0.13)', 'rgba(134,120,200,0.02)', 'rgba(134,120,200,0)']}
              locations={[0, 0.3, 1]}
              start={{ x: 0, y: 0.08 }}
              end={{ x: 0.72, y: 0.68 }}
              style={StyleSheet.absoluteFill}
            />
          </Breathe>
          <Image
            source={{ uri: paperGround }}
            style={[StyleSheet.absoluteFill, { opacity: 0.06 }]}
            contentFit="cover"
            contentPosition="top right"
          />
          {rightVeil > 0 ? (
            <LinearGradient
              colors={['rgba(5,3,5,0)', `rgba(5,3,5,${rightVeil * 0.9})`]}
              locations={[0.55, 1]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
        </>
      ) : mood === 'dark' ? (
        <>
          {/* Night: the same pine as the cards, taken down almost to black.
              One hue holds the room together; the light in it does the work. */}
          <LinearGradient
            colors={['#0D1A17', '#0A1412', '#070F0D', '#040807']}
            locations={[0, 0.42, 0.78, 1]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={[
              'rgba(240,196,130,0.12)',
              'rgba(240,196,130,0.03)',
              'rgba(240,196,130,0)',
            ]}
            locations={[0, 0.42, 1]}
            start={{ x: 1, y: 0.02 }}
            end={{ x: 0.22, y: 0.66 }}
            style={StyleSheet.absoluteFill}
          />
          <Breathe period={19000} from={0.55} to={1} style={StyleSheet.absoluteFill}>
            <LinearGradient
              colors={[
                'rgba(244,192,120,0.10)',
                'rgba(244,192,120,0.04)',
                'rgba(244,192,120,0.01)',
                'rgba(244,192,120,0)',
              ]}
              locations={[0, 0.2, 0.46, 1]}
              start={{ x: 1, y: 0 }}
              end={{ x: 0.5, y: 0.55 }}
              style={StyleSheet.absoluteFill}
            />
          </Breathe>
          {/* The garden light, pushed from mint towards electric teal. */}
          <Breathe period={25000} from={0.45} to={1} style={StyleSheet.absoluteFill}>
            <LinearGradient
              colors={[
                'rgba(64,214,197,0.14)',
                'rgba(64,214,197,0.04)',
                'rgba(64,214,197,0)',
              ]}
              locations={[0, 0.32, 1]}
              start={{ x: 0, y: 1 }}
              end={{ x: 0.78, y: 0.3 }}
              style={StyleSheet.absoluteFill}
            />
          </Breathe>
          {/* A breath of mint at the far edge, close enough to the accent to
              read as the same room rather than a second light source. */}
          <Breathe period={31000} from={0.5} to={1} style={StyleSheet.absoluteFill}>
            <LinearGradient
              colors={['rgba(139,211,178,0.07)', 'rgba(139,211,178,0.02)', 'rgba(139,211,178,0)']}
              locations={[0, 0.3, 1]}
              start={{ x: 0, y: 0.1 }}
              end={{ x: 0.72, y: 0.7 }}
              style={StyleSheet.absoluteFill}
            />
          </Breathe>
          <Image
            source={{ uri: paperGround }}
            style={[StyleSheet.absoluteFill, { opacity: 0.07 }]}
            contentFit="cover"
            contentPosition="top right"
          />
          {rightVeil > 0 ? (
            <LinearGradient
              colors={['rgba(4,8,7,0)', `rgba(4,8,7,${rightVeil * 0.9})`]}
              locations={[0.55, 1]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
        </>
      ) : (
        <>
          <Image
            source={{ uri: paperGround }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            contentPosition={isWide ? 'top right' : 'right top'}
            transition={280}
          />
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: `rgba(${PAPER},${wash})` },
            ]}
          />
          {/* Daylight with pigment in it: coral over the window, teal rising
              from the shade, a quiet violet where the room turns. */}
          <Breathe period={21000} from={0.55} to={1} style={StyleSheet.absoluteFill}>
            <LinearGradient
              colors={[
                'rgba(255,150,110,0.15)',
                'rgba(255,150,110,0.06)',
                'rgba(255,150,110,0.01)',
                'rgba(255,150,110,0)',
              ]}
              locations={[0, 0.22, 0.48, 1]}
              start={{ x: 1, y: 0 }}
              end={{ x: 0.42, y: 0.6 }}
              style={StyleSheet.absoluteFill}
            />
          </Breathe>
          <Breathe period={27000} from={0.5} to={1} style={StyleSheet.absoluteFill}>
            <LinearGradient
              colors={[
                'rgba(56,178,170,0.10)',
                'rgba(56,178,170,0.03)',
                'rgba(56,178,170,0)',
              ]}
              locations={[0, 0.32, 1]}
              start={{ x: 0, y: 1 }}
              end={{ x: 0.76, y: 0.28 }}
              style={StyleSheet.absoluteFill}
            />
          </Breathe>
          <Breathe period={33000} from={0.5} to={1} style={StyleSheet.absoluteFill}>
            <LinearGradient
              colors={['rgba(140,130,246,0.06)', 'rgba(140,130,246,0.01)', 'rgba(140,130,246,0)']}
              locations={[0, 0.3, 1]}
              start={{ x: 0, y: 0.1 }}
              end={{ x: 0.7, y: 0.66 }}
              style={StyleSheet.absoluteFill}
            />
          </Breathe>
          {rightVeil > 0 ? (
            <LinearGradient
              colors={[`rgba(${PAPER},0)`, `rgba(${PAPER},${rightVeil})`]}
              locations={[0.6, 1]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
        </>
      )}
    </View>
  );
}
