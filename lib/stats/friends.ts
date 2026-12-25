import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type { TimeRange } from "@/lib/spotify/types";
import { withIdsOf } from "./timeline";

export type Kind = "artist" | "track";
/** "asked": you asked them. "asks": they asked you. */
export type Relation = "none" | "friends" | "asked" | "asks";
export interface SavedList { at: string; items: SavedItem[] }
export interface SavedItem { id: string; name: string; by: string | null; imageUrl: string | null; rank: number }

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

/** The newest saved list of each person, down to `depth`. Whoever the database keeps from the viewer is missing from the answer. A song that two of them have from different releases has the id of the first. */
export async function latestLists(supabase: SupabaseClient<Database>, userIds: string[], kind: Kind, range: TimeRange, depth = 50): Promise<Map<string, SavedList>> {
  // shortcut: one small question per person, fine for the handful of friends a Personal app can have. A database function when that grows.
  const lists = await Promise.all(userIds.map(async (userId) => {
    const { data, error } = await supabase.from("snapshots")
      .select(`at:created_at, items:${kind}_rankings(rank, id:${kind}_id, name:${kind}_name, imageUrl:${kind}_image_url${kind === "track" ? ", by:artist_name" : ""})` as "id")
      .eq("user_id", userId).eq("time_range", range).lte("items.rank", depth).order("rank", { referencedTable: "items" }).order("created_at", { ascending: false }).limit(2);
    if (error) throw error;
    // A list is saved just before its places are. Until they are there, the one before it is the newest.
    const list = (data as unknown as { at: string; items: (Omit<SavedItem, "by"> & { by?: string })[] }[]).find(({ items }) => items.length);
    return list ? [[userId, { at: list.at, items: list.items.map((item) => ({ ...item, by: item.by ?? null })) }] as const] : [];
  }));
  const all = new Map<string, SavedItem>();
  return new Map(lists.flat().map(([userId, { at, items }]) => {
    const mine = withIdsOf(kind, items, [...all.values()]);
    for (const item of mine) if (!all.has(item.id)) all.set(item.id, item);
    return [userId, { at, items: mine }];
  }));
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

/** Where a band is right now: how many lanes from the top on each side, also between two of them, and from 0 to 1 how far its two halves have met in the middle. */
export interface Drawn { left: number | null; right: number | null; joined: number }

type Dot = [number, number];
/** The first part of a curve, up to `t`, without its first point. */
function partOf([a, b, c, d]: Dot[], t: number): string {
  const mix = ([x0, y0]: Dot, [x1, y1]: Dot): Dot => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
  const ab = mix(a, b), bc = mix(b, c), abc = mix(ab, bc);
  return [ab, abc, mix(abc, mix(bc, mix(c, d)))].map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`).join(" ");
}

/**
 * A band from their place at the left to yours at the right, in a picture 1000 by 1000 whose bend is in the middle. On one side only it stops there.
 * The two edges of a steep band bend a little apart, so that it stays broad on its way up or down.
 */
export function throughPath({ left, right, joined }: Drawn, depth: number, bend = 225): string {
  const edges = (lane: number): Dot => [(1000 * lane) / depth, (1000 * (lane + 1)) / depth - 4], round = Math.round;
  const met = left === null || right === null ? 0 : joined, open = 12 * (1 - met), from = 500 - bend / 2 + open, to = 500 + bend / 2 - open;
  const [a, b] = edges(left ?? right!), [c, d] = edges(right ?? left!), apart = Math.max(-1, Math.min(1, (c - a) / 350)) * bend * 0.2 * met;
  const curve = (y0: number, y1: number, x: number): Dot[] => [[from + x, y0], [500 + x, y0], [500 + x, y1], [to + x, y1]];
  const upper = curve(a, c, apart), lower = curve(b, d, -apart), [upperBack, lowerBack] = [upper.toReversed(), lower.toReversed()];
  if (met >= 1) return `M-5 ${round(a)}H${round(upper[0][0])}C${partOf(upper, 1)}H1005V${round(d)}H${round(lowerBack[0][0])}C${partOf(lowerBack, 1)}H-5Z`;
  const half = (edge: number, [above, below]: [Dot[], Dot[]]) => {
    if (!met) return `M${edge} ${round(above[0][1])}H${round(above[0][0])}V${round(below[0][1])}H${edge}Z`;
    // Out along the upper edge as far as the halves have come, down, and back along the lower one
    const back = partOf(below, met / 2).split(" "), points = [2, 1, 0].map((n) => back.slice(n * 2, n * 2 + 2).join(" "));
    return `M${edge} ${round(above[0][1])}H${round(above[0][0])}C${partOf(above, met / 2)}L${points[0]}C${points[1]} ${points[2]} ${round(below[0][0])} ${round(below[0][1])}H${edge}Z`;
  };
  return (left === null ? "" : half(-5, [upper, lower])) + (right === null ? "" : half(1005, [upperBack, lowerBack]));
}
