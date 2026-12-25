import { day } from "./bands";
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
