import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type { TimeRange } from "@/lib/spotify/types";
import { movementOf } from "./changes";
import type { StatsItemType } from "./navigation";
import { comparisonCutoff } from "./since";

type Client = SupabaseClient<Database>;

/** A few artists, songs or albums on every saved date, oldest first. `ranks` has one place per date; null means not on that list. */
export interface Timeline {
  dates: string[];
  items: { id: string; ranks: (number | null)[] }[];
}

/** An artist, song or album. What else says that it is this one is its name with its first artist. `on` are the saved lists where it stood last, and whose they are. */
export interface Known { id: string; name?: string; artistId?: string | null; on?: { list: string; range: string; user: string }[] }

/**
 * What is the same thing? Now and then Spotify swaps a song or album for another release of the same, under another id. It never left the list then.
 * The id decides first. Whatever is not on a list under its id is looked for by name and first artist. Two that stand on one list are two things, such as a song
 * on its single and on the album: then only the id says which is which. Two lists are compared by `withIdsOf`, one thing with all lists by `ranksOf`.
 */
const keyOf = ({ name, artistId }: Known) => (name && artistId ? JSON.stringify([name, artistId]) : null);
/** Whether this is the other under another id, as far as the names can tell. */
export const isRelease = (one: Known, other: Known) => one.id !== other.id && keyOf(one) !== null && keyOf(one) === keyOf(other);
/** Without the name where another one here has the same: then only the id says which is which. */
export const alone = (type: StatsItemType, items: Known[]): Known[] => {
  if (type === "artist") return items;
  const keys = items.map(keyOf); return items.map((item, i) => (keys[i] && keys.indexOf(keys[i]) === keys.lastIndexOf(keys[i]) ? item : { id: item.id }));
};

/** Gives what is on another list the id it has on this one, when only its release is another. Best first. */
export function withIdsOf<T extends Known>(type: StatsItemType, other: T[], these: Known[]): T[] {
  if (type === "artist") return other;
  const there = new Set(other.map(({ id }) => id)), here = new Set(these.map(({ id }) => id)), idOf = new Map<string, string>();
  for (const item of alone(type, these)) { const key = keyOf(item); if (key && !there.has(item.id)) idOf.set(key, item.id); }
  return other.map((row) => {
    const key = here.has(row.id) ? null : keyOf(row), id = key && idOf.get(key);
    if (!id) return row;
    idOf.delete(key); // the next with this name is another one
    return { ...row, id };
  });
}

/** The same for many lists, the most important first: each thing has one id on all of them, the first it was met under. */
export function underOneId<T extends Known>(type: StatsItemType, lists: T[][]): T[][] {
  const all = new Map<string, Known>(), names = new Set<string>();
  return lists.map((items) => {
    const named = withIdsOf(type, items, [...all.values()]), fresh = named.filter((item) => !all.has(item.id) && !names.has(keyOf(item) ?? ""));
    for (const item of fresh) { const key = keyOf(item); all.set(item.id, item); if (key) names.add(key); }
    return named;
  });
}

/** Somebody's places by list: under the id itself, and under the ids of other releases of it. */
export interface Places { own: Map<string, number>; others: { list: string; rank: number }[] }

/**
 * The rank of one thing by list. The newest list with its id tells whether the name can stand for it: not where another release stands beside it.
 * `lists` are those of the period, oldest first; `elsewhere` is a list with it for whoever has none in this period. `apart` says that only the id counted.
 */
export function ranksOf(lists: string[], { own, others }: Places, elsewhere?: string): { ranks: Map<string, number>; apart: boolean } {
  // shortcut: whoever had two releases beside each other for a while and keeps one of them gets one history of both. Compare list by list when somebody misses the difference.
  const newest = lists.findLast((list) => own.has(list)) ?? elsewhere, apart = others.some(({ list }) => list === newest), ranks = new Map(own);
  if (!apart) for (const { list, rank } of others) if (!own.has(list)) ranks.set(list, Math.min(rank, ranks.get(list) ?? rank));
  return { ranks, apart };
}

const PAGE = 1000; // the most rows one answer holds

export async function everyPage<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return rows;
  }
}

const tableOf = (type: StatsItemType) => `${type}_rankings` as "artist_rankings"; // the three views differ only in the prefix of their columns
export type Row = Known & { list: string; user: string; rank: number; of?: { time_range: string } };
const quote = (text: string) => `"${text.replace(/["\\]/g, "\\$&")}"`;
/** Asks for a row with it under its own id or, as another release, under its name. */
export const either = (type: StatsItemType, item: Known) => [`${type}_id.eq.${quote(item.id)}`, ...(type !== "artist" && keyOf(item) ? [`and(${type}_name.eq.${quote(item.name!)},artist_id.eq.${quote(item.artistId!)})`] : [])].join();

