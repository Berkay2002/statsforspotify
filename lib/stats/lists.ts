import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { createClient } from "@/lib/supabase/server";
import { getTopArtists, getTopTracks, getTopAlbums } from "@/lib/spotify/api";
import { fetchComparisonSnapshots } from "@/lib/spotify/helpers";
import type { TimeRange } from "@/lib/spotify/types";
import { movementOf, type Movement } from "./changes";
import type { StatsItemType } from "./navigation";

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
  /** On the last visit's list but not on this one, best first. */
  left: { id: string; name: string; imageUrl: string | null; previousRank: number; spotifyUrl: string }[];
  /** When the compared list was saved, or null on a first visit. */
  comparedWith: string | null;
}

const link = (type: StatsItemType, id: string) => `https://open.spotify.com/${type}/${id}`;

/** The signed-in user's list right now, and what has changed on it since the last visit. */
export async function fetchChangedList(type: StatsItemType, timeRange: TimeRange): Promise<ChangedList> {
  const now = type === "artist" ? await getTopArtists(timeRange) : type === "track" ? await getTopTracks(timeRange) : await getTopAlbums(timeRange);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const compared = user ? (await fetchComparisonSnapshots(supabase, user.id))[timeRange] : undefined;

  const table = `${type}_rankings` as "artist_rankings"; // the three views differ only in the prefix of their columns
  type Row = { id: string; name: string; image: string | null; rank: number };
  let before: Row[] = [];
  if (compared) {
    const { data, error } = await supabase.from(table)
      .select(`id:${type}_id, name:${type}_name, image:${type}_image_url, rank` as "*").eq("snapshot_id", compared.id).order("rank");
    if (error) throw error;
    before = data as unknown as Row[];
  }
  const previousRank = new Map(before.map((row) => [row.id, row.rank]));

  // "New" is a big word: an item that was on an older list is back, not new.
  const unseen = before.length ? now.filter((item) => !previousRank.has(item.id)).map((item) => item.id) : [];
  let earlier = new Set<string>();
  if (user && compared && unseen.length) {
    const { data, error } = await supabase.from(table).select(`id:${type}_id` as "*")
      .eq("user_id", user.id).in(`${type}_id` as "artist_id", unseen).lt("created_at", compared.created_at).limit(1000);
    if (error) console.error("[lists] Could not look up older lists:", error);
    earlier = new Set(((data ?? []) as unknown as { id: string }[]).map((row) => row.id));
  }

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

/** The last list we saved, for when Spotify does not answer. null when there is none, or when that fails too. */
export async function fetchLastSaved(supabase: SupabaseClient<Database>, userId: string, type: "artist" | "track", timeRange: TimeRange): Promise<(ChangedList & { at: string }) | null> {
  const { data: snapshots, error } = await supabase.from("snapshots").select("id, created_at").eq("user_id", userId).eq("time_range", timeRange).order("created_at", { ascending: false }).limit(2);
  if (error) console.error("[lists] Could not look up the last saved list:", error);
  for (const { id, created_at } of snapshots ?? []) { // the newest may still be without its ranks
    const { data } = await supabase.from(`${type}_rankings` as "artist_rankings")
      .select(`id:${type}_id, name:${type}_name, image:${type}_image_url, rank${type === "track" ? ", by:artist_name" : ""}` as "*").eq("snapshot_id", id).order("rank");
    const rows = (data ?? []) as unknown as { id: string; name: string; image: string | null; rank: number; by?: string }[];
    if (rows.length) return { at: created_at, comparedWith: null, left: [], items: rows.map((row) => ({ id: row.id, name: row.name, by: row.by ?? null, imageUrl: row.image, spotifyUrl: link(type, row.id), explicit: false, rank: row.rank, previousRank: null, movement: null })) };
  }
  return null;
}

/** The latest saved list, for when Spotify does not answer. Null when nothing is saved. */
export async function fetchSavedList(type: StatsItemType, timeRange: TimeRange): Promise<{ items: ListItem[]; savedAt: string } | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: saved, error } = await supabase.from("snapshots").select("id, created_at")
    .eq("user_id", user.id).eq("time_range", timeRange).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  if (!saved) return null;
  const { data, error: rowsError } = await supabase.from(`${type}_rankings` as "track_rankings")
    .select(`id:${type}_id, name:${type}_name, imageUrl:${type}_image_url, rank${type === "artist" ? "" : ", by:artist_name"}` as "*").eq("snapshot_id", saved.id).order("rank");
  if (rowsError) throw rowsError;
  const rows = (data ?? []) as unknown as { id: string; name: string; imageUrl: string | null; rank: number; by?: string }[];
  return { savedAt: saved.created_at, items: rows.map((row) => ({ ...row, by: row.by ?? null, spotifyUrl: link(type, row.id), explicit: false, previousRank: null, movement: null })) };
}
