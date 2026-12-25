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
  const cutoff = comparisonCutoff((await cookies()).get(VISIT_COOKIE)?.value, new Date());
  const ranges: TimeRange[] = ["short_term", "medium_term", "long_term"];
  const found = await Promise.all(ranges.map(async (timeRange) => {
    const { data, error } = await supabase
      .from("snapshots")
      .select("id, created_at")
      .eq("user_id", userId)
      .eq("time_range", timeRange)
      .lt("created_at", cutoff)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) console.error("[helpers] Error fetching the list to compare with:", error);
    return [timeRange, data] as const;
  }));
  return Object.fromEntries(found.filter(([, snapshot]) => snapshot));
});
