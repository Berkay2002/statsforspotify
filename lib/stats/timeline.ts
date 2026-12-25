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

/** Every saved list of a period, oldest first, and for each id its rank by list, also on the lists of the other periods. No list is ever skipped: a short absence would vanish with it. */
export async function fetchPlaces(supabase: Client, userId: string, type: StatsItemType, range: TimeRange, ids: string[]) {
  const table = `${type}_rankings` as "artist_rankings", column = `${type}_id` as "artist_id"; // the three views differ only in the prefix of their columns
  const [lists, ...places] = await Promise.all([
    everyPage((from, to) => supabase.from("snapshots").select("id, created_at").eq("user_id", userId).eq("time_range", range).order("created_at").range(from, to)),
    ...ids.map((id) => everyPage((from, to) => supabase.from(table).select("snapshot_id, rank").eq("user_id", userId).eq(column, id).order("created_at").order("id").range(from, to))),
  ] as const);
  const rankOf = new Map(ids.map((id, n) => [id, new Map(places[n].map((row) => [row.snapshot_id, row.rank]))]));
  // A list is saved just before its places are, and all are read at once here. So the newest list is asked again: it is on it after all, it is not, or nothing is there yet
  const newest = lists.at(-1);
  if (newest && ids.some((id) => !rankOf.get(id)!.has(newest.id))) {
    const { data, error } = await supabase.from(table).select(`rank, id:${column}` as "rank, id").eq("snapshot_id", newest.id);
    if (error) throw error;
    for (const row of data) rankOf.get(row.id)?.set(newest.id, row.rank);
    if (!data.length) lists.pop();
  }
  return { lists, rankOf };
}

export async function fetchTimeline(supabase: Client, userId: string, type: StatsItemType, timeRange: TimeRange, ids: string[]): Promise<Timeline> {
  if (!ids.length) return { dates: [], items: [] };
  const { lists, rankOf } = await fetchPlaces(supabase, userId, type, timeRange, ids);
  const items = ids.map((id) => ({ id, ranks: lists.map((list) => rankOf.get(id)!.get(list.id) ?? null) }));
  return { dates: lists.map((list) => list.created_at), items: items.filter(({ ranks }) => ranks.some((rank) => rank !== null)) };
}
