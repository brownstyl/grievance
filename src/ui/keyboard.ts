import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

/**
 * How much of the screen the phone's keyboard is standing on.
 *
 * A phone browser does not resize the page when the keys come up; it only
 * shrinks what can be seen. A composer that does not lift itself by the
 * difference ends up behind the keyboard, which is the first thing anyone
 * notices when they try to write on a phone.
 */
export function useKeyboardLift(): number {
  const [lift, setLift] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const view = window.visualViewport;
    if (!view) return;

    const measure = () => {
      const covered = window.innerHeight - (view.height + view.offsetTop);
      // A keyboard takes a third of the screen or more. Anything smaller is a
      // toolbar coming and going, and the composer should not chase it.
      setLift(covered > 120 ? Math.round(covered) : 0);
    };

    measure();
    view.addEventListener('resize', measure);
    view.addEventListener('scroll', measure);
    return () => {
      view.removeEventListener('resize', measure);
      view.removeEventListener('scroll', measure);
    };
  }, []);

  return lift;
}
