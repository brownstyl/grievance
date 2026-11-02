import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, View } from 'react-native';

/**
 * "Is this the post the reader is looking at?"
 *
 * On the web that question has an exact answer: a narrow band across the middle
 * of the window. Whatever crosses that band is the current post, so a soundtrack
 * follows the reader's eye instead of the scroll position of a list.
 *
 * A phone has no IntersectionObserver, so nothing plays until it is tapped —
 * better silence than music starting at the wrong moment.
 */
export function useOnScreen() {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [onScreen, setOnScreen] = useState(false);

  useEffect(() => {
    const node = ref.current as unknown as Element | null;
    if (Platform.OS !== 'web' || !node || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) setOnScreen(entry.isIntersecting);
      },
      { rootMargin: '-38% 0px -38% 0px', threshold: 0 },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return { ref, onScreen };
}
