import type { TimeRange } from "@/lib/spotify/types";

/** Lists saved before this moment are far enough back to compare with: a period is compared with the same period before it. "6 months" is what it was half a year ago, and today. */
export function comparisonCutoff(now: Date, range: TimeRange): string {
  const back = { short_term: [0, 28], medium_term: [6, 0], long_term: [12, 0] }[range];
  // The list of that very day counts too
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back[0], now.getUTCDate() - back[1] + 1)).toISOString();
}
