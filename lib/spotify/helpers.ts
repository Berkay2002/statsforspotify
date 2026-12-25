import type { RankedArtist, RankedTrack, RankedAlbum, TimeRange } from "./types";
import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { comparisonCutoff, VISIT_COOKIE } from "@/lib/stats/since";

/**
 * Enriched types with previous_rank from database
 */
export interface RankedArtistWithPrevious extends RankedArtist {
  previous_rank: number | null;
}

export interface RankedTrackWithPrevious extends RankedTrack {
  previous_rank: number | null;
}

export interface RankedAlbumWithPrevious extends RankedAlbum {
  previous_rank: number | null;
}

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;
type TimeRangeMap<T> = Record<TimeRange, T>;

/** The saved list of each range that "last time" means: see lib/stats/since.ts. */
export const fetchComparisonSnapshots = cache(async (
  supabase: SupabaseServerClient,
  userId: string
): Promise<Partial<TimeRangeMap<{ id: string; created_at: string }>>> => {
  const visit = (await cookies()).get(VISIT_COOKIE)?.value, now = new Date();
  const ranges: TimeRange[] = ["short_term", "medium_term", "long_term"];
  const found = await Promise.all(ranges.map(async (timeRange) => {
    const saved = (before: string, ascending: boolean) => supabase
      .from("snapshots")
      .select("id, created_at")
      .eq("user_id", userId)
      .eq("time_range", timeRange)
      .lt("created_at", before)
      .order("created_at", { ascending })
      .limit(1)
      .maybeSingle();
    let { data, error } = await saved(comparisonCutoff(visit, now, timeRange), false);
    // Whoever has not been here that long compares with the first list
    if (!data && !error) ({ data, error } = await saved(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`, true));
    if (error) console.error("[helpers] Error fetching the list to compare with:", error);
    return [timeRange, data] as const;
  }));
  return Object.fromEntries(found.filter(([, snapshot]) => snapshot));
});
