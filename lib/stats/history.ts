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
<<<<<<< HEAD
 * The first, the best and the latest rank are always among them, and an absence is a cut.
 * No piece is a thin stripe: a short stay gets room for its figure, or is one with the piece beside it where there is no room.
=======
 * An absence is always a cut, and the band never lies over a date when it was off the list. Each stay begins and ends at the rank it came in and left at.
 * The first, the best and the latest rank get their figures before the others. A stay too short for a figure has none.
>>>>>>> feat/detail-pages
 */
export function drawHistory(points: Point[], levels: number): HistoryPicture {
  const time = points.map(({ at }) => Date.parse(at)), length = Math.max(1, time.at(-1)! - time[0]);
  const at = time.map((t) => (1000 * (t - time[0])) / length), wide = 1000 / levels, last = points.length - 1;
  const seen = points.flatMap(({ rank }) => (rank === null ? [] : [rank]));
  // The top of the list gets the most height, because a step there means more
  const best = Math.min(...seen), scale = (rank: number) => Math.log(rank + 3), reach = scale(Math.max(...seen, best + 6)) - scale(best);
  const top = (rank: number) => round(((scale(rank) - scale(best)) / reach) * (1000 - THICK)), peak = points.findIndex(({ rank }) => rank === best);

  const gaps = time.slice(1).map((t, i) => t - time[i]).sort((a, b) => a - b), long = Math.max(21 * DAY, 3 * (gaps[gaps.length >> 1] ?? 0));
  // One run for each stay, and one more after a long time without saved lists, where the band is only guessed
  const runs: { of: number[]; from: number; to: number; guessed: boolean }[] = [];
  points.forEach(({ rank }, i) => {
    if (rank === null) return;
    const guessed = i > 0 && points[i - 1].rank !== null && time[i] - time[i - 1] > long;
    if (!i || points[i - 1].rank === null || guessed) runs.push({ of: [], from: i ? at[i] : 0, to: 0, guessed });
    runs.at(-1)!.of.push(i);
    runs.at(-1)!.to = i === last ? 1000 : at[i];
  });
  const least = 8, room = wide * 0.76, short = wide * 0.12; // the least width of a stay, of a level with its figure, and of one without
  for (const run of runs) {
    // A stay of a day or two may be drawn a little wider, but not as far as the lists beside it
    const first = run.of[0], end = run.of.at(-1)!, more = Math.max(0, least - (run.to - run.from)) / (first && end < last ? 2 : 1);
    if (first) run.from -= Math.min(more, (at[first] - at[first - 1]) * 0.6);
    if (end < last) run.to += Math.min(more, (at[end + 1] - at[end]) * 0.6);
  }
<<<<<<< HEAD
  const gaps = time.slice(1).map((t, i) => t - time[i]).sort((a, b) => a - b), long = Math.max(21 * DAY, 3 * (gaps[gaps.length >> 1] ?? 0));
=======
  runs.slice(1).forEach((run, n) => {
    // And a short absence takes a little of the stays beside it, so that it can be seen
    const before = runs[n], less = run.guessed ? 0 : Math.max(0, least - (run.from - before.to)) / 2;
    before.to -= Math.min(less, Math.max(0, before.to - before.from - least));
    run.from += Math.min(less, Math.max(0, run.to - run.from - least));
  });
>>>>>>> feat/detail-pages

  const picture: HistoryPicture = { band: "", guessed: "", ranks: [], at, kept: [] };
  const fine = (x: number) => round(x * 10) / 10;
  const curve = (x0: number, x1: number, y0: number, y1: number) => `C${fine((x0 + x1) / 2)} ${y0} ${fine((x0 + x1) / 2)} ${y1} ${fine(x1)} ${y1}`;
  let before: { x: number; y: number } | undefined;
  for (const run of runs) {
    const start = run.of[0], end = run.of.at(-1)!, all = run.to - run.from;
    // Points that share a level, with where it starts and ends
<<<<<<< HEAD
    const parts: { from: number; to: number; of: number[] }[] = [];
=======
    let parts: { from: number; to: number; of: number[]; show?: number }[] = [];
>>>>>>> feat/detail-pages
    for (const i of run.of) {
      const part = parts.at(-1);
      if (part && Math.floor(at[part.of[0]] / wide) === Math.min(levels - 1, Math.floor(at[i] / wide))) part.of.push(i); else parts.push({ from: 0, to: 0, of: [i] });
    }
    const bound = () => parts.forEach((part, n) => {
      part.from = n ? (at[parts[n - 1].of.at(-1)!] + at[part.of[0]]) / 2 : run.from;
      part.to = n < parts.length - 1 ? (at[part.of.at(-1)!] + at[parts[n + 1].of[0]]) / 2 : run.to;
    });
    bound();
    for (let n; (n = parts.findIndex(({ from, to }) => to - from < wide * 0.6)) >= 0 && parts.length > 1; bound()) {
      const into = n ? n - 1 : 1;
      parts[into].of = [...parts[into].of, ...parts[n].of].sort((a, b) => a - b);
      parts.splice(n, 1);
    }
<<<<<<< HEAD
    // A piece at a cut has its bend on one side only, so it borrows room for its figure from a broad neighbour
    const lend = (end: number, beside: number) => Math.max(0, Math.min(wide * 1.05 - (parts[end].to - parts[end].from), parts[beside].to - parts[beside].from - wide * 0.8));
    if (parts.length > 1) {
      const n = parts.length - 1, first = lend(0, 1);
      parts[0].to = parts[1].from += first;
      const final = lend(n, n - 1);
      parts[n].from = parts[n - 1].to -= final;
    }
=======
    // When two of the ranks that must show fall on one level, it becomes two
    parts = parts.flatMap((part) => {
      const show = [start, peak, end].filter((i) => part.of.includes(i)).filter((i, n, some) => points[i].rank !== points[some[n - 1]]?.rank);
      if (show.length < 2) return [{ ...part, show: show[0] }];
      const each = (part.to - part.from) / show.length;
      return show.map((i, n) => ({
        from: part.from + n * each, to: part.from + (n + 1) * each, show: i,
        of: part.of.filter((j) => (!n || j > (show[n - 1] + i) / 2) && (n === show.length - 1 || j <= (i + show[n + 1]) / 2)),
      }));
    });
>>>>>>> feat/detail-pages

    const levelled = parts.map((part) => {
      const ranks = part.of.map((i) => points[i].rank!), middle = part.of[part.of.length >> 1];
      const rank = part.of.at(-1) === last ? points[last].rank! : ranks.includes(best) ? best : part.of[0] === 0 ? points[0].rank! : ranks.toSorted((a, b) => a - b)[ranks.length >> 1];
      const point = part.of.filter((i) => points[i].rank === rank).reduce((a, b) => (Math.abs(b - middle) < Math.abs(a - middle) ? b : a));
      const weight = part.show === last ? 5 : part.show === 0 ? 4 : part.show === peak ? 3 : part.show === end ? 2 : part.show === start ? 1 : 0;
      return { ...part, rank, y: top(rank), point, weight };
    });
    // A rank that lasts says its figure once: where it starts, or today when it lasts until then
    const said = levelled.map((part, n) => (end === last && levelled.slice(n).every(({ rank }) => rank === part.rank) ? n === levelled.length - 1 : part.rank !== levelled[n - 1]?.rank));
    // Those that do not fit give up their figure, the least important first, and keep a short level
    const need = levelled.map((_, n) => (said[n] ? room : short)), sum = () => need.reduce((a, b) => a + b);
    for (const { n } of levelled.map(({ weight }, n) => ({ n, weight })).sort((a, b) => a.weight - b.weight)) if (sum() > all) need[n] = Math.min(short, all / need.length);
    levelled.forEach((part, n) => { if (n) part.from = levelled[n - 1].to; part.to = n < levelled.length - 1 ? Math.max(part.to, part.from + need[n]) : run.to; });
    for (let n = levelled.length - 1; n > 0; n--) levelled[n].from = levelled[n - 1].to = Math.min(levelled[n].from, levelled[n].to - need[n]);

    const y = levelled[0].y;
    if (run.guessed && before) picture.guessed += `M${fine(before.x)} ${before.y}${curve(before.x, run.from, before.y, y)}V${y + THICK}${curve(run.from, before.x, y + THICK, before.y + THICK)}Z`;
    let upper = `M${fine(run.from)} ${y}`, lower = "";
    levelled.forEach((part, n) => {
      const next = levelled[n + 1], bottom = part.y + THICK;
      if (!next) { picture.band += `${upper}H${fine(part.to)}V${bottom}${lower}H${fine(run.from)}Z`; before = { x: run.to, y: part.y }; return; }
      const half = Math.min(wide * 0.42, (part.to - part.from) * 0.45, (next.to - next.from) * 0.45), x0 = part.to - half, x1 = part.to + half;
      upper += `H${fine(x0)}${curve(x0, x1, part.y, next.y)}`;
      lower = `H${fine(x1)}${curve(x1, x0, next.y + THICK, bottom)}${lower}`;
    });

    levelled.forEach((part, n) => {
      picture.kept.push(points[part.point]);
      if (!said[n] || part.to - part.from < room - 0.01) return;
      // The figure keeps away from the steeper of its bends, but not towards the edge of the screen
      const left = levelled[n - 1], right = levelled[n + 1], steeper = (left ? Math.abs(part.y - left.y) : 0) - (right ? Math.abs(part.y - right.y) : 0);
      const most = left && right ? 0.16 : part.from > 0 && part.to < 1000 ? 0.1 : 0;
      picture.ranks.push({ x: (part.from + part.to) / 2 + (wide * most * steeper) / (1000 - THICK), y: part.y + THICK / 2, text: String(part.rank) });
    });
    if (end !== last && points[end + 1].rank === null) picture.kept.push(points[end + 1]);
  }
  return picture;
}
