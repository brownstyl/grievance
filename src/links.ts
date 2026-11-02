import { SHORT_LINK_BASE } from './config';

/**
 * Short, stable, share-safe links.
 *
 * A post is never shared as a file path, a blob URL or a base64 payload — it is
 * shared as one short URL. Deterministic hashing means the same post always
 * produces the same code, with no table to keep in sync while we are local-only.
 */
export function shortCode(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (Math.abs(hash) >>> 0).toString(36).padStart(7, '0').slice(0, 7);
}

export function postLink(postId: string): string {
  return `${SHORT_LINK_BASE}/p/${shortCode(postId)}`;
}

export function tributeLink(tributeId: string): string {
  return `${SHORT_LINK_BASE}/m/${shortCode(tributeId)}`;
}

export function profileLink(personId: string): string {
  return `${SHORT_LINK_BASE}/u/${shortCode(personId)}`;
}

export function circleLink(circleId: string): string {
  return `${SHORT_LINK_BASE}/c/${shortCode(circleId)}`;
}

/** "stillwith.me/p/4f2a1c9" — for display inside the app. */
export function displayLink(url: string): string {
  return url.replace(/^https?:\/\//, '');
}

export function shortId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
