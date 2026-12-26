import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type { TimeRange } from "@/lib/spotify/types";
import { day } from "./bands";
import type { Kind, SavedItem } from "./friends";
import type { Point } from "./history";
import { alone, everyPage, isRelease, onOlderList, otherReleases, ranksOf, underOneId, type Known } from "./timeline";

type Client = SupabaseClient<Database>;

/** One saved list: when, and who stands on its first places, best first. */
export interface SavedTen { id: string; at: string; ids: string[] }
/** Two people's top tens on many days, small enough to send whole: every name once, and per day two rows of numbers into `names`, best first. */
export interface Days { names: { id: string; name: string; by: string | null; artistId?: string | null; /** Only where one person's lists stand alone. */ imageUrl?: string | null }[]; days: DayLists[]; /** When the newest list of each was saved. */ newest: [string | null, string | null] }
export interface DayLists { day: string; left: number[]; right: number[] }

const TEN = 10, WEEK = 7, PAUSE = 21; // days; after a pause a band is drawn as a guess (drawHistory)
export const dayOf = (iso: string) => iso.slice(0, 10);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(dayOf(to)) - Date.parse(dayOf(from))) / 86_400_000);

/**
 * Everybody's top tens on every day, oldest first. The tens hang on their list, so that a whole year is one answer and not ten times as many rows.
 * Whoever the database keeps from the viewer has no lists here.
 */
async function topTens(supabase: Client, userId: string, kind: Kind, range: TimeRange): Promise<SavedTen[]> {
  const lists = await everyPage((from, to) => supabase.from("snapshots").select(`id, created_at, ten:${kind}_rankings(id:${kind}_id)` as "id, created_at")
    .eq("user_id", userId).eq("time_range", range).lte("ten.rank", TEN).order("rank", { referencedTable: "ten" }).order("created_at").range(from, to));
  return (lists as { id: string; created_at: string; ten?: { id: string }[] }[]).filter(({ ten }) => ten!.length) // a list is saved just before its places are
    .map(({ id, created_at, ten }) => ({ id, at: created_at, ids: ten!.map(({ id }) => id) }));
}

/** What the names are called: each is read once, from the newest list it stands on. */
async function namesOf(supabase: Client, kind: Kind, lists: SavedTen[], ids: string[], pictures: boolean): Promise<Days["names"]> {
  const on = new Map(lists.flatMap((list) => list.ids.map((id) => [id, list.id] as const))), from = [...new Set(ids.map((id) => on.get(id)!))];
  const parts = await Promise.all(Array.from({ length: Math.ceil(from.length / 50) }, async (_, i) => { // fifty tens stay under the 1000 rows of one answer
    const { data, error } = await supabase.from(`${kind}_rankings` as "artist_rankings")
      .select(`id:${kind}_id, name:${kind}_name${kind === "track" ? ", by:artist_name, artistId:artist_id" : ""}${pictures ? `, imageUrl:${kind}_image_url` : ""}` as "*").in("snapshot_id", from.slice(i * 50, i * 50 + 50)).lte("rank", TEN);
    if (error) throw error;
    return data as unknown as { id: string; name: string; by?: string; artistId?: string; imageUrl?: string | null }[];
  }));
  const named = new Map(parts.flat().map((row) => [row.id, row]));
  return ids.map((id) => ({ id, name: named.get(id)?.name ?? "", by: named.get(id)?.by ?? null, ...(kind === "track" && { artistId: named.get(id)?.artistId }), ...(pictures && { imageUrl: named.get(id)?.imageUrl }) }));
}

/** The days on which both have a saved list, oldest first, and last the newest list of each. With only one person's lists it is that person's days. */
export function sharedDays(left: SavedTen[], right: SavedTen[]): { day: string; left: string[]; right: string[] }[] {
  if (!left.length || !right.length) return [...left.map(({ at, ids }) => ({ day: dayOf(at), left: ids, right: [] })), ...right.map(({ at, ids }) => ({ day: dayOf(at), left: [], right: ids }))];
  const other = new Map(right.map(({ at, ids }) => [dayOf(at), ids]));
  const days = left.flatMap(({ at, ids }) => (other.has(dayOf(at)) ? [{ day: dayOf(at), left: ids, right: other.get(dayOf(at))! }] : []));
  const [a, b] = [left.at(-1)!, right.at(-1)!], now = dayOf(a.at > b.at ? a.at : b.at);
  return days.at(-1)?.day === now ? days : [...days, { day: now, left: a.ids, right: b.ids }];
}

