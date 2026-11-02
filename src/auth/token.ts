/**
 * The one place the signed in token is kept for the rest of the app to use.
 *
 * It lives here, in a file that imports nothing, so the wire in net.ts can read
 * it without the session store and the API client having to know each other.
 * The token itself is persisted by the session store; this is only the copy
 * that is live in memory for the current moment.
 */
let live: string | null = null;

export function liveToken(): string | null {
  return live;
}

export function setLiveToken(token: string | null): void {
  live = token;
}
