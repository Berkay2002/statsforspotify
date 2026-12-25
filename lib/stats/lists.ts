import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { createClient } from "@/lib/supabase/server";
import { getTopArtists, getTopTracks, getTopAlbums } from "@/lib/spotify/api";
import type { TimeRange } from "@/lib/spotify/types";
import type { Movement } from "./changes";
import type { StatsItemType } from "./navigation";
import { alone, changesSince, listBefore, type Known } from "./timeline";

export interface ListItem {
  id: string;
  name: string;
  /** The artists of a track or album. */
  by: string | null;
  /** The first of them: with the name it says that another release is the same. */
  artistId: string | null;
  imageUrl: string | null;
  /** Spotify asks for a link to every artist, album and track we name. */
  spotifyUrl: string;
  explicit: boolean;
  rank: number;
  previousRank: number | null;
  /** null when there is no saved list to compare with. */
  movement: Movement | null;
}

export interface ChangedList {
  items: ListItem[];
  /** On the list it is compared with but not on this one, best first. */
  left: { id: string; name: string; artistId: string | null; imageUrl: string | null; previousRank: number; spotifyUrl: string }[];
  /** When the compared list was saved, or null on a first visit. */
  comparedWith: string | null;
}

const link = (type: StatsItemType, id: string) => `https://open.spotify.com/${type}/${id}`;

/**
 * The signed-in user's list right now, and what has changed on it since last time: see since.ts.
 * `drawing` gets the names that the picture of the top ten draws, today's and then those who were in it, as soon as they are known. What it starts comes back as `drawn`.
 */
export async function fetchChangedList<T = never>(type: StatsItemType, timeRange: TimeRange, drawing?: (names: Known[]) => T): Promise<ChangedList & { drawn?: T }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [now, compared] = await Promise.all([
    type === "artist" ? getTopArtists(timeRange) : type === "track" ? getTopTracks(timeRange) : getTopAlbums(timeRange),
    user && listBefore(supabase, user.id, timeRange),
  ]);

  let drawn: T | undefined;
  const { before, items } = await changesSince(supabase, user?.id ?? "", type, timeRange, now as (typeof now)[number][], compared, undefined, drawing && ((before) => {
    const ten = new Set([...now, ...before].filter(({ rank }) => rank <= 10).map(({ id }) => id));
    drawn = drawing([...alone(type, now), ...before.filter(({ id }) => !now.some((item) => item.id === id))].filter(({ id }) => ten.has(id)));
  }));

  const present = new Set(now.map((item) => item.id));
  return {
    items: items.map((item) => ({
      id: item.id, name: item.name, by: "artistName" in item ? item.artistName : null, artistId: "artistId" in item ? item.artistId : null, imageUrl: item.imageUrl,
      spotifyUrl: link(type, item.id), explicit: "explicit" in item && item.explicit, rank: item.rank, previousRank: item.previousRank, movement: item.movement,
    })),
    left: before.filter((row) => !present.has(row.id)).map((row) => ({ id: row.id, name: row.name, imageUrl: row.imageUrl, artistId: row.artistId ?? null, previousRank: row.rank, spotifyUrl: link(type, row.id) })),
    comparedWith: before.length ? compared!.created_at : null, drawn,
  };
}

/** The last list we saved, for when Spotify does not answer. null when there is none, or when that fails too. */
export async function fetchLastSaved(supabase: SupabaseClient<Database>, userId: string, type: StatsItemType, timeRange: TimeRange): Promise<(ChangedList & { at: string }) | null> {
  const { data: snapshots, error } = await supabase.from("snapshots").select("id, created_at").eq("user_id", userId).eq("time_range", timeRange).order("created_at", { ascending: false }).limit(2);
  if (error) console.error("[lists] Could not look up the last saved list:", error);
  for (const { id, created_at } of snapshots ?? []) { // the newest may still be without its ranks
    const { data } = await supabase.from(`${type}_rankings` as "artist_rankings")
      .select(`id:${type}_id, name:${type}_name, image:${type}_image_url, rank${type === "artist" ? "" : ", by:artist_name, artistId:artist_id"}` as "*").eq("snapshot_id", id).order("rank");
    const rows = (data ?? []) as unknown as { id: string; name: string; image: string | null; rank: number; by?: string; artistId?: string }[];
    if (rows.length) return { at: created_at, comparedWith: null, left: [], items: rows.map((row) => ({ id: row.id, name: row.name, by: row.by ?? null, artistId: row.artistId ?? null, imageUrl: row.image, spotifyUrl: link(type, row.id), explicit: false, rank: row.rank, previousRank: null, movement: null })) };
  }
  return null;
}
