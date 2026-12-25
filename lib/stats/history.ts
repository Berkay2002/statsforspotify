import { day } from "./bands";

/** One saved list: the rank on it, or null when the artist, song or album was not on it. */
export interface Point { at: string; rank: number | null }

/** The saved lists and then today's, which is on Spotify before we have saved it. A list saved today gives way: it may be half saved, or older than the one on the page. */
export function withToday(saved: Point[], rank: number | null, now = new Date().toISOString()): Point[] {
  return [...saved.filter(({ at }) => at.slice(0, 10) < now.slice(0, 10)), { at: now, rank }];
}

/** Everything here is in a picture of 1000 by 1000. */
export interface HistoryPicture {
  /** The printed pieces. Between two pieces it was off the list. */
  band: string;
  /** Where no list was saved for a long time: the band is only guessed. */
  guessed: string;
  ranks: { x: number; y: number; text: string }[];
  /** How far along the picture each point is. */
  at: number[];
  /** One point for each level of the drawing. */
  kept: Point[];
}

export const THICK = 300;
const DAY = 86_400_000;
const round = Math.round;

/** The names of the months along the picture, with room between them. A January says its year. Under two months the first and last date do instead. */
export function monthsOf(points: Point[], gap: number): { x: number; text: string }[] {
  const start = Date.parse(points[0].at), length = Math.max(1, Date.parse(points.at(-1)!.at) - start), names: { x: number; text: string }[] = [];
  const month = new Date(start);
  for (month.setUTCDate(1), month.setUTCHours(0, 0, 0, 0), month.setUTCMonth(month.getUTCMonth() + 1); month.getTime() < start + length; month.setUTCMonth(month.getUTCMonth() + 1))
    names.push({ x: (1000 * (month.getTime() - start)) / length, text: month.getUTCMonth() ? month.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }) : String(month.getUTCFullYear()) });
  if (names.length < 2) return points.length < 2 ? [{ x: 500, text: day(points[0].at, "short") }] : [{ x: 0, text: day(points[0].at, "short") }, { x: 1000, text: day(points.at(-1)!.at, "short") }];
  const kept: typeof names = [];
  for (const name of [...names.filter(({ text }) => /^\d+$/.test(text)), ...names.toReversed()])
    if (name.x > gap * 0.55 && name.x < 1000 - gap * 0.55 && kept.every((other) => Math.abs(other.x - name.x) >= gap)) kept.push(name);
  return kept.sort((a, b) => a.x - b.x);
}

/**
 * One band through all saved lists, oldest first: time runs evenly from left to right, and the rank is the height.
 * It stands level about `levels` times, each on a rank it really had then, so thousands of points are no more to draw than ten.
 * The first, the best and the latest rank are always among them, and an absence is a cut.
 * No piece is a thin stripe: a short stay gets room for its figure, or is one with the piece beside it where there is no room.
 */
