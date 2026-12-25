import type { RankedArtist } from "@/lib/spotify/types";
import { createClient } from "@/lib/supabase/server";

export interface Genre { name: string; artists: RankedArtist[] }

/** Every genre with the artists on the list that Spotify files under it. The largest first, and of two alike the one with the highest artist. */
export function genresOf(artists: RankedArtist[]): Genre[] {
  const genres = new Map<string, RankedArtist[]>();
  for (const artist of artists) for (const name of new Set(artist.genres)) genres.set(name, [...(genres.get(name) ?? []), artist]);
  return [...genres].map(([name, of]) => ({ name, artists: of })).sort((a, b) => b.artists.length - a.artists.length);
}

/** Today's artists, and where Spotify sends no genres the ones we saved with the artist when it still did. */
export async function withSavedGenres(artists: RankedArtist[]): Promise<RankedArtist[]> {
  if (!artists.length || artists.some(({ genres }) => genres.length)) return artists;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return artists;
  // shortcut: one answer holds 1000 rows, so whoever was last on a list with genres very long ago can be left out; ask artist by artist if that is missed
  const { data, error } = await supabase.from("artist_rankings").select("artist_id, genres").eq("user_id", user.id).in("artist_id", artists.map(({ id }) => id))
    .not("genres", "eq", "{}").order("created_at", { ascending: false }).limit(1000);
  if (error) console.error("[genres] Could not get the saved genres:", error);
  const saved = new Map(data?.toReversed().map(({ artist_id, genres }) => [artist_id, genres]));
  return artists.map((artist) => ({ ...artist, genres: saved.get(artist.id) ?? [] }));
}
