import type { TimeRange } from "@/lib/spotify/types";

// "Since your last visit": the browser remembers the day of this visit and of the one before it ("2026-12-20.2026-12-25").
export const VISIT_COOKIE = "visit";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const utcDay = (date: Date) => date.toISOString().slice(0, 10);

function parse(cookie: string | undefined) {
  const [previous, latest] = (cookie ?? "").split(".");
  return { previous: DAY.test(previous ?? "") ? previous : null, latest: DAY.test(latest ?? "") ? latest : null };
}

/** The cookie after a visit now. The same day twice changes nothing. */
export function nextVisitCookie(cookie: string | undefined, now: Date): string {
  const { previous, latest } = parse(cookie);
  const today = utcDay(now);
  return latest === today ? `${previous ?? ""}.${today}` : `${latest ?? ""}.${today}`;
}

/** How many days it takes until a top ten has really moved. From one day to the next most don't change at all, and the longer the period, the slower they are. */
const DAYS: Record<TimeRange, number> = { short_term: 7, medium_term: 30, long_term: 90 };

/** Lists saved before this moment count as "last time": the end of the last visit's day, but never nearer than a list needs to move. */
export function comparisonCutoff(cookie: string | undefined, now: Date, range: TimeRange): string {
  const far = new Date(now);
  far.setUTCDate(far.getUTCDate() - DAYS[range] + 1);
  const moved = `${utcDay(far)}T00:00:00.000Z`, visit = visitCutoff(cookie, now);
  return visit < moved ? visit : moved;
}

function visitCutoff(cookie: string | undefined, now: Date): string {
  const { previous, latest } = parse(cookie);
  const today = utcDay(now);
  const last = latest && latest !== today ? latest : previous;
  if (!last || last >= today) return `${today}T00:00:00.000Z`;
  const end = new Date(`${last}T00:00:00.000Z`);
  if (Number.isNaN(end.getTime())) return `${today}T00:00:00.000Z`;
  end.setUTCDate(end.getUTCDate() + 1);
  return end.toISOString();
}
