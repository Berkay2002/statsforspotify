import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type { TimeRange } from "@/lib/spotify/types";
import { underOneId } from "./timeline";

export type Kind = "artist" | "track";
/** "asked": you asked them. "asks": they asked you. */
export type Relation = "none" | "friends" | "asked" | "asks";
export interface SavedList { at: string; items: SavedItem[] }
export interface SavedItem { id: string; name: string; by: string | null; artistId: string | null; imageUrl: string | null; rank: number }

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

/** The newest saved list of each person. Whoever the database keeps from the viewer is missing from the answer. A song that two of them have from different releases has the id of the first. */
export async function latestLists(supabase: SupabaseClient<Database>, userIds: string[], kind: Kind, range: TimeRange): Promise<Map<string, SavedList>> {
  // shortcut: one small question per person, fine for the handful of friends a Personal app can have. A database function when that grows.
  const lists = (await Promise.all(userIds.map(async (userId) => {
    const { data, error } = await supabase.from("snapshots")
      .select(`at:created_at, items:${kind}_rankings(rank, id:${kind}_id, name:${kind}_name, imageUrl:${kind}_image_url${kind === "track" ? ", by:artist_name, artistId:artist_id" : ""})` as "id")
      .eq("user_id", userId).eq("time_range", range).order("rank", { referencedTable: "items" }).order("created_at", { ascending: false }).limit(2);
    if (error) throw error;
    // A list is saved just before its places are. Until they are there, the one before it is the newest.
    const list = (data as unknown as { at: string; items: (Omit<SavedItem, "by" | "artistId"> & { by?: string; artistId?: string })[] }[]).find(({ items }) => items.length);
    return list ? [{ userId, at: list.at, items: list.items.map((item) => ({ ...item, by: item.by ?? null, artistId: item.artistId ?? null })) }] : [];
  }))).flat();
  const named = underOneId(kind, lists.map(({ items }) => items));
  return new Map(lists.map(({ userId, at }, i) => [userId, { at, items: named[i] }]));
}

export interface Shared { id: string; places: [number, number] }

/** What stands on both lists, given from the first place down, the best places first. */
export function sharedOf(theirs: string[], yours: string[]): Shared[] {
  const mine = new Map(yours.map((id, i) => [id, i + 1]));
  return theirs.flatMap((id, i) => (mine.has(id) ? [{ id, places: [i + 1, mine.get(id)!] satisfies [number, number] }] : []))
    .sort((a, b) => a.places[0] + a.places[1] - b.places[0] - b.places[1]);
}

/**
 * Ink for what is shared, the best first. An ink comes back only on bands that don't cross or touch; a band without a free ink is unprinted.
 * Whoever had an ink before keeps it when that is still possible.
 */
export function shareInks(shared: Shared[], before: ReadonlyMap<string, number> = new Map()): Map<string, number> {
  const inks = new Map<string, number>();
  for (const { id, places } of [...shared.filter((one) => before.has(one.id)), ...shared.filter((one) => !before.has(one.id))]) {
    const others = shared.filter((other) => inks.has(other.id)).map((other) => ({
      ink: inks.get(other.id)!, near: (places[0] - other.places[0]) * (places[1] - other.places[1]) < 0 || places.some((place, side) => Math.abs(place - other.places[side]) < 2),
    }));
    const used = (ink: number) => others.filter((other) => other.ink === ink);
    const free = [1, 2, 3, 4].filter((ink) => !used(ink).some(({ near }) => near)).sort((a, b) => used(a).length - used(b).length);
    const ink = free.find((ink) => ink === before.get(id)) ?? free[0];
    if (ink) inks.set(id, ink);
  }
  return inks;
}

/**
 * A band from their place at the left to yours at the right, in a picture 1000 by 1000 whose bend is in the middle. On one side only it stops there.
 * Places are lanes from the top, also between two of them. It is always one shape, and lanes lie edge to edge: the space between them is their stroke.
 * The two edges of a steep band bend a little apart, so that it stays broad on its way up or down.
 */
export function throughPath(left: number | null, right: number | null, depth: number, bend = 225): string {
  const round = (x: number) => Math.round(x * 10) / 10, at = (lane: number) => round((1000 * lane) / depth), from = 500 - bend / 2, to = 500 + bend / 2;
  if (left === null || right === null) {
    const lane = (left ?? right)!, [edge, end] = left === null ? [1010, to - 12] : [-10, from + 12];
    return `M${edge} ${at(lane)}H${end}V${at(lane + 1)}H${edge}Z`;
  }
  const apart = Math.max(-1, Math.min(1, (1000 * (right - left)) / depth / 350)) * bend * 0.2, [a, b, c, d] = [left, left + 1, right, right + 1].map(at);
  const x = (place: number, off: number) => round(place + off);
  return `M-10 ${a}H${x(from, apart)}C${x(500, apart)} ${a} ${x(500, apart)} ${c} ${x(to, apart)} ${c}H1010V${d}H${x(to, -apart)}C${x(500, -apart)} ${d} ${x(500, -apart)} ${b} ${x(from, -apart)} ${b}H-10Z`;
}
