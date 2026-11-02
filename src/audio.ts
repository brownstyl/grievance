/**
 * One player at a time.
 *
 * A feed can hold several songs with previews. Without a registry, tapping
 * three would play three at once — which, in an app about grief, is the
 * opposite of calming.
 */
type Playable = {
  play: () => void;
  pause: () => void;
};

let current: { id: string; playable: Playable } | null = null;

/** Hand the speaker to one player, silencing whatever held it before. */
export function claimPlayback(id: string, playable: Playable): void {
  if (current && current.id !== id && current.playable !== playable) {
    current.playable.pause();
  }
  current = { id, playable };
}

/** Give the speaker back, but only if you are the one holding it. */
export function releasePlayback(id: string, playable?: Playable): void {
  if (!current || current.id !== id) return;
  if (playable && current.playable !== playable) return;
  current.playable.pause();
  current = null;
}

export function stopAll(): void {
  current?.playable.pause();
  current = null;
}
