/**
 * Brand and link configuration in one place, so a domain change or a store
 * submission never means hunting through screens.
 */
export const APP_NAME = 'Still With Me';
export const APP_TAGLINE = 'Grief Keep';
export const APP_VERSION = '0.2.0';

/**
 * Short links. Media is never shared as a raw file or blob URL — a post is
 * shared as `https://stillwith.me/p/<code>`, which is what a backend would
 * resolve to a preview card. Until the domain exists the link is honest about
 * being a placeholder.
 */
export const SHORT_LINK_BASE = 'https://stillwith.me';
export const LINK_IS_LIVE = false;

export const CRISIS = {
  call: '988',
  text: '988',
  crisisTextLine: '741741',
  international: 'https://findahelpline.com',
};

export const LIMITS = {
  maxMediaPerPost: 4,
  maxPostLength: 2000,
};