export async function fetchDays(supabase: Client, leftId: string, rightId: string | null, kind: Kind, range: TimeRange): Promise<Days> {
  const [left, right] = await Promise.all([topTens(supabase, leftId, kind, range), rightId ? topTens(supabase, rightId, kind, range) : []]);
  const ids = [...new Set(sharedDays(left, right).flatMap((one) => [...one.left, ...one.right]))], at = new Map(ids.map((id, i) => [id, i])), names = await namesOf(supabase, kind, [...left, ...right], ids, !right.length);
  const more = kind === "track" ? names.filter((one) => names.some((other) => isRelease(one, other))) : [];
  const days = more.length ? sharedDays(...oneIdEach(more, left, right, await belowTen(supabase, [leftId, rightId ?? leftId], range, more))) : sharedDays(left, right);
  return { names, newest: [left.at(-1)?.at ?? null, right.at(-1)?.at ?? null], days: days.map((one) => ({ day: one.day, left: one.left.map((id) => at.get(id)!), right: one.right.map((id) => at.get(id)!) })) };
}

type Below = { list: string; id: string };
/** Where these songs stand below the top tens. Asked for only when some of them are releases of one another. */
const belowTen = async (supabase: Client, userIds: string[], range: TimeRange, songs: Known[]) => (await everyPage((from, to) => supabase.from("track_rankings").select("list:snapshot_id, id:track_id, snapshots!inner(time_range)")
  .in("user_id", userIds).eq("snapshots.time_range", range).in("track_id", songs.map(({ id }) => id)).gt("rank", TEN).order("rank").order("id").range(from, to))) as Below[];

/** Songs that are here under more than one id, because they come from different releases, under one id: yours before theirs, so that it is known on your own lists, and the newest first. */
export function oneIdEach(more: Known[], left: SavedTen[], right: SavedTen[], below: Below[]): [SavedTen[], SavedTen[]] {
  const known = new Map(more.map((one) => [one.id, one])), lists = [...right.toReversed(), ...left.toReversed()];
  const songs = lists.map((list) => [...list.ids, ...below.filter((one) => one.list === list.id).map(({ id }) => id)].flatMap((id) => known.get(id) ?? [])), named = underOneId("track", songs);
  const under = new Map(lists.map((list, i) => [list, { ...list, ids: list.ids.map((id) => named[i][songs[i].findIndex((one) => one.id === id)]?.id ?? id) }]));
  return [left.map((list) => under.get(list)!), right.map((list) => under.get(list)!)];
}

export const inCommon = ({ left, right }: DayLists) => left.filter((name) => right.includes(name)).length;
/** "2 of 10": of the shorter list, for more than that can't be shared. */
export const commonOf = (day: DayLists) => `${inCommon(day)} of ${Math.min(day.left.length, day.right.length)}`;

/** The day with the most names in both top tens, the latest of them when there are several. Null when that is today, or when there never was one. */
export function closestDay(days: DayLists[]): { index: number; count: number } | null {
  const best = days.reduce((most, one, index) => (inCommon(one) >= most.count ? { index, count: inCommon(one) } : most), { index: -1, count: 1 });
  return best.index < 0 || best.index === days.length - 1 ? null : best;
}

/** Which day an address asks for: that day, or the nearest one there is. Without a day, or with nonsense, today. */
export function dayIndex(days: DayLists[], asked: unknown): number {
  const last = days.length - 1, time = typeof asked === "string" && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? Date.parse(asked) : NaN;
  if (Number.isNaN(time)) return last;
  return days.reduce((best, one, i) => (Math.abs(Date.parse(one.day) - time) <= Math.abs(Date.parse(days[best].day) - time) ? i : best), 0);
}

/** What the saved lists prove about who had it first. "theirs" and "yours" are the two people. */
export type First =
  /** `days` is 0 when only the order is certain. */
  | { first: "theirs" | "yours"; days: number }
  | { first: "together" }
  /** Both had it on the first day that both have a list from. */
  | { first: "before"; day: string };

