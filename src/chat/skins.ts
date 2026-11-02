/**
 * A wall for a conversation.
 *
 * These are washes, not wallpapers: three close stops in the same family, so a
 * message still reads first and the room only sets a temperature. Each one has
 * a night version, because the same pastel over a dark theme would glow.
 */
export type ChatSkin = {
  key: string;
  label: string;
  colors: [string, string, string];
  night: [string, string, string];
};

export const CHAT_SKINS: ChatSkin[] = [
  {
    key: 'linen',
    label: 'Linen',
    colors: ['#F8F3E9', '#F1EBDE', '#E8DFCD'],
    night: ['#0F1C18', '#0B1613', '#08110F'],
  },
  {
    key: 'sage',
    label: 'Sage',
    colors: ['#EDF2E8', '#E0E9DA', '#D2E0CB'],
    night: ['#101F19', '#0C1813', '#09120F'],
  },
  {
    key: 'sea',
    label: 'Sea',
    colors: ['#E6EFEF', '#D6E4E5', '#C4D8D9'],
    night: ['#0D1D1F', '#0A1517', '#071011'],
  },
  {
    key: 'dusk',
    label: 'Dusk',
    colors: ['#E7E9F1', '#D9DDEA', '#C9CFDF'],
    night: ['#151B2A', '#0F1421', '#0A0E17'],
  },
  {
    key: 'violet',
    label: 'Violet',
    colors: ['#EEE7F3', '#E1D7EC', '#D2C5E1'],
    night: ['#1C1626', '#150F1D', '#0F0A15'],
  },
  {
    key: 'rose',
    label: 'Rose',
    colors: ['#F6E9E3', '#EFDCD5', '#E5CCC3'],
    night: ['#26171B', '#1B1014', '#130B0E'],
  },
  {
    key: 'candle',
    label: 'Candle',
    colors: ['#F8EBD1', '#F0DFBD', '#E5CDA4'],
    night: ['#261D12', '#1B150D', '#130F09'],
  },
  {
    key: 'slate',
    label: 'Slate',
    colors: ['#2A2D33', '#1E2126', '#14171B'],
    night: ['#262A31', '#1B1F25', '#12151A'],
  },
];

export const DEFAULT_SKIN = 'linen';

export function skinOf(key?: string | null): ChatSkin {
  return CHAT_SKINS.find((s) => s.key === key) ?? CHAT_SKINS[0];
}

/** True for the one wall that is mostly a dark room even in daylight. */
export function isDarkSkin(key?: string | null): boolean {
  return skinOf(key).key === 'slate';
}
