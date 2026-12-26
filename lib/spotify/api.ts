import { cache } from "react";
import { SPOTIFY_API_BASE } from "./config";
import { getAccessToken } from "./connection";
import { SpotifyAPIError, spotifyErrorFrom } from "./errors";
import { isSpotifyId } from "./ids";
import type {
  SpotifyArtist,
  SpotifyAlbum,
  SpotifyTrack,
  SpotifyTopItemsResponse,
  SpotifyUser,
  TimeRange,
  RankedArtist,
  RankedTrack,
  RankedAlbum,
} from "./types";

const MAX_TRIES = 3;
const MAX_WAIT_SECONDS = 2; // a page can wait this long; anything longer is for the person to try again
const READ_LIMIT_MS = 6_000; // for everything together, a new key and every try included
const COMMAND_LIMIT_MS = 10_000; // longer than the player waits (player-context.tsx), which then looks whether it was done all the same

/**
 * Every call from our server to Spotify goes through here. Renews a refused key once, waits when Spotify asks for a short
 * pause, and otherwise throws a SpotifyAPIError that says which problem it is. A Spotify that does not answer in time is "down":
 * that is never tried again here, because what it was told to do may have been done.
 */
export async function spotifyRequest(path: string, init?: RequestInit): Promise<Response> {
  const signal = AbortSignal.timeout(!init?.method || init.method === "GET" ? READ_LIMIT_MS : COMMAND_LIMIT_MS);
  let key = await getAccessToken(signal);
  let renewed = false;
  for (let tries = 1; ; tries++) {
    const response = await fetch(`${SPOTIFY_API_BASE}${path}`, {
      cache: init?.next ? undefined : "no-store",
      ...init,
      headers: { ...init?.headers, Authorization: `Bearer ${key}` },
      signal,
      // Read here, so that an answer that stops half-way counts as none
    }).then(async (answer) => new Response(answer.status === 204 ? null : await answer.arrayBuffer(), answer))
      .catch(() => { throw new SpotifyAPIError("down", 0); });
    if (response.ok) return response;

    const error = await spotifyErrorFrom(response);
    if (error.problem === "reconnect" && !renewed) {
      renewed = true;
      key = await getAccessToken(signal, key);
    } else if (error.problem === "slow_down" && tries < MAX_TRIES && error.retryAfterSeconds <= MAX_WAIT_SECONDS) {
      await new Promise((resolve) => setTimeout(resolve, (error.retryAfterSeconds || 1) * 1000));
    } else {
      throw error;
    }
  }
}

// Cache Spotify API requests within the same React render
// This prevents duplicate API calls when multiple components request the same data
const spotifyFetch = cache(async <T,>(endpoint: string): Promise<T> => {
  const response = await spotifyRequest(endpoint, {
    // Add Next.js cache tags for better cache invalidation
    next: {
      revalidate: 60, // Cache for 60 seconds
      tags: ['spotify-api']
    },
  });
  return response.json();
});

/** Details of one item. An id that Spotify could not have made never reaches the address of the request. */
async function fetchItem<T>(type: "artists" | "albums" | "tracks", id: string): Promise<T> {
  if (!isSpotifyId(id)) throw new SpotifyAPIError("other", 404);
  return spotifyFetch<T>(`/${type}/${id}`);
}

// Wrap in cache() to deduplicate requests within the same render
export const getCurrentUser = cache(async (): Promise<SpotifyUser> => {
  return spotifyFetch<SpotifyUser>("/me");
});

/** An artist as the list says it. Spotify orders images largest first: the large one, because next/image makes the smaller versions. Apps in the Personal tier get no genres. */
export const rankedArtist = (artist: SpotifyArtist, index: number): RankedArtist => ({
  rank: index + 1,
  id: artist.id,
  name: artist.name,
  imageUrl: artist.images[0]?.url ?? null,
  genres: artist.genres ?? [],
});

/** A song as the list says it, with a picture of the middle size. */
export const rankedTrack = (track: SpotifyTrack, index: number): RankedTrack => ({
  rank: index + 1,
  id: track.id,
  name: track.name,
  imageUrl: track.album.images[1]?.url ?? track.album.images[0]?.url ?? null,
  artistId: track.artists[0]?.id ?? "",
  artistName: track.artists.map((artist) => artist.name).join(", "),
  largeImageUrl: track.album.images[0]?.url ?? null,
  albumId: track.album.id,
  albumName: track.album.name,
  durationMs: track.duration_ms,
  explicit: track.explicit ?? false,
});