/** Every place of other releases of these songs or albums on the lists of these people. Ten names to a question, so that the address stays short. */
export async function otherReleases(supabase: Client, userIds: string[], type: StatsItemType, items: Known[]): Promise<Row[]> {
  const named = type === "artist" ? [] : items.filter(keyOf), column = `${type}_id` as "artist_id", title = `${type}_name` as "artist_name";
  const parts = await Promise.all(Array.from({ length: Math.ceil(named.length / 10) }, (_, i) => {
    const some = named.slice(i * 10, i * 10 + 10), quoted = [...new Set(some.map(({ name }) => quote(name!)))];
    // The usual places are known already. Only where two of these are releases of one another, each asks for the other
    const only = some.filter((item) => !named.some((other) => isRelease(item, other))).map(({ id }) => id);
    return everyPage((from, to) => supabase.from(tableOf(type)).select(`list:snapshot_id, user:user_id, rank, id:${column}, name:${title}, artistId:artist_id, of:snapshots!inner(time_range)` as "*")
      .in("user_id", userIds).filter(title, "in", `(${quoted})`).not(column, "in", `(${only})`).order("created_at").order("id").range(from, to));
  }));
  return parts.flat() as unknown as Row[];
}

/**
 * Every saved list of a period, oldest first, and for each id its rank by list. No list is ever skipped: a short absence would vanish with it.
 * One question for each id, which the database answers ten times as fast as one for all that hangs the places on the lists.
 * What the ids are called may come later (`known`). A friend's id may stand for a release that is on none of this person's lists. `releases` when they are asked for already.
 */
export async function fetchPlaces(
  supabase: Client, userId: string, type: StatsItemType, range: TimeRange, ids: string[], known: Known[] | Promise<Known[]>,
  releases: Promise<Row[]> = Promise.resolve(known).then((items) => otherReleases(supabase, [...new Set([userId, ...items.flatMap(({ on = [] }) => on.map(({ user }) => user))])], type, items)),
) {
  const column = `${type}_id` as "artist_id", title = `${type}_name` as "artist_name";
  const [lists, items, others, ...own] = await Promise.all([
    everyPage((from, to) => supabase.from("snapshots").select("id, created_at").eq("user_id", userId).eq("time_range", range).order("created_at").range(from, to)),
    known,
    releases,
    ...ids.map((id) => everyPage((from, to) => supabase.from(tableOf(type)).select("list:snapshot_id, rank, snapshots!inner()" as "list:snapshot_id, rank")
      .eq("user_id", userId).eq("snapshots.time_range" as "id", range).eq(column, id).order("created_at").order("id").range(from, to))),
  ] as const);
  const places = ids.map((id, i) => {
    const item = items.find((one) => one.id === id) ?? { id };
    return { item, own: new Map(own[i].map(({ list, rank }) => [list, rank])), others: others.filter((row) => isRelease(item, row)) };
  });
  // A list is saved just before its places are, and all are read at once here. So a list from this very minute is asked again: it is on it after all, it is not, or nothing is there yet
  const newest = lists.at(-1);
  if (newest && Date.now() - Date.parse(newest.created_at) < 60_000 && places.some(({ own, others }) => !own.has(newest.id) && !others.some(({ list }) => list === newest.id))) {
    const { data, error } = await supabase.from(tableOf(type)).select(`rank, id:${column}${type === "artist" ? "" : `, name:${title}, artistId:artist_id`}` as "*").eq("snapshot_id", newest.id).order("rank");
    if (error) throw error;
    for (const row of data as unknown as Row[]) for (const { item, own, others } of places) {
      if (row.id === item.id) own.set(newest.id, row.rank);
      else if (isRelease(item, row)) others.push({ ...row, list: newest.id, user: userId });
    }
    if (!data.length && lists.length > 1) lists.pop(); // the only one stays: Spotify may have nothing for this person, and then it is saved all the same
  }
  const inOrder = lists.map(({ id }) => id);
  const lastOn = async (id: string) => {
    const { data, error } = await supabase.from(tableOf(type)).select("list:snapshot_id").eq("user_id", userId).eq(column, id).order("created_at", { ascending: false }).limit(1);
    if (error) throw error;
    return data[0]?.list;
  };
  return { lists, places: new Map(await Promise.all(places.map(async ({ item, own, others }) => {
    // Only for another release in this period, and none of its own, has a list of another period to tell
    const elsewhere = own.size || !others.length ? undefined : item.on?.find((one) => one.range === range)?.list ?? await lastOn(item.id) ?? item.on?.[0]?.list;
    return [item.id, ranksOf(inOrder, { own, others }, elsewhere)] as const;
  }))) };
}

