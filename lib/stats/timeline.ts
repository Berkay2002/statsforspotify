import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type { TimeRange } from "@/lib/spotify/types";
import type { StatsItemType } from "./navigation";

type Client = SupabaseClient<Database>;

/** A few artists, songs or albums on every saved date, oldest first. `ranks` has one place per date; null means not on that list. */
export interface Timeline {
  dates: string[];
  items: { id: string; ranks: (number | null)[] }[];
}

/** An artist, song or album. What else says that it is this one is its name with its first artist, or with all of them (`by`). */
export interface Known { id: string; name?: string; artistId?: string | null; by?: string | null }

/**
 * Now and then Spotify swaps a song or album for another release of the same, under another id. It never left the list then.
 * So whatever is not on a list under its id is looked for by name and artist. Two that are on one list are two things, such as a song on its single and on the album.
 */
const keyOf = ({ name, artistId, by }: Known) => (name && (artistId || by) ? JSON.stringify([name, artistId || by]) : null);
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

const PAGE = 1000; // the most rows one answer holds

async function everyPage<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return rows;
  }
}

/**
 * Every saved list of a period, oldest first, and for each id its rank by list, also on the lists of the other periods. No list is ever skipped: a short absence would vanish with it.
 * `owners` are the people whose lists may say what the ids are called: a friend's id may stand for a release that is on none of `userId`'s.
 */
export async function fetchPlaces(supabase: Client, userId: string, type: StatsItemType, range: TimeRange, ids: string[], owners = [userId]) {
  const table = `${type}_rankings` as "artist_rankings", column = `${type}_id` as "artist_id", title = `${type}_name` as "artist_name"; // the three views differ only in the prefix of their columns
  const placesOf = async (id: string) => {
    const own = everyPage((from, to) => supabase.from(table).select("snapshot_id, rank").eq("user_id", userId).eq(column, id).order("created_at").order("id").range(from, to));
    if (type === "artist") return { known: { id }, own: await own, others: [] };
    const { data, error } = await supabase.from(table).select(`name:${type}_name, artistId:artist_id` as "*").in("user_id", owners).eq(column, id).order("created_at", { ascending: false }).limit(1);
    if (error) throw error;
    const known: Known = { ...(data[0] as unknown as Known | undefined), id };
    const others = known.name && known.artistId ? await everyPage((from, to) => supabase.from(table).select(`snapshot_id, rank, id:${column}` as "snapshot_id, rank, id")
      .eq("user_id", userId).eq(title, known.name!).eq("artist_id", known.artistId!).neq(column, id).order("created_at").order("id").range(from, to)) : [];
    return { known, own: await own, others };
  };
  const [lists, ...places] = await Promise.all([
    everyPage((from, to) => supabase.from("snapshots").select("id, created_at").eq("user_id", userId).eq("time_range", range).order("created_at").range(from, to)),
    ...ids.map(placesOf),
  ] as const);
  const rankOf = new Map(places.map(({ known, own, others }) => {
    const ranks = new Map(own.map((row) => [row.snapshot_id, row.rank])), apart = new Set(others.filter((row) => ranks.has(row.snapshot_id)).map(({ id }) => id));
    for (const row of others) if (!apart.has(row.id)) ranks.set(row.snapshot_id, Math.min(row.rank, ranks.get(row.snapshot_id) ?? row.rank));
    return [known.id, ranks];
  }));
  // A list is saved just before its places are, and all are read at once here. So the newest list is asked again: it is on it after all, it is not, or nothing is there yet
  const newest = lists.at(-1);
  if (newest && ids.some((id) => !rankOf.get(id)!.has(newest.id))) {
    const { data, error } = await supabase.from(table).select(`rank, id:${column}${type === "artist" ? "" : `, name:${title}, artistId:artist_id`}` as "rank, id").eq("snapshot_id", newest.id).order("rank");
    if (error) throw error;
    for (const row of data) rankOf.get(row.id)?.set(newest.id, row.rank);
    if (!data.length) lists.pop();
  }
  return { lists, rankOf };
}

/** Which of these (from `alone`) were on a list of this person before, of one period or any. One question each: whoever is saved every day has more rows of a few of them than one answer holds. */
export async function onOlderList(supabase: Client, userId: string, type: StatsItemType, items: Known[], when: { range?: TimeRange; before?: string } = {}): Promise<Set<string>> {
  const on = async (where: Record<string, string>) => {
    let question = supabase.from(`${type}_rankings` as "artist_rankings").select((when.range ? "id, snapshots!inner(time_range)" : "id") as "id").eq("user_id", userId).match(where);
    if (when.range) question = question.eq("snapshots.time_range" as "id", when.range);
    if (when.before) question = question.lt("created_at", when.before);
    const { data, error } = await question.limit(1);
    if (error) throw error;
    return data.length > 0;
  };
  const found = await Promise.all(items.map(async (item) => {
    const same = type !== "artist" && keyOf(item) ? { [`${type}_name`]: item.name!, ...(item.artistId ? { artist_id: item.artistId } : { artist_name: item.by! }) } : null;
    return (await on({ [`${type}_id`]: item.id })) || (same && (await on(same))) ? item.id : null;
  }));
  return new Set(found.filter((id) => id !== null));
}

export async function fetchTimeline(supabase: Client, userId: string, type: StatsItemType, timeRange: TimeRange, ids: string[]): Promise<Timeline> {
  if (!ids.length) return { dates: [], items: [] };
  const { lists, rankOf } = await fetchPlaces(supabase, userId, type, timeRange, ids);
  const items = ids.map((id) => ({ id, ranks: lists.map((list) => rankOf.get(id)!.get(list.id) ?? null) }));
  return { dates: lists.map((list) => list.created_at), items: items.filter(({ ranks }) => ranks.some((rank) => rank !== null)) };
}
