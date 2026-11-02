import type { Palette } from '../theme';
import type { Intent } from '../types';

/** Each intent gets its own quiet colour so the feed reads at a glance. */
export function intentStyle(intent: Intent, c: Palette): { fg: string; bg: string } {
  switch (intent) {
    case 'vent':
      return { fg: c.accent, bg: c.accentSoft };
    case 'advice':
      return { fg: c.sage, bg: c.sageSoft };
    case 'distraction':
      return { fg: c.violet, bg: c.violetSoft };
    case 'sit':
      return { fg: c.inkSoft, bg: c.surfaceAlt };
    case 'remember':
      return { fg: c.ember, bg: c.flameSoft };
  }
}
