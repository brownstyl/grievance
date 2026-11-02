import type { MusicTrack } from './types';

/**
 * Music, without a server.
 *
 * Spotify's Web API needs a client secret and a token exchange, which cannot
 * live in an app binary — that is a backend job. Apple's public preview
 * catalogue needs no key, allows cross-origin calls, and returns a playable
 * 30-second clip plus artwork, so a song can be attached to a post today and
 * upgraded to full Spotify playback when the backend exists.
 *
 * Every result carries `provider` so the UI and the eventual backend can tell
 * the two apart.
 */

type ItunesTrack = {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackViewUrl?: string;
};

const SEARCH_ENDPOINT = 'https://itunes.apple.com/search';

function upgradeArtwork(url?: string): string | undefined {
  if (!url) return undefined;
  return url.replace(/\/100x100bb\./, '/400x400bb.');
}

export async function searchMusic(term: string, limit = 8): Promise<MusicTrack[]> {
  const query = term.trim();
  if (!query) return [];

  const url = `${SEARCH_ENDPOINT}?media=music&entity=song&limit=${limit}&term=${encodeURIComponent(query)}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Music search failed (${response.status})`);
  }

  const payload = (await response.json()) as { results?: ItunesTrack[] };
  return (payload.results ?? [])
    .filter((track) => Boolean(track.trackId && track.trackName && track.artistName))
    .map((track) => ({
      id: String(track.trackId),
      title: track.trackName as string,
      artist: track.artistName as string,
      artworkUrl: upgradeArtwork(track.artworkUrl100),
      previewUrl: track.previewUrl,
      externalUrl: track.trackViewUrl,
      provider: 'apple' as const,
      preview: Boolean(track.previewUrl),
    }));
}

/** Empty-state prompts — quiet things people actually reach for. */
export const MUSIC_PROMPTS = [
  'her favourite song',
  'quiet piano',
  'Amazing Grace',
  'songs for a funeral',
];
