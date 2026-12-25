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
  RankedGenre,
} from "./types";

const MAX_TRIES = 3;
const MAX_WAIT_SECONDS = 2; // a page can wait this long; anything longer is for the person to try again

/**
 * Every call from our server to Spotify goes through here. Renews a refused key once, waits when Spotify asks for a short
 * pause, and otherwise throws a SpotifyAPIError that says which problem it is.
 */
export async function spotifyRequest(path: string, init?: RequestInit): Promise<Response> {
  let key = await getAccessToken();
  let renewed = false;
  for (let tries = 1; ; tries++) {
    const response = await fetch(`${SPOTIFY_API_BASE}${path}`, {
      cache: init?.next ? undefined : "no-store",
      ...init,
      headers: { ...init?.headers, Authorization: `Bearer ${key}` },
    }).catch(() => { throw new SpotifyAPIError("down", 0); });
    if (response.ok) return response;

    const error = await spotifyErrorFrom(response);
    if (error.problem === "reconnect" && !renewed) {
      renewed = true;
      key = await getAccessToken(key);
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

export const getTopArtists = cache(async (
  timeRange: TimeRange = "medium_term",
  limit: number = 50
): Promise<RankedArtist[]> => {
  const response = await spotifyFetch<SpotifyTopItemsResponse<SpotifyArtist>>(
    `/me/top/artists?time_range=${timeRange}&limit=${limit}`
  );

  return response.items.map((artist, index) => {
    // Spotify orders images largest first. Keep the full-size source for
    // artwork cards; next/image creates smaller versions for thumbnails.
    const imageUrl = artist.images[0]?.url ?? null;
    
    return {
      rank: index + 1,
      id: artist.id,
      name: artist.name,
      imageUrl,
      genres: artist.genres ?? [], // apps in Spotify's Personal tier get no genres
    };
  });
});

export const getTopTracks = cache(async (
  timeRange: TimeRange = "medium_term",
  limit: number = 50
): Promise<RankedTrack[]> => {
  const response = await spotifyFetch<SpotifyTopItemsResponse<SpotifyTrack>>(
    `/me/top/tracks?time_range=${timeRange}&limit=${limit}`
  );

  return response.items.map((track, index) => {
    // Prefer medium-sized images (index 1) for better performance
    const imageUrl = track.album.images[1]?.url ?? track.album.images[0]?.url ?? null;
    
    return {
      rank: index + 1,
      id: track.id,
      name: track.name,
      imageUrl,
      artistId: track.artists[0]?.id ?? "",
      artistName: track.artists.map((artist) => artist.name).join(", "),
      albumId: track.album.id,
      albumName: track.album.name,
      durationMs: track.duration_ms,
      explicit: track.explicit ?? false,
    };
  });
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

export function extractGenresFromArtists(artists: RankedArtist[]): RankedGenre[] {
  const genreMap = new Map<string, { trackCount: number; artists: Set<string> }>();

  artists.forEach((artist) => {
    artist.genres.forEach((genre) => {
      const existing = genreMap.get(genre);
      if (existing) {
        existing.artists.add(artist.name);
      } else {
        genreMap.set(genre, {
          trackCount: 0,
          artists: new Set([artist.name]),
        });
      }
    });
  });

  // Sort by artist count (most artists first) and assign ranks
  const sortedGenres = Array.from(genreMap.entries())
    .sort((firstGenreEntry, secondGenreEntry) => secondGenreEntry[1].artists.size - firstGenreEntry[1].artists.size)
    .map(([genreName, genreData], index) => ({
      rank: index + 1,
      name: genreName,
      trackCount: 0, // Not easily calculable without fetching all tracks per artist
      artistCount: genreData.artists.size,
      topArtists: Array.from(genreData.artists).slice(0, 3),
    }));

  return sortedGenres;
}

export const getTopGenres = cache(async (
  timeRange: TimeRange = "medium_term",
  limit: number = 50,
  prefetchedArtists?: RankedArtist[]
): Promise<RankedGenre[]> => {
  // Always fetch 50 artists for consistent genre rankings, or use pre-fetched
  const artists = prefetchedArtists ?? await getTopArtists(timeRange, 50);
  const allGenres = extractGenresFromArtists(artists);
  
  // Return only the requested number of top genres
  return allGenres.slice(0, limit);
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

// Get user's top tracks from a specific artist
export const getArtistTopTracks = cache(async (
  artistId: string,
  timeRange: TimeRange = "medium_term",
  limit: number = 10
): Promise<RankedTrack[]> => {
  // Get all user's top tracks
  const allTopTracks = await getTopTracks(timeRange, 50);
  
  // Filter tracks by the specific artist
  const artistTracks = allTopTracks.filter(track => track.artistId === artistId);
  
  // Return limited number
  return artistTracks.slice(0, limit);
});
