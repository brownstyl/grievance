import { ReactNode, useLayoutEffect, useRef, type ComponentRef } from 'react';
import { Animated, Easing, Platform, StyleProp, View, ViewStyle } from 'react-native';

const web = Platform.OS === 'web';

/** Web can answer this synchronously; a phone is asked once at start. */
function prefersStillness(): boolean {
  if (!web || typeof window === 'undefined') return false;
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

/**
 * Content settles into place instead of appearing all at once.
 *
 * A short rise and fade, staggered a few dozen milliseconds apart, is the whole
 * trick: it makes a column of posts feel like it is being laid on the page
 * rather than switched on. Anyone who has asked their system for reduced motion
 * gets the content immediately, with no movement at all.
 *
 * On the web the movement is written straight onto the node, one frame at a
 * time. React is never told about a single one of those frames, so a long
 * column still mounts in one go — see `Flicker` for why that matters.
 */
export function Appear({
  children,
  index = 0,
  style,
}: {
  children: ReactNode;
  index?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const holder = useRef<ComponentRef<typeof View>>(null);
  const still = useRef(prefersStillness()).current;
  const progress = useRef(new Animated.Value(still ? 1 : 0)).current;
  const delay = Math.min(index, 7) * 55;

  useLayoutEffect(() => {
    if (still) return;

    if (web) {
      const node = holder.current as unknown as HTMLElement | null;
      if (!node?.style) return;
      node.style.opacity = '0';
      node.style.transform = 'translateY(10px)';

      let frame = 0;
      let began = 0;
      const tick = (now: number) => {
        if (!began) began = now;
        const t = Math.min(1, Math.max(0, (now - began - delay) / 420));
        const eased = 1 - (1 - t) ** 3;
        node.style.opacity = String(eased);
        node.style.transform = `translateY(${((1 - eased) * 10).toFixed(2)}px)`;
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
    }

    const run = Animated.timing(progress, {
      toValue: 1,
      duration: 420,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [delay, progress, still]);

  if (web) {
    return (
      <View ref={holder} style={style}>
        {children}
      </View>
    );
  }

  return (
    <Animated.View
      style={[
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }),
            },
          ],
        },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * A flame that is never quite still.
 *
 * On a phone this is an `Animated` loop on the native driver: the frames are
 * drawn by the platform and the JavaScript thread never hears about them.
 *
 * The web has no such thread. There an `Animated` loop has to be pumped from
 * JavaScript, and every frame of it wakes React — which is fine for one candle
 * and fatal for a feed. React renders, an update arrives mid-render, it starts
 * again, and the page can go a very long time without ever committing. So here
 * the opacity is written straight onto the node: same flicker, no React, and
 * nothing else on the page notices.
 */
export function Flicker({
  active,
  style,
  children,
}: {
  active: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const holder = useRef<ComponentRef<typeof View>>(null);
  const value = useRef(new Animated.Value(1)).current;

  useLayoutEffect(() => {
    if (!active || prefersStillness()) {
      value.setValue(1);
      if (web) {
        const node = holder.current as unknown as HTMLElement | null;
        if (node?.style) node.style.opacity = '1';
      }
      return;
    }

    if (web) {
      let frame = 0;
      let began = 0;
      const tick = (now: number) => {
        if (!began) began = now;
        const phase = ((now - began) % 2100) / 2100;
        const node = holder.current as unknown as HTMLElement | null;
        if (node?.style) {
          // One breath every 2.1 seconds: down to 0.86, back to 1, gently.
          node.style.opacity = (0.86 + 0.14 * (0.5 - 0.5 * Math.cos(phase * 2 * Math.PI))).toFixed(3);
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, {
          toValue: 0.86,
          duration: 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(value, {
          toValue: 1,
          duration: 1200,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, value]);

  if (web) {
    return (
      <View ref={holder} style={style}>
        {children}
      </View>
    );
  }

  return <Animated.View style={[style, { opacity: value }]}>{children}</Animated.View>;
}

/**
 * A very slow breath, for light that is not a candle.
 *
 * This is what keeps a night sky from being a painted wall: two pools of light
 * in the backdrop drifting in and out of each other, on a cycle slow enough that
 * you never catch it turning. Nothing here re-renders React on the web — each
 * frame is one write to one node's opacity.
 */
export function Breathe({
  period = 16000,
  from = 0.55,
  to = 1,
  style,
  children,
}: {
  period?: number;
  from?: number;
  to?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const holder = useRef<ComponentRef<typeof View>>(null);
  const value = useRef(new Animated.Value(to)).current;

  useLayoutEffect(() => {
    if (prefersStillness()) return;

    if (web) {
      let frame = 0;
      let began = 0;
      const tick = (now: number) => {
        if (!began) began = now;
        // A cosine, not a sawtooth: it turns without ever catching.
        const wave = 0.5 - 0.5 * Math.cos((((now - began) % period) / period) * 2 * Math.PI);
        const node = holder.current as unknown as HTMLElement | null;
        if (node?.style) node.style.opacity = (from + (to - from) * wave).toFixed(3);
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, {
          toValue: from,
          duration: period / 2,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(value, {
          toValue: to,
          duration: period / 2,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [from, period, to, value]);

  if (web) {
    return (
      <View ref={holder} style={style}>
        {children}
      </View>
    );
  }

  return <Animated.View style={[style, { opacity: value }]}>{children}</Animated.View>;
}
