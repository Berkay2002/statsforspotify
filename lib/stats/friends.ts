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

/** An ink each for the four best that are shared, so that no ink stands for two; the others are unprinted. Whoever had an ink before keeps it. */
export function shareInks(shared: Shared[], before: ReadonlyMap<string, number> = new Map()): Map<string, number> {
  const four = shared.slice(0, 4).map(({ id }) => id), kept = four.map((id) => before.get(id)), free = [1, 2, 3, 4].filter((ink) => !kept.includes(ink));
  return new Map(four.map((id, i) => [id, kept[i] ?? free.shift()!]));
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

/**
 * How much of the end of a lane, in the units of throughPath, the bends of the bands on top of it take. `bands` are the places of those that run
 * through: first the one on this lane's side, then the one on the other.
 */
export function clearOf(lane: number, bands: [number, number][], depth: number, bend = 225): number {
  const PAD = 0.05; // of a lane: no letter stands nearer to its edge
  let clear = 0;
  for (const [here, there] of bands) {
    // How far along its way over the lanes the band is when its edge comes to the words
    const way = here < lane ? (lane + PAD - here - 1) / (there - here) : here > lane ? (here - lane - 1 + PAD) / (here - there) : 1;
    if (way <= 0 || way >= 1) continue;
    let [t, step] = [0.5, 0.25];
    for (let i = 0; i < 12; i++, step /= 2) t += t * t * (3 - 2 * t) < way ? step : -step;
    const apart = Math.min(1, (1000 * Math.abs(there - here)) / depth / 350) * bend * 0.2;
    clear = Math.max(clear, apart - (bend / 2) * (t ** 3 - (1 - t) ** 3 + 1));
  }
  return Math.ceil(clear);
}