/**
 * Every saved list of both, oldest first. Only the time from which both have lists can say who was first: whoever had it then, while the other
 * had a list without it and never had it before. Nobody knows what stood on a list that was not saved, so a pause can hide the first day:
 * null when the order can't be known, or when one of them never had it.
 */
export function whoFirst(theirs: Point[], yours: Point[]): First | null {
  if (!theirs.length || !yours.length) return null;
  const start = [dayOf(theirs[0].at), dayOf(yours[0].at)].sort()[1];
  const look = (points: Point[]) => {
    const lists = points.map(({ at, rank }) => ({ day: dayOf(at), on: rank !== null })), then = lists.findLastIndex(({ day }) => day <= start);
    const at = lists[then].on ? then : lists.findIndex(({ on }, i) => on && i > then);
    return {
      came: lists[at] && (at === then ? start : lists[at].day), earlier: lists.some(({ day, on }) => on && day < start),
      /** The days before the list it came with, about which nobody knows. */
      gap: at > then ? daysBetween(lists[at - 1].day, lists[at].day) : 0,
      hadNot: (day: string) => at > 0 && lists[at - 1].day >= day,
      /** Lists all the time from one day to another, without a pause. */
      knows: (from: string, to: string) => lists.every(({ day }, i) => !i || day <= from || lists[i - 1].day >= to || daysBetween(lists[i - 1].day, day) <= PAUSE),
    };
  };
  const [a, b] = [look(theirs), look(yours)];
  if (!a.came || !b.came || !a.knows(start, start) || !b.knows(start, start)) return null;
  if (a.came === start && b.came === start) return { first: "before", day: start };
  const [first, second, name] = a.came <= b.came ? [a, b, "theirs" as const] : [b, a, "yours" as const], days = daysBetween(first.came!, second.came!);
  if (second.earlier) return null;
  const close = Math.min(PAUSE, Math.max(WEEK, days / 4)); // so far off the time between them may be
  const sure = first.gap <= close && second.gap <= close && first.knows(start, first.came!) && second.knows(start, second.came!);
  // Somebody who had it on the first day may have had it long before that
  if (days < WEEK && first.came !== start && !first.earlier && sure) return { first: "together" };
  if (days < Math.max(first.gap, second.gap)) return null; // a lead shorter than the days without a list says little
  return second.knows(start, first.came!) && second.hadNot(first.came!) ? { first: name, days: sure ? days : 0 } : null;
}

/** Of some names, those where the lists of the period prove who had it first. One question per person for every list with its places among these names, and one for other releases of them. */
export async function fetchProven(supabase: Client, leftId: string, rightId: string, kind: Kind, range: TimeRange, some: Known[]): Promise<string[]> {
  const items = [...new Map(some.map((item) => [item.id, item])).values()], people = [leftId, rightId];
  if (!items.length || leftId === rightId) return [];
  const [others, ...both] = await Promise.all([otherReleases(supabase, people, kind, items), ...people.map(async (userId) => {
    const lists = await everyPage((from, to) => supabase.from("snapshots").select(`id, created_at, places:${kind}_rankings(id:${kind}_id)` as "id, created_at")
      .eq("user_id", userId).eq("time_range", range).in(`places.${kind}_id`, items.map(({ id }) => id)).order("created_at").range(from, to));
    return lists as (typeof lists[number] & { places?: { id: string }[] })[];
  })]);
  return items.filter((item) => {
    const releases = others.filter((row) => isRelease(item, row));
    const own = both.map((lists) => new Map(lists.filter(({ places }) => places!.some((one) => one.id === item.id)).map(({ id }) => [id, 1]))); // which place it was does not matter here
    const [left, right] = both.map((lists, i): Point[] => {
      const { ranks } = ranksOf(lists.map(({ id }) => id), { own: own[i], others: releases }, [...own[1 - i].keys()].at(-1));
      return lists.map(({ id, created_at }) => ({ at: created_at, rank: ranks.get(id) ?? null }));
    });
    return whoFirst(left, right);
  }).map(({ id }) => id);
}

