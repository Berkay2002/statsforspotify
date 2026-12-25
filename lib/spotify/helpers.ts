import type { TimeRange } from "./types";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { comparisonCutoff } from "@/lib/stats/since";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;
type TimeRangeMap<T> = Record<TimeRange, T>;

/** The saved list each period is compared with: as far back as the period is long, see lib/stats/since.ts. Throws when that cannot be read: a list that is missing here means a first visit. */
export const fetchComparisonSnapshots = cache(async (
  supabase: SupabaseServerClient,
  userId: string
): Promise<Partial<TimeRangeMap<{ id: string; created_at: string }>>> => {
  const now = new Date();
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
    let { data, error } = await saved(comparisonCutoff(now, timeRange), false);
    // Whoever has not been here that long compares with the first list
    if (!data && !error) ({ data, error } = await saved(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`, true));
    if (error) throw error;
    return [timeRange, data] as const;
  }));
  return Object.fromEntries(found.filter(([, snapshot]) => snapshot));
});