export function drawHistory(points: Point[], levels: number): HistoryPicture {
  const time = points.map(({ at }) => Date.parse(at)), length = Math.max(1, time.at(-1)! - time[0]);
  const at = time.map((t) => (1000 * (t - time[0])) / length), wide = 1000 / levels, last = points.length - 1;
  const seen = points.flatMap(({ rank }) => (rank === null ? [] : [rank]));
  // The top of the list gets the most height, because a step there means more
  const best = Math.min(...seen), scale = (rank: number) => Math.log(rank + 3), reach = scale(Math.max(...seen, best + 6)) - scale(best);
  const top = (rank: number) => ((scale(rank) - scale(best)) / reach) * (1000 - THICK);

  const runs: { of: number[]; from: number; to: number; fitted?: true }[] = [];
  points.forEach(({ rank }, i) => {
    if (rank === null) return;
    if (!i || points[i - 1].rank === null) runs.push({ of: [], from: i ? at[i] : 0, to: 0 });
    const run = runs.at(-1)!;
    run.of.push(i);
    run.to = i === last ? 1000 : at[i];
  });
  const least = wide * 0.8, cut = 12;
  for (let n; (n = runs.findIndex(({ from, to, fitted }) => !fitted && to - from < least)) >= 0;) {
    const run = runs[n], low = n ? Math.min(run.from, runs[n - 1].to + cut) : 0, high = n + 1 < runs.length ? Math.max(run.to, runs[n + 1].from - cut) : 1000;
    if (high - low >= wide * 0.6) {
      run.to = Math.min(high, run.from + least);
      run.from = Math.max(low, Math.min(run.from, run.to - least));
      run.fitted = true;
    } else {
      const left = n && (n + 1 === runs.length || low - run.from >= run.to - high) ? n - 1 : n, [a, b] = runs.slice(left, left + 2);
      runs.splice(left, 2, { of: [...a.of, ...b.of], from: a.from, to: b.to });
    }
  }
  const gaps = time.slice(1).map((t, i) => t - time[i]).sort((a, b) => a - b), long = Math.max(21 * DAY, 3 * (gaps[gaps.length >> 1] ?? 0));

  const picture: HistoryPicture = { band: "", guessed: "", ranks: [], at, kept: [] };
  for (const run of runs) {
    // Points that share a level, with where it starts and ends
    const parts: { from: number; to: number; of: number[] }[] = [];
    for (const i of run.of) {
      const part = parts.at(-1);
      if (part && Math.floor(at[part.of[0]] / wide) === Math.min(levels - 1, Math.floor(at[i] / wide))) part.of.push(i); else parts.push({ from: 0, to: 0, of: [i] });
    }
    const bound = () => parts.forEach((part, n) => {
      const first = part.of[0], end = part.of.at(-1)!;
      part.from = n ? (at[parts[n - 1].of.at(-1)!] + at[first]) / 2 : run.from;
      part.to = n < parts.length - 1 ? (at[end] + at[parts[n + 1].of[0]]) / 2 : run.to;
    });
    bound();
    for (let n; (n = parts.findIndex(({ from, to }) => to - from < wide * 0.6)) >= 0 && parts.length > 1; bound()) {
      const into = n ? n - 1 : 1;
      parts[into].of = [...parts[into].of, ...parts[n].of].sort((a, b) => a - b);
      parts.splice(n, 1);
    }
    // A piece at a cut has its bend on one side only, so it borrows room for its figure from a broad neighbour
    const lend = (end: number, beside: number) => Math.max(0, Math.min(wide * 1.05 - (parts[end].to - parts[end].from), parts[beside].to - parts[beside].from - wide * 0.8));
    if (parts.length > 1) {
      const n = parts.length - 1, first = lend(0, 1);
      parts[0].to = parts[1].from += first;
      const final = lend(n, n - 1);
      parts[n].from = parts[n - 1].to -= final;
    }

    const levelled = parts.map((part) => {
      const ranks = part.of.map((i) => points[i].rank!), middle = part.of[part.of.length >> 1];
      const rank = part.of.at(-1) === last ? points[last].rank! : ranks.includes(best) ? best : part.of[0] === 0 ? points[0].rank! : ranks.toSorted((a, b) => a - b)[ranks.length >> 1];
      const point = part.of.filter((i) => points[i].rank === rank).reduce((a, b) => (Math.abs(b - middle) < Math.abs(a - middle) ? b : a));
      return { ...part, rank, y: round(top(rank)), point };
    });

    // The outline, one closed shape for each piece that is printed in one go
    let upper = `M${round(levelled[0].from)} ${levelled[0].y}`, lower = "", left = levelled[0].from;
    levelled.forEach((part, n) => {
      const next = levelled[n + 1], bottom = part.y + THICK;
      if (!next) { picture.band += `${upper}H${round(part.to)}V${bottom}${lower}H${round(left)}Z`; return; }
      const a = part.of.at(-1)!, b = next.of[0], below = next.y + THICK;
      const curve = (x0: number, x1: number, y0: number, y1: number) => `C${round((x0 + x1) / 2)} ${y0} ${round((x0 + x1) / 2)} ${y1} ${round(x1)} ${y1}`;
      if (b === a + 1 && time[b] - time[a] > long) {
        picture.band += `${upper}H${round(Math.max(at[a], left + 8))}V${bottom}${lower}H${round(left)}Z`;
        picture.guessed += `M${round(at[a])} ${part.y}${curve(at[a], at[b], part.y, next.y)}V${below}${curve(at[b], at[a], below, bottom)}Z`;
        [upper, lower, left] = [`M${round(at[b])} ${next.y}`, "", at[b]];
        return;
      }
      const half = Math.min(wide * 0.42, (part.to - part.from) * 0.45, (next.to - next.from) * 0.45), x0 = part.to - half, x1 = part.to + half;
      upper += `H${round(x0)}${curve(x0, x1, part.y, next.y)}`;
      lower = `H${round(x1)}${curve(x1, x0, below, bottom)}${lower}`;
    });

    levelled.forEach((part, n) => {
      picture.kept.push(points[part.point]);
      const text = String(part.rank), room = part.to - part.from >= wide * 0.33 * text.length;
      // A rank that lasts says its figure once: where it starts, or today when it lasts until then
      const today = run.of.at(-1) === last && levelled.slice(n).every(({ rank }) => rank === part.rank);
      if (room && (today ? n === levelled.length - 1 : part.rank !== levelled[n - 1]?.rank)) {
        // The figure keeps away from the steeper of its bends, but not towards the edge of the screen
        const before = levelled[n - 1], after = levelled[n + 1], steeper = (before ? Math.abs(part.y - before.y) : 0) - (after ? Math.abs(part.y - after.y) : 0);
        const most = before && after ? 0.16 : part.from > 0 && part.to < 1000 ? 0.1 : 0;
        picture.ranks.push({ x: (part.from + part.to) / 2 + (wide * most * steeper) / (1000 - THICK), y: part.y + THICK / 2, text });
      }
    });
    if (run.of.at(-1) !== last) picture.kept.push(points[run.of.at(-1)! + 1]);
  }
  return picture;
}