/** Which of these (from `alone`) were on a list of this person before, of one period or any. One question each: whoever is saved every day has more rows of a few of them than one answer holds. */
export async function onOlderList(supabase: Client, userId: string, type: StatsItemType, items: Known[], when: { range?: TimeRange; before?: string } = {}): Promise<Set<string>> {
  const found = await Promise.all(items.map(async (item) => {
    let question = supabase.from(tableOf(type)).select((when.range ? "id, snapshots!inner()" : "id") as "id").eq("user_id", userId).or(either(type, item));
    if (when.range) question = question.eq("snapshots.time_range" as "id", when.range);
    if (when.before) question = question.lt("created_at", when.before);
    const { data, error } = await question.limit(1);
    if (error) throw error;
    return data.length ? item.id : null;
  }));
  return new Set(found.filter((id) => id !== null));
}

type List = { id: string; created_at: string };
/** The saved list that today's is compared with: as far back as the period is long, see since.ts, or the first one for whoever has not been here that long. */
export async function listBefore(supabase: Client, userId: string, range: TimeRange, now = new Date()): Promise<List | null> {
  const saved = (before: string, ascending: boolean) => supabase.from("snapshots").select("id, created_at").eq("user_id", userId).eq("time_range", range).lt("created_at", before).order("created_at", { ascending }).limit(1).maybeSingle();
  const [then, first] = await Promise.all([saved(comparisonCutoff(now, range), false), saved(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`, true)]);
  if (then.error || first.error) throw then.error ?? first.error;
  return then.data ?? first.data;
}

/**
 * What has moved on a list since an older one of the same period: the older one under the ids of this one, and the word for each place that is `shown`. Without places on the older one there is nothing to compare with.
 * `meanwhile` starts what only waits for the older list.
 */
export async function changesSince<T extends Known & { rank: number }>(
  supabase: Client, userId: string, type: StatsItemType, range: TimeRange, list: T[] | Promise<T[]>, since: List | null, shown: (item: T, now: T[]) => boolean = () => true, meanwhile?: (before: (Known & { rank: number })[]) => void,
) {
  const saved = async () => {
    if (!since) return [];
    const { data, error } = await supabase.from(tableOf(type)).select(`id:${type}_id, name:${type}_name, imageUrl:${type}_image_url, rank${type === "artist" ? "" : ", artistId:artist_id"}` as "*").eq("snapshot_id", since.id).order("rank");
    if (error) throw error;
    return data as unknown as { id: string; name: string; imageUrl: string | null; rank: number; artistId?: string }[];
  };
  const [older, now] = await Promise.all([saved(), list]), before = withIdsOf(type, older, now), compared = before.length > 0;
  meanwhile?.(before);
  const previousRank = new Map(before.map((row) => [row.id, row.rank])), named = alone(type, now);
  // "New" is a big word: what was on an older list is back, not new
  const unseen = compared ? named.filter((item, i) => !previousRank.has(item.id) && shown(now[i], now)) : [];
  const earlier = compared ? await onOlderList(supabase, userId, type, unseen, { range, before: since!.created_at }) : new Set<string>();
  return { before, items: now.filter((item) => shown(item, now)).map((item) => {
    const previous = previousRank.get(item.id) ?? null;
    return { ...item, previousRank: previous, movement: movementOf({ id: item.id, rank: item.rank, previous_rank: previous }, { compared, earlier }) };
  }) };
}

export async function fetchTimeline(supabase: Client, userId: string, type: StatsItemType, timeRange: TimeRange, known: Known[]): Promise<Timeline> {
  if (!known.length) return { dates: [], items: [] };
  const { lists, places } = await fetchPlaces(supabase, userId, type, timeRange, known.map(({ id }) => id), known);
  const items = known.map(({ id }) => ({ id, ranks: lists.map((list) => places.get(id)!.ranks.get(list.id) ?? null) }));
  return { dates: lists.map((list) => list.created_at), items: items.filter(({ ranks }) => ranks.some((rank) => rank !== null)) };
}
