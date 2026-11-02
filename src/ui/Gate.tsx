import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { APP_NAME, APP_TAGLINE } from '../config';
import { fonts } from '../theme';
import { LogoMark } from './Logo';
import { Text } from './primitives';

const web = Platform.OS === 'web';

/**
 * The drawing itself lives in public/index.html, so the first frame after the
 * address is opened is already the mark with light moving around it, with no
 * bundle to wait for. This side of the bargain is only the ending: it watches
 * for the app to be ready, then lets the light go.
 */
function drawIsInHtml(): boolean {
  return web && typeof document !== 'undefined' && Boolean(document.getElementById('boot'));
}

export function OpeningGate({ done }: { done: boolean; seconds?: number }) {
  const [inHtml] = useState(drawIsInHtml);
  return inHtml ? <HtmlDraw done={done} /> : <MarkedDraw done={done} />;
}

function HtmlDraw({ done }: { done: boolean }) {
  const leaving = useRef(false);

  useEffect(() => {
    if (!done || leaving.current) return;
    leaving.current = true;

    const node = document.getElementById('boot');
    if (!node) return;

    // The document owns the fade; the node is taken away once it is spent.
    node.classList.add('done');
    const timer = window.setTimeout(() => node.remove(), 780);
    return () => window.clearTimeout(timer);
  }, [done]);

  return null;
}

/**
 * Every arc of the ring, as a path. The hue walks from rose through amber and
 * mint to violet and back to rose, which is the one place in this app where a
 * full spectrum is allowed: the opening, and nothing after it.
 */
function useSpectrum() {
  return useMemo(() => {
    const steps = 72;
    const radius = 46;
    const centre = 50;
    const slice = (Math.PI * 2) / steps;
    const point = (angle: number) => [
      centre + radius * Math.cos(angle),
      centre + radius * Math.sin(angle),
    ];

    return Array.from({ length: steps }, (_, index) => {
      const from = index * slice - Math.PI / 2;
      const to = from + slice * 1.8;
      const [x0, y0] = point(from);
      const [x1, y1] = point(to);
      const hue = (330 + (index / steps) * 300) % 360;
      return {
        d: `M${x0.toFixed(2)} ${y0.toFixed(2)}A${radius} ${radius} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`,
        colour: `hsl(${hue.toFixed(0)} 78% 68%)`,
      };
    });
  }, []);
}

/**
 * The same opening for a phone running the app itself, or for a web build
 * served without the document that carries the first one. It is drawn rather
 * than styled, so it needs nothing the platform does not already have.
 */
function MarkedDraw({ done }: { done: boolean }) {
  const [phase, setPhase] = useState<'holding' | 'gone'>('holding');
  const fade = useRef(new Animated.Value(1)).current;
  const rise = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const thread = useRef(new Animated.Value(0)).current;
  const leaving = useRef(false);
  const arcs = useSpectrum();

  useLayoutEffect(() => {
    const driver = !web;
    const turn = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 15000,
        easing: Easing.linear,
        useNativeDriver: driver,
      }),
    );
    const breathe = Animated.loop(
      Animated.sequence([
        Animated.timing(thread, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: driver,
        }),
        Animated.timing(thread, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: driver,
        }),
      ]),
    );
    turn.start();
    breathe.start();
    Animated.timing(rise, {
      toValue: 1,
      duration: 900,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: driver,
    }).start();
    return () => {
      turn.stop();
      breathe.stop();
    };
  }, [rise, spin, thread]);

  useLayoutEffect(() => {
    if (!done || leaving.current) return;
    leaving.current = true;
    Animated.timing(fade, {
      toValue: 0,
      duration: 640,
      easing: Easing.out(Easing.quad),
      useNativeDriver: !web,
    }).start(({ finished }) => {
      if (finished) setPhase('gone');
    });
  }, [done, fade]);

  if (phase === 'gone') return null;

  const rotation = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <Animated.View
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 60,
        opacity: fade,
        backgroundColor: '#050807',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Animated.View
        style={{
          width: 292,
          height: 292,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: rise,
          transform: [
            { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
            { scale: rise.interpolate({ inputRange: [0, 1], outputRange: [0.975, 1] }) },
          ],
        }}
      >
        <Animated.View
          style={{ position: 'absolute', width: 292, height: 292, transform: [{ rotate: rotation }] }}
        >
          <Svg width={292} height={292} viewBox="0 0 100 100">
            {arcs.map((arc, index) => (
              <Path
                key={`bloom-${index}`}
                d={arc.d}
                stroke={arc.colour}
                strokeWidth={9}
                strokeOpacity={0.13}
                fill="none"
              />
            ))}
            {arcs.map((arc, index) => (
              <Path
                key={`core-${index}`}
                d={arc.d}
                stroke={arc.colour}
                strokeWidth={3.4}
                strokeOpacity={0.55}
                fill="none"
              />
            ))}
            {arcs.map((arc, index) => (
              <Path
                key={`edge-${index}`}
                d={arc.d}
                stroke="#FFFFFF"
                strokeWidth={1}
                strokeOpacity={0.16}
                fill="none"
              />
            ))}
          </Svg>
        </Animated.View>

        <LogoMark size={92} tone="onDark" animated />
      </Animated.View>

      <Animated.View style={{ alignItems: 'center', opacity: rise, marginTop: 30 }}>
        <Text style={{ fontFamily: fonts.display, fontSize: 24, color: '#F6EFE0' }}>
          {APP_NAME}
        </Text>
        <Text
          style={{
            fontFamily: fonts.medium,
            fontSize: 9.5,
            letterSpacing: 3.6,
            textTransform: 'uppercase',
            color: 'rgba(243,230,203,0.5)',
            marginTop: 10,
          }}
        >
          {APP_TAGLINE}
        </Text>
      </Animated.View>

      <Animated.View
        style={{
          width: 54,
          height: 2,
          borderRadius: 2,
          marginTop: 30,
          backgroundColor: 'rgba(239,192,121,0.75)',
          opacity: thread.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }),
          transform: [
            { scaleX: thread.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
          ],
        }}
      />
    </Animated.View>
  );
}
