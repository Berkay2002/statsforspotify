import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type { TimeRange } from "@/lib/spotify/types";
import type { StatsItemType } from "./navigation";

/** The top of the list on a handful of saved dates, oldest first. `ranks` has one place per date; null means not in the top. */
export interface Timeline {
  dates: string[];
  items: { id: string; name: string; imageUrl: string | null; ranks: (number | null)[] }[];
}

/** Up to `points` of the saved dates, evenly spread in time, always with the first and the last. */
export function spreadDates<T extends { created_at: string }>(oldestFirst: T[], points: number): T[] {
  if (oldestFirst.length <= points) return oldestFirst;
  const time = (row: T) => new Date(row.created_at).getTime();
  const start = time(oldestFirst[0]), step = (time(oldestFirst.at(-1)!) - start) / (points - 1);
  const chosen: T[] = [];
  let i = 0;
  for (let p = 0; p < points; p++) {
    // Leave enough rows for the points that are still to come.
    const last = oldestFirst.length - (points - p);
    while (i < last && Math.abs(time(oldestFirst[i + 1]) - (start + step * p)) <= Math.abs(time(oldestFirst[i]) - (start + step * p))) i++;
    chosen.push(oldestFirst[Math.min(i, last)]);
    i++;
  }
  return chosen;
}

export async function fetchTimeline(
  supabase: SupabaseClient<Database>,
  userId: string,
  type: StatsItemType,
  timeRange: TimeRange,
  { points = 8, depth = 10, days = 120 }: { points?: number; depth?: number; days?: number } = {},
): Promise<Timeline> {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const { data: snapshots, error } = await supabase.from("snapshots").select("id, created_at")
    .eq("user_id", userId).eq("time_range", timeRange).gte("created_at", since)
    .order("created_at", { ascending: false }).limit(400);
  if (error) throw error;
  const chosen = spreadDates((snapshots ?? []).toReversed(), points);
  if (!chosen.length) return { dates: [], items: [] };
  const at = new Map(chosen.map((snapshot, index) => [snapshot.id, index]));
  const image = type === "track" ? "track_image_url" : type === "album" ? "album_image_url" : "artist_image_url";
  const { data, error: rowsError } = await supabase.from(`${type}_rankings` as "artist_rankings")
    .select(`snapshot_id, rank, id:${type}_id, name:${type}_name, image:${image}` as "*")
    .in("snapshot_id", [...at.keys()]).lte("rank", depth).order("rank");
  if (rowsError) throw rowsError;
  const items = new Map<string, Timeline["items"][number]>();
  for (const row of (data ?? []) as unknown as { snapshot_id: string; rank: number; id: string; name: string; image: string | null }[]) {
    const item = items.get(row.id) ?? { id: row.id, name: row.name, imageUrl: row.image, ranks: chosen.map(() => null) };
    item.ranks[at.get(row.snapshot_id)!] = row.rank;
    items.set(row.id, item);
  }
  return { dates: chosen.map((snapshot) => snapshot.created_at), items: [...items.values()] };
}
