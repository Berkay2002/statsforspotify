import type { RankedAlbum, RankedArtist, RankedTrack } from "@/lib/spotify/types";

/** The rows of one saved list. `created_at` only for a list from the past. `before` holds the ranks on the list before it. */
export function rankingRows(
  list: { snapshot_id: string; user_id: string; created_at?: string },
  { artists, tracks, albums }: { artists: RankedArtist[]; tracks: RankedTrack[]; albums: RankedAlbum[] },
  before?: { artists: Map<string, number>; tracks: Map<string, number>; albums: Map<string, number> },
) {
  return {
    artists: artists.map((artist) => ({
      ...list, artist_id: artist.id, artist_name: artist.name, artist_image_url: artist.imageUrl, genres: artist.genres,
      rank: artist.rank, previous_rank: before?.artists.get(artist.id) ?? null,
    })),
    tracks: tracks.map((track) => ({
      ...list, track_id: track.id, track_name: track.name, track_image_url: track.imageUrl, artist_id: track.artistId, artist_name: track.artistName,
      album_id: track.albumId, album_name: track.albumName, duration_ms: track.durationMs, rank: track.rank, previous_rank: before?.tracks.get(track.id) ?? null,
    })),
    albums: albums.map((album) => ({
      ...list, album_id: album.id, album_name: album.name, album_image_url: album.imageUrl, artist_id: album.artistId, artist_name: album.artistName,
      track_count: album.trackCount, rank: album.rank, previous_rank: before?.albums.get(album.id) ?? null,
    })),
  };
}