/** "3 months", "2 weeks". Null when it is less than a week. */
export function span(days: number): string | null {
  const months = Math.round(days / 30.44), [count, word] = days < WEEK ? [0, ""] : days < 28 ? [Math.round(days / 7), "week"] : months < 24 ? [Math.max(1, months), "month"] : [Math.round(days / 365.25), "year"];
  return count ? `${count}\u00a0${word}${count === 1 ? "" : "s"}` : null;
}

/** The headline. `yours` is null for the viewer, or the first name of the friend who stands in the viewer's place. */
export function firstText(what: First, name: string, theirs: string, yours: string | null): string {
  const both = yours ? `${theirs} and ${yours} both` : "You both";
  if (what.first === "before") return `${both} had ${name} by ${day(what.day)}`;
  if (what.first === "together") return `${both} got ${name} the same week`;
  const [who, whom] = what.first === "theirs" ? [theirs, yours ?? "you"] : [yours ?? "You", theirs];
  return `${who} had ${name} ${[span(what.days), "before", whom].filter(Boolean).join(" ")}`;
}

/** The same months for both: from the first day both have a list from until today. What a person had on that first day stands there from the start. */
export function sameMonths(theirs: Point[], yours: Point[]): [Point[], Point[]] {
  const start = [theirs[0].at, yours[0].at].sort()[1], end = [theirs.at(-1)!.at, yours.at(-1)!.at].sort()[1];
  const cut = (points: Point[]) => {
    const before = points.findLast(({ at }) => at <= start || dayOf(at) === dayOf(start))!, inside = points.filter(({ at }) => at > before.at && at > start);
    const whole = [{ at: start, rank: before.rank }, ...inside];
    const last = whole.at(-1)!; // a list from the day before still counts today, but nobody knows what came after an old one
    return last.at < end ? [...whole, daysBetween(last.at, end) <= 2 ? { at: end, rank: last.rank } : { at: end, rank: null, unknown: true }] : whole;
  };
  return [cut(theirs), cut(yours)];
}

/** The first few on their list that have never stood on any list of yours, of any period. What stands on your newest one (`yours`) needs no question. */
export async function newToYou(supabase: Client, userId: string, kind: Kind, theirs: SavedItem[], yours: SavedItem[], most = 3): Promise<SavedItem[]> {
  const some = new Map(theirs.filter(({ id, rank }) => rank <= 20 && !yours.some((one) => one.id === id)).map((item) => [item.id, item]));
  const seen = await onOlderList(supabase, userId, kind, alone(kind, theirs).filter(({ id }) => some.has(id)));
  return [...some.values()].filter(({ id }) => !seen.has(id)).slice(0, most);
}

export interface NumberOne { id: string; name: string; imageUrl: string | null; at: string }

/** Since when the number one is the number one, when that came about in the last seven days. `newestFirst` has the number one of every list. */
export function newNumberOne(newestFirst: Pick<NumberOne, "id" | "at">[], now = new Date()): string | null {
  const other = newestFirst.findIndex(({ id }) => id !== newestFirst[0].id);
  if (other < 0) return null; // on every list, or there is nothing to compare with
  const since = newestFirst[other - 1].at;
  return daysBetween(since, now.toISOString()) <= WEEK ? since : null;
}

/** Every person's number one, and since when when it is new. Whoever the database keeps from the viewer is missing. */
export async function fetchNumberOnes(supabase: Client, userIds: string[]): Promise<Map<string, NumberOne & { since: string | null }>> {
  const ones = await Promise.all(userIds.map(async (userId) => {
    const { data, error } = await supabase.from("snapshots").select("created_at, one:artist_rankings(id:artist_id, name:artist_name, imageUrl:artist_image_url)" as "created_at")
      .eq("user_id", userId).eq("time_range", "short_term").eq("one.rank", 1).order("created_at", { ascending: false }).limit(WEEK + 3); // one a day at the most
    if (error) throw error;
    const all = (data as unknown as { created_at: string; one: Omit<NumberOne, "at">[] }[]).flatMap(({ created_at, one }) => one.map((item) => ({ ...item, at: created_at })));
    return all.length ? [[userId, { ...all[0], since: newNumberOne(all) }] as const] : [];
  }));
  return new Map(ones.flat());
}
