import type { RankedArtist } from "@/lib/spotify/types";

export interface Genre { name: string; artists: RankedArtist[] }

/** Every genre with the artists on the list that Spotify files under it. The largest first, and of two alike the one with the highest artist. */
export function genresOf(artists: RankedArtist[]): Genre[] {
  const genres = new Map<string, RankedArtist[]>();
  for (const artist of artists) for (const name of new Set(artist.genres)) genres.set(name, [...(genres.get(name) ?? []), artist]);
  return [...genres].map(([name, of]) => ({ name, artists: of })).sort((a, b) => b.artists.length - a.artists.length);
}
