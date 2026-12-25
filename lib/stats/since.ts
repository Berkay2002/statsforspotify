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

/** Lists saved before this moment count as "last time": the end of the last visit's day, or else the start of today. */
export function comparisonCutoff(cookie: string | undefined, now: Date): string {
  const { previous, latest } = parse(cookie);
  const today = utcDay(now);
  const last = latest && latest !== today ? latest : previous;
  if (!last || last >= today) return `${today}T00:00:00.000Z`;
  const end = new Date(`${last}T00:00:00.000Z`);
  if (Number.isNaN(end.getTime())) return `${today}T00:00:00.000Z`;
  end.setUTCDate(end.getUTCDate() + 1);
  return end.toISOString();
}
