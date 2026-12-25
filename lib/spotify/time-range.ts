import type { TimeRange } from "@/lib/spotify/types";

export function isTimeRange(value: string | null | undefined): value is TimeRange {
  return value === "short_term" || value === "medium_term" || value === "long_term";
}

export function parseTimeRange(
  value: string | null | undefined,
  fallback: TimeRange = "medium_term"
): TimeRange {
  return isTimeRange(value) ? value : fallback;
}

/** The three periods in the order of their tabs, with the full name for headings and screen readers. */
export const PERIODS: { value: TimeRange; short: string; long: string }[] = [
  { value: "short_term", short: "4 weeks", long: "About 4 weeks" },
  { value: "medium_term", short: "6 months", long: "About 6 months" },
  { value: "long_term", short: "Year", long: "About a year" },
];