/** Many songs or artists by id, for which Spotify takes so many at once. What it no longer has is left out. */
async function fetchMany<T extends { id: string }>(type: "artists" | "tracks", ids: string[], atOnce: number): Promise<Map<string, T>> {
  const known = [...new Set(ids)].filter(isSpotifyId);
  const answers = await Promise.all(Array.from({ length: Math.ceil(known.length / atOnce) }, (_, i) => spotifyFetch<Record<string, (T | null)[]>>(`/${type}?ids=${known.slice(i * atOnce, (i + 1) * atOnce)}`)));
  return new Map(answers.flatMap((answer) => answer[type]).flatMap((item) => (item ? [[item.id, item]] : [])));
}
export const getTracks = (ids: string[]) => fetchMany<SpotifyTrack>("tracks", ids, 100);
export const getArtists = (ids: string[]) => fetchMany<SpotifyArtist>("artists", ids, 50);

export const getTopArtists = cache(async (
  timeRange: TimeRange = "medium_term",
  limit: number = 50
): Promise<RankedArtist[]> => {
  const response = await spotifyFetch<SpotifyTopItemsResponse<SpotifyArtist>>(
    `/me/top/artists?time_range=${timeRange}&limit=${limit}`
  );

  return response.items.map(rankedArtist);
});

export const getTopTracks = cache(async (
  timeRange: TimeRange = "medium_term",
  limit: number = 50
): Promise<RankedTrack[]> => {
  const response = await spotifyFetch<SpotifyTopItemsResponse<SpotifyTrack>>(
    `/me/top/tracks?time_range=${timeRange}&limit=${limit}`
  );

  return response.items.map(rankedTrack);
});

export function extractAlbumsFromTracks(tracks: RankedTrack[]): RankedAlbum[] {
  const albumMap = new Map<string, RankedAlbum>();

  tracks.forEach((track) => {
    const existing = albumMap.get(track.albumId);
    if (existing) {
      existing.trackCount += 1;
    } else {
      albumMap.set(track.albumId, {
        rank: 0, // Will be assigned after sorting
        id: track.albumId,
        name: track.albumName,
        imageUrl: track.imageUrl,
        artistId: track.artistId,
        artistName: track.artistName,
        releaseDate: "", // Not available from track data
        totalTracks: 0, // Not available from track data
        trackCount: 1,
      });
    }
  });

  // Sort by track count (most tracks first) and assign ranks
  const sortedAlbums = Array.from(albumMap.values())
    .sort((firstAlbum, secondAlbum) => secondAlbum.trackCount - firstAlbum.trackCount)
    .map((album, index) => ({
      ...album,
      rank: index + 1,
    }));

  return sortedAlbums;
}

// Optimized: Accept pre-fetched tracks to avoid redundant API calls
export const getTopAlbums = cache(async (
  timeRange: TimeRange = "medium_term",
  limit: number = 50,
  prefetchedTracks?: RankedTrack[]
): Promise<RankedAlbum[]> => {
  const tracks = prefetchedTracks ?? await getTopTracks(timeRange, limit);
  return extractAlbumsFromTracks(tracks);
});

// Get detailed artist information
export const getArtistDetails = cache(async (artistId: string): Promise<SpotifyArtist> => {
  return fetchItem<SpotifyArtist>("artists", artistId);
});

export const getAlbumDetails = cache(async (albumId: string): Promise<SpotifyAlbum> => {
  return fetchItem<SpotifyAlbum>("albums", albumId);
});

export const getTrackDetails = cache(async (trackId: string): Promise<SpotifyTrack> => {
  return fetchItem<SpotifyTrack>("tracks", trackId);
});

/** Whether the person follows an artist, and following or unfollowing one. */
export async function followsArtist(artistId: string): Promise<boolean> {
  const response = await spotifyRequest(`/me/library/contains?uris=${artistUri(artistId)}`);
  return (await response.json())[0] === true;
}

export async function setFollowsArtist(artistId: string, follows: boolean): Promise<void> {
  await spotifyRequest(`/me/library?uris=${artistUri(artistId)}`, { method: follows ? "PUT" : "DELETE" });
}

function artistUri(artistId: string): string {
  if (!isSpotifyId(artistId)) throw new SpotifyAPIError("other", 404);
  return encodeURIComponent(`spotify:artist:${artistId}`);
}
