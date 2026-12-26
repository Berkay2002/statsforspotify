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

const MOST = 40; // thousandths of the drawing: any further and the corner of a bend on a phone has no room to be round
/**
 * How far the bend of each shared band is moved to the right, or to the left below zero, in thousandths of a phone's drawing. Bands that go the
 * same way beside each other would lie on top of each other where they are steep: the more lanes they both go through, the further apart they bend.
 * It follows from the places alone, never from the day somebody came from.
 */
export function bendsOf(places: [number, number][], depth: number): number[] {
  const bends = places.map(() => 0);
  const pairs = places.flatMap((a, i) => places.flatMap((b, j): [number, number, number][] => {
    const up = a[1] < a[0];
    if (a[0] === a[1] || b[0] === b[1] || up !== b[1] < b[0] || a[0] >= b[0] || a[1] >= b[1]) return []; // a is above b at both sides
    const both = Math.min(Math.max(...a), Math.max(...b)) - Math.max(Math.min(...a), Math.min(...b));
    return both > 0 ? [[up ? i : j, up ? j : i, Math.min(2 * MOST, (270 * both) / depth)]] : [];
  }));
  // Every pair moves apart by a part of what it lacks, again and again, until all have their room or lack equally much
  for (let round = 0; round < 60; round++) for (const [left, right, apart] of pairs) {
    const lacks = Math.max(0, apart - bends[right] + bends[left]) / 6;
    [bends[left], bends[right]] = [Math.max(-MOST, bends[left] - lacks), Math.min(MOST, bends[right] + lacks)];
  }
  return bends.map(Math.round);
}

/** The corners of the first half of the bend of `drop`, all in thousandths of the drawing: x from its left edge, y from where the band comes from. */
function bendOf(drop: number, depth: number, bend: number): [number, number][] {
  // Its middle is straight, and shorter for what goes far, so that the corners before it are round on a phone too: the higher the lanes, the rounder
  const far = Math.abs(drop), straight = Math.max(45, 5 * depth, 85 - (0.6 * far) / depth), rise = Math.min(0.4, (75 + 200 / depth) / far), middle = 500 + bend;
  return [[348 + bend / 2, 0], [middle - straight, 0], [middle - straight + 2 * straight * rise, rise * drop], [middle, drop / 2]];
}

/**
 * The middle of a band from their place at the left to yours at the right, in a picture 1000 by 1000. On one side only it stops there.
 * Places are lanes from the top, also between two of them. The stroke is the band (friends.css): so it has one breadth however wide the picture is.
 */
export function throughPath(left: number | null, right: number | null, depth: number, bend = 0): string {
  const round = (x: number) => Math.round(x * 10) / 10, at = (lane: number) => (1000 * (lane + 0.5)) / depth;
  if (left === null || right === null) return left === null ? `M1010 ${round(at(right!))}H602` : `M-10 ${round(at(left))}H398`;
  const from = at(left), to = at(right), [start, ...half] = bendOf(to - from, depth, bend), point = ([x, y]: [number, number]) => `${round(x)} ${round(from + y)}`;
  const back = bendOf(to - from, depth, -bend).toReversed().slice(1).map(([x, y]): [number, number] => [1000 - x, to - from - y]); // the same, turned round
  return `M-10 ${round(from)}H${round(start[0])}C${half.map(point).join(" ")} ${back.map(point).join(" ")}H1010`;
}

/** A computer's lanes are low for their length, so that a fifth of the way keeps two bands as far apart there. */
export const WIDE = 0.2;
// The lowest and the highest lanes on a phone, and the highest on a computer, in thousandths of the drawing's breadth
const LOW = 57, highOf = (depth: number) => Math.min(330, 1400 / depth), wideOf = (depth: number) => Math.min(170, 600 / depth);
const reached = new Map<string, number[]>(); // worked out once for each way, not for every day that is dragged past

/**
 * How far, in thousandths of the drawing, a band that goes `way` lanes comes into the words of the lane `over` lanes from where it begins, or leaves
 * its own (0): with a phone's lowest lanes, with its highest and with a computer's.
 */
function reachOf(over: number, way: number, depth: number, bend: number): number[] {
  const key = `${over} ${way} ${depth} ${bend}`, known = reached.get(key);
  if (known) return known;
  const reach = [[LOW, bend], [highOf(depth), bend], [wideOf(depth), bend * WIDE]].map(([height, bend]) => {
    const drop = (1000 * way) / depth, tall = (height * depth) / 1000, first = bendOf(drop, depth, bend), last = bendOf(drop, depth, -bend);
    let least = 387.5;
    for (let i = 1; i <= 80; i++) {
      const [a, b, c, d] = i <= 40 ? first : last, t = (i <= 40 ? i : 80 - i) / 40, u = 1 - t;
      const [x, y] = [0, 1].map((n) => u ** 3 * a[n] + 3 * u * u * t * b[n] + 3 * u * t * t * c[n] + t ** 3 * d[n]);
      const [run, fall] = [0, 1].map((n) => (u * u * (b[n] - a[n]) + 2 * u * t * (c[n] - b[n]) + t * t * (d[n] - c[n])) * (n ? tall : 1)), long = Math.hypot(run, fall);
      // Half a breadth beside the middle: the edge that comes first to another lane, and in its own the one that leaves first. No letter stands nearer to it than a tenth of a lane
      const side = over ? 1 : -1, edge = (i <= 40 ? x : 1000 - x) - (side * height * fall) / long / 2, below = ((i <= 40 ? y : drop - y) * depth) / 1000 + (side * run) / long / 2;
      if (below >= over - 0.5 + (over ? 0.08 : 0.1)) least = Math.min(least, edge);
    }
    return 387.5 - least;
  });
  reached.set(key, reach);
  return reach;
}

/**
 * How much of the end of a lane the bends of its own band and of those on top of it take: on a phone so many thousandths of the drawing, and so much
 * of the height of a lane, for the higher the lanes, the further a band reaches; and on a computer. `bands` are the places of those that run through,
 * first the one on this lane's side, and how far their bend is moved away from it.
 */
export function clearOf(lane: number, bands: [number, number, number][], depth: number): { "--clear": number; "--clear-lane": number; "--clear-wide": number } {
  let [low, high, wide] = [0, 0, 0];
  for (const [here, there, bend] of bands) {
    const way = Math.abs(there - here), over = there > here ? lane - here : here - lane;
    if (!way || over < 0 || over > way) continue; // it bends away from this lane, or never comes to it
    const reach = reachOf(over, way, depth, bend);
    [low, high, wide] = [low, high, wide].map((most, i) => Math.max(most, reach[i]));
  }
  const byLane = (high - low) / (highOf(depth) - LOW);
  return { "--clear": Math.ceil(low - LOW * byLane), "--clear-lane": Math.ceil(byLane * 1000) / 1000, "--clear-wide": Math.ceil(wide) };
}
