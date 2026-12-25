import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { createClient } from "@/lib/supabase/server";
import { getTopArtists, getTopTracks, getTopAlbums } from "@/lib/spotify/api";
import { fetchComparisonSnapshots } from "@/lib/spotify/helpers";
import type { TimeRange } from "@/lib/spotify/types";
import { movementOf, type Movement } from "./changes";
import type { StatsItemType } from "./navigation";
import { sameAs, withTodaysIds, type Known } from "./timeline";

export interface ListItem {
  id: string;
  name: string;
  /** The artists of a track or album. */
  by: string | null;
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
  left: { id: string; name: string; imageUrl: string | null; previousRank: number; spotifyUrl: string }[];
  /** When the compared list was saved, or null on a first visit. */
  comparedWith: string | null;
}

const link = (type: StatsItemType, id: string) => `https://open.spotify.com/${type}/${id}`;

/** The signed-in user's list right now, and what has changed on it since last time: see since.ts. */
export async function fetchChangedList(type: StatsItemType, timeRange: TimeRange): Promise<ChangedList> {
  const now = type === "artist" ? await getTopArtists(timeRange) : type === "track" ? await getTopTracks(timeRange) : await getTopAlbums(timeRange);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const compared = user ? (await fetchComparisonSnapshots(supabase, user.id))[timeRange] : undefined;

  const table = `${type}_rankings` as "artist_rankings"; // the three views differ only in the prefix of their columns
  type Row = { id: string; name: string; image: string | null; rank: number; artistId?: string };
  let before: Row[] = [];
  if (compared) {
    const { data, error } = await supabase.from(table)
      .select(`id:${type}_id, name:${type}_name, image:${type}_image_url, rank${type === "artist" ? "" : ", artistId:artist_id"}` as "*").eq("snapshot_id", compared.id).order("rank");
    if (error) throw error;
    before = withTodaysIds(type, data as unknown as Row[], now);
  }
  const previousRank = new Map(before.map((row) => [row.id, row.rank]));

  // "New" is a big word: an item that was on an older list is back, not new.
  const unseen = before.length ? now.filter((item) => !previousRank.has(item.id)) : [];
  const earlier = user && compared ? await onOlderList(supabase, user.id, type, timeRange, unseen, compared.created_at) : new Set<string>();

  const present = new Set(now.map((item) => item.id));
  return {
    items: now.map((item) => {
      const previous = previousRank.get(item.id) ?? null;
      return {
        id: item.id, name: item.name, by: "artistName" in item ? item.artistName : null, imageUrl: item.imageUrl,
        spotifyUrl: link(type, item.id), explicit: "explicit" in item && item.explicit, rank: item.rank, previousRank: previous,
        movement: movementOf({ id: item.id, rank: item.rank, previous_rank: previous }, { compared: before.length > 0, earlier }),
      };
    }),
    left: before.filter((row) => !present.has(row.id)).map((row) => ({ id: row.id, name: row.name, imageUrl: row.image, previousRank: row.rank, spotifyUrl: link(type, row.id) })),
    comparedWith: before.length ? compared!.created_at : null,
  };
}

/** Which of these were on a list of this period saved before then. One question each: whoever is saved every day has more rows of a few of them than one answer holds. */
export async function onOlderList(supabase: SupabaseClient<Database>, userId: string, type: StatsItemType, range: TimeRange, items: Known[], before: string): Promise<Set<string>> {
  const found = await Promise.all(items.map(async (item) => {
    const { data, error } = await supabase.from(`${type}_rankings` as "artist_rankings").select("id, snapshots!inner(time_range)" as "id").eq("user_id", userId).eq("snapshots.time_range" as "id", range).match(sameAs(type, item)).lt("created_at", before).limit(1);
    if (error) console.error("[lists] Could not look up older lists:", error);
    return data?.length ? item.id : null;
  }));
  return new Set(found.filter((id) => id !== null));
}

/** The last list we saved, for when Spotify does not answer. null when there is none, or when that fails too. */
export async function fetchLastSaved(supabase: SupabaseClient<Database>, userId: string, type: StatsItemType, timeRange: TimeRange): Promise<(ChangedList & { at: string }) | null> {
  const { data: snapshots, error } = await supabase.from("snapshots").select("id, created_at").eq("user_id", userId).eq("time_range", timeRange).order("created_at", { ascending: false }).limit(2);
  if (error) console.error("[lists] Could not look up the last saved list:", error);
  for (const { id, created_at } of snapshots ?? []) { // the newest may still be without its ranks
    const { data } = await supabase.from(`${type}_rankings` as "artist_rankings")
      .select(`id:${type}_id, name:${type}_name, image:${type}_image_url, rank${type === "artist" ? "" : ", by:artist_name"}` as "*").eq("snapshot_id", id).order("rank");
    const rows = (data ?? []) as unknown as { id: string; name: string; image: string | null; rank: number; by?: string }[];
    if (rows.length) return { at: created_at, comparedWith: null, left: [], items: rows.map((row) => ({ id: row.id, name: row.name, by: row.by ?? null, imageUrl: row.image, spotifyUrl: link(type, row.id), explicit: false, rank: row.rank, previousRank: null, movement: null })) };
  }
  return null;
}
