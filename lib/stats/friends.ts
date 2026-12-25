import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type { TimeRange } from "@/lib/spotify/types";
import { crosses, type Lane } from "./bands";

export type Kind = "artist" | "track";
/** "asked": you asked them. "asks": they asked you. */
export type Relation = "none" | "friends" | "asked" | "asks";
export interface SavedItem { id: string; name: string; by: string | null; imageUrl: string | null; rank: number }
export interface SavedList { items: SavedItem[]; savedAt: string | null }

type Friendship = { user_id: string; friend_id: string; status: string };

export function relationOf(viewerId: string, friendships: Friendship[], otherId: string): Relation {
  const between = friendships.filter((row) => (row.user_id === viewerId && row.friend_id === otherId) || (row.user_id === otherId && row.friend_id === viewerId));
  if (between.some(({ status }) => status === "accepted")) return "friends";
  const pending = between.filter(({ status }) => status === "pending");
  return pending.some((row) => row.user_id === otherId) ? "asks" : pending.length ? "asked" : "none";
}

/** Whether the lists may be shown at all. The database checks the same again for every row it hands out. */
export const maySee = (visibility: string, relation: Relation) => visibility === "public" || (visibility === "followers" && relation === "friends");

/** "Noah Berg #1930" as a pattern for the name, in which every sign counts as itself, and the start of the number. */
export function parseSearch(text: string): { name: string; number: string } {
  const [name, number = ""] = text.trim().split(/\s*#(?=\d{0,4}$)/);
  return { name: name.replace(/[\\%_]/g, "\\$&").replaceAll("*", "_"), number }; // PostgREST reads * as %
}

/** The newest saved list of each person, down to `depth`. Whoever the database keeps from the viewer is missing from the answer. */
export async function latestLists(supabase: SupabaseClient<Database>, userIds: string[], kind: Kind, range: TimeRange, depth = 50): Promise<Map<string, SavedList>> {
  // shortcut: one small question per person, fine for the handful of friends a Personal app can have. A database function when that grows.
  const newest = (await Promise.all(userIds.map(async (userId) => {
    const { data, error } = await supabase.from("snapshots").select("id, user_id, created_at")
      .eq("user_id", userId).eq("time_range", range).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw error;
    return data;
  }))).filter((snapshot) => snapshot !== null);
  if (!newest.length) return new Map();
  const { data, error } = await supabase.from(`${kind}_rankings` as "artist_rankings")
    .select(`snapshot_id, rank, id:${kind}_id, name:${kind}_name, imageUrl:${kind}_image_url${kind === "track" ? ", by:artist_name" : ""}` as "*")
    .in("snapshot_id", newest.map(({ id }) => id)).lte("rank", depth).order("rank");
  if (error) throw error;
  const rows = data as unknown as (Omit<SavedItem, "by"> & { snapshot_id: string; by?: string })[];
  return new Map(newest.map((snapshot) => [snapshot.user_id, {
    savedAt: snapshot.created_at,
    items: rows.filter((row) => row.snapshot_id === snapshot.id).map(({ id, name, by, imageUrl, rank }) => ({ id, name, by: by ?? null, imageUrl, rank })),
  }]));
}

/** The artists of somebody who shows their lists to everyone. The ranking tables only open for friends; this function in the database also knows "public". */
export async function publicArtists(supabase: SupabaseClient<Database>, userId: string, range: TimeRange): Promise<SavedList> {
  const { data, error } = await supabase.rpc("get_three_versions_of_you", { p_target_user_id: userId, p_limit: 50 });
  if (error) throw error;
  const { artists } = data as unknown as { artists: Record<TimeRange, { id: string; name: string; image_url: string | null; rank: number }[]> };
  return { savedAt: null, items: artists[range].map(({ id, name, image_url, rank }) => ({ id, name, by: null, imageUrl: image_url, rank })) };
}

export interface Shared { id: string; places: [number, number] }

/** What stands on both lists, the best places first. */
export function sharedOf(theirs: SavedItem[], yours: SavedItem[]): Shared[] {
  const mine = new Map(yours.map(({ id, rank }) => [id, rank]));
  return theirs.flatMap(({ id, rank }) => (mine.has(id) ? [{ id, places: [rank, mine.get(id)!] satisfies [number, number] }] : []))
    .sort((a, b) => a.places[0] + a.places[1] - b.places[0] - b.places[1]);
}

/** Ink for what is shared, the best first. An ink comes back only on bands that don't cross or touch; a band without a free ink is unprinted. Inks 2 and 3 mix to a dull colour, so they cross only when no other is free. */
export function shareInks(shared: Shared[]): Map<string, number> {
  const inks = new Map<string, number>();
  for (const { id, places } of shared) {
    const others = shared.filter((other) => inks.has(other.id)).map((other) => ({
      ink: inks.get(other.id)!, crossed: crosses(places, other.places, 1), near: places.some((place, side) => Math.abs(place - other.places[side]) < 2),
    }));
    const used = (ink: number) => others.filter((other) => other.ink === ink);
    const free = [1, 2, 3, 4].filter((ink) => !used(ink).some((other) => other.crossed || other.near)).sort((a, b) => used(a).length - used(b).length);
    const ink = free.find((ink) => (ink !== 2 && ink !== 3) || !used(5 - ink).some((other) => other.crossed)) ?? free[0];
    if (ink) inks.set(id, ink);
  }
  return inks;
}

/**
 * A band from their place at the left to yours at the right, in a picture 1000 by 1000 whose bend is in the middle. With one place it
 * stops on its own side. The two edges of a steep band bend a little apart, so that it stays broad on its way up or down.
 */
export function throughPath([left, right]: [number?, number?], lanes: Lane[], bend = 225): string {
  const at = (rank: number) => { const { top, height } = lanes[rank - 1]; return [top, top + height - 0.004].map((y) => Math.round(y * 1000)); };
  const from = 500 - bend / 2, to = 500 + bend / 2;
  if (!left || !right) {
    const [top, bottom] = at((left ?? right)!), [a, b] = left ? [-5, from + 12] : [to - 12, 1005];
    return `M${a} ${top}H${b}V${bottom}H${a}Z`;
  }
  const [a, b] = at(left), [c, d] = at(right), apart = Math.max(-1, Math.min(1, (c - a) / 350)) * bend * 0.2;
  return `M-5 ${a}H${from + apart}C${500 + apart} ${a} ${500 + apart} ${c} ${to + apart} ${c}H1005V${d}H${to - apart}C${500 - apart} ${d} ${500 - apart} ${b} ${from - apart} ${b}H-5Z`;
}
