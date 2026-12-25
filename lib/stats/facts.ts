import { day } from "./bands";
import type { TimeRange } from "@/lib/spotify/types";
import type { Point } from "./history";

const DAY = 86_400_000;

/** A day, with its year when that is not this year. */
export function when(iso: string, now = new Date()): string {
  const year = new Date(iso).getUTCFullYear();
  return year === now.getUTCFullYear() ? day(iso) : `${day(iso)} ${year}`;
}

/** Whether a list still says how things are: it is from today or yesterday, since a new one is saved every morning. */
export const isNow = (iso: string, now = new Date()) => Date.parse(iso) >= Date.parse(now.toISOString().slice(0, 10)) - DAY;

/**
 * Where it stands on the latest list: a number, with the day unless that is now, or since when it is off. Null when it was never there.
 */
export function placeOf(points: Point[], now = new Date()): { rank: number; on: string | null } | { left: string } | null {
  const last = points.findLastIndex(({ rank }) => rank !== null);
  if (last < 0) return null;
  if (last < points.length - 1) return { left: points[last + 1].at };
  const { at, rank } = points[last];
  return { rank: rank!, on: isNow(at, now) ? null : at };
}

/** The period to open when nobody chose one: the first where it stands on the latest list, else the one where it was last. */
export function openingOf(periods: { range: TimeRange; points: Point[] }[]): TimeRange {
  const last = periods.map(({ range, points }) => ({ range, now: !!points.at(-1)?.rank, at: Date.parse(points.findLast(({ rank }) => rank)?.at ?? "1970-01-01") }));
  return (last.find(({ now }) => now) ?? last.reduce((a, b) => (b.at > a.at ? b : a))).range;
}

/** Its best number, when it is off the list again after two weeks at the most: then that says it all, and there is nothing to draw. */
export function briefBest(points: Point[]): number | null {
  if (!points.length || points.at(-1)!.rank) return null;
  // A list counts until the next one, but no longer than a week
  const time = points.reduce((sum, { at, rank }, i) => sum + (rank ? Math.min(7 * DAY, Date.parse(points[i + 1].at) - Date.parse(at)) : 0), 0);
  return time > 0 && time <= 14.5 * DAY ? Math.min(...points.flatMap(({ rank }) => rank ?? [])) : null;
}
