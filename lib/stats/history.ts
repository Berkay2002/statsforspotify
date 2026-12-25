import { day } from "./bands";

/** One saved list: the rank on it, or null when the artist, song or album was not on it. */
export interface Point { at: string; rank: number | null }

/** The saved lists and then today's, which is on Spotify before we have saved it. A list saved today gives way: it may be half saved, or older than the one on the page. */
export function withToday(saved: Point[], rank: number | null, now = new Date().toISOString()): Point[] {
  return [...saved.filter(({ at }) => at.slice(0, 10) < now.slice(0, 10)), { at: now, rank }];
}

/** One printed piece, cut straight off at both ends: its path goes on a little past them. */
export interface Piece { from: number; to: number; path: string }

/** Everything here is in a picture of 1000 by 1000. */
export interface HistoryPicture {
  /** Between two pieces it was off the list. */
  band: Piece[];
  /** Where no list was saved for a long time: the band is only guessed. */
  guessed: Piece[];
  /** The figures in the band, and `beside` it the one that must be there but has no room in it. */
  ranks: { x: number; y: number; text: string; beside?: boolean }[];
  /** How far along the picture each point is. */
  at: number[];
  /** One point for each level of the drawing. */
  kept: Point[];
}

/** How broad the band is, of the height of the picture. */
export const THICK = 300;
const DAY = 86_400_000;
const round = Math.round;

/** The names of the months along the picture, always as many months apart and at least `gap`. Every January is among them, and says its year. Under two months the first and last date do instead. */
export function monthsOf(points: Point[], gap: number): { x: number; text: string }[] {
  const start = Date.parse(points[0].at), length = Math.max(1, Date.parse(points.at(-1)!.at) - start), first = new Date(start);
  const every = [1, 2, 3, 4, 6, 12, 24, 36, 60, 120].find((months) => (months * 30.4 * DAY * 1000) / length >= gap) ?? 240, names: { x: number; text: string }[] = [];
  for (let month = Math.ceil((first.getUTCFullYear() * 12 + first.getUTCMonth() + 1) / every) * every; ; month += every) {
    const date = new Date(Date.UTC(0, month % 12)), x = (1000 * (date.setUTCFullYear(Math.floor(month / 12)) - start)) / length;
    if (x > 1000 - gap * 0.55) break;
    if (x > gap * 0.55) names.push({ x, text: month % 12 ? date.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }) : String(date.getUTCFullYear()) });
  }
  if (names.length > 1 || length > 60 * DAY) return names;
  return points.length < 2 ? [{ x: 500, text: day(points[0].at, "short") }] : [{ x: 0, text: day(points[0].at, "short") }, { x: 1000, text: day(points.at(-1)!.at, "short") }];
}

/**
 * One band through all saved lists, oldest first: time runs evenly from left to right, and the rank is the height.
 * It stands level at most about `levels` times, each on a rank it really had then, so thousands of points are no more to draw than ten.
 * An absence is always a cut, and the band never lies over a date when it was off the list. Each stay begins and ends at the rank it came in and left at.
 * The band is as broad in a bend as on a level, so a peak needs room for both its sides: the smallest turns give way first, then figures. In a stay too short for both sides of its best rank, it is one solid hill up to it. Today's rank always has its figure.
 * `broad` is how far the band reaches along the picture where it stands on end, which depends on the shape of the screen.
 */
export function drawHistory(points: Point[], levels: number, broad: number): HistoryPicture {
  const time = points.map(({ at }) => Date.parse(at)), length = Math.max(1, time.at(-1)! - time[0]);
  const at = time.map((t) => (1000 * (t - time[0])) / length), wide = 1000 / levels, last = points.length - 1;
  const seen = points.flatMap(({ rank }) => (rank === null ? [] : [rank]));
  // The top of the list gets the most height, because a step there means more
  const best = Math.min(...seen), scale = (rank: number) => Math.log(rank + 3), reach = scale(Math.max(...seen, best + 6)) - scale(best);
  const top = (rank: number) => round(((scale(rank) - scale(best)) / reach) * (1000 - THICK)), peak = points.findIndex(({ rank }) => rank === best);

  // What things measure along the picture, on the narrowest screens it is drawn for: a figure and the air beside it, the least stay, cut and level
  const air = wide * 0.17, figureOf = (rank: number) => wide * 0.325 * String(rank).length, least = wide * 0.18, cut = 8, short = wide * 0.14;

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
  runs.forEach((run, n) => {
    // A stay of a day or two is drawn wider, but never over the lists beside it, and the absence between two stays stays a cut
    const first = run.of[0], end = run.of.at(-1)!, more = Math.max(0, least - (run.to - run.from));
    const free = (gap: number, away: number) => Math.max(0, gap - Math.max(Math.min(0.5, gap * 0.3), (cut - away) / 2));
    const left = first ? free(at[first] - at[first - 1], n ? at[first - 1] - at[Math.min(first - 1, runs[n - 1].of.at(-1)! + 1)] : cut) : 0;
    const right = end < last ? free(at[end + 1] - at[end], n < runs.length - 1 ? at[Math.max(end + 1, runs[n + 1].of[0] - 1)] - at[end + 1] : cut) : 0;
    const after = Math.min(right, Math.max(more / 2, more - left));
    run.from -= Math.min(left, more - after);
    run.to += after;
  });
  runs.slice(1).forEach((run, n) => {
    // And a short absence takes a little of the stays beside it, so that it can be seen
    const before = runs[n], less = run.guessed ? 0 : Math.max(0, cut - (run.from - before.to)) / 2;
    before.to -= Math.min(less, Math.max(0, before.to - before.from - least));
    run.from += Math.min(less, Math.max(0, run.to - run.from - least));
  });

  const picture: HistoryPicture = { band: [], guessed: [], ranks: [], at, kept: [] };
  const fine = (x: number) => round(x * 10) / 10;
  // A bend of `half` to both sides. Its two edges are the same curve, the steeper the further apart along the picture, so that at right angles the band never has less than 0.8 of its breadth
  const apart = (half: number, step: number) => { const lean = Math.atan2((Math.abs(step) * broad) / THICK, half); return (broad * Math.max(0, 0.8 - Math.cos(lean))) / Math.sin(lean); };
  /** The least that a bend reaches to one side, still smooth. */
  const reachOf = (step: number) => broad * 0.18 + apart(broad * 0.18, step) / 2;
  interface Bend { x: number; half: number; from: number; to: number }
  interface Line { x0: number; x1: number; y0: number; y1: number }
  const edge = (bends: Bend[], down: number): Line[] => {
    const lines = bends.map(({ x, half, from, to }) => {
      const at = x + ((down ? 1 : -1) * Math.sign(from - to) * apart(half, from - to)) / 2;
      return { x0: at - half, x1: at + half, y0: from + down, y1: to + down };
    });
    // Two that would cross meet halfway
    lines.slice(1).forEach((next, n) => { if (next.x0 < lines[n].x1) next.x0 = lines[n].x1 = (next.x0 + lines[n].x1) / 2; });
    return lines;
  };
  const outline = (from: number, to: number, first: number, end: number, above: Line[], below: Line[]) => {
    const mid = ({ x0, x1 }: Line) => fine((x0 + x1) / 2);
    const upper = above.map((one) => `H${fine(one.x0)}C${mid(one)} ${one.y0} ${mid(one)} ${one.y1} ${fine(one.x1)} ${one.y1}`).join("");
    const lower = below.toReversed().map((one) => `H${fine(one.x1)}C${mid(one)} ${one.y1} ${mid(one)} ${one.y0} ${fine(one.x0)} ${one.y0}`).join("");
    return { from: fine(from), to: fine(to), path: `M${fine(from - 2 * broad)} ${first}${upper}H${fine(to + 2 * broad)}V${end + THICK}${lower}H${fine(from - 2 * broad)}Z` };
  };
  let before: { x: number; y: number } | undefined, told = false;
  const boxes: { from: number; to: number; top: number; bottom: number }[] = []; // what is printed, level by level and bend by bend
  for (const run of runs) {
    const start = run.of[0], end = run.of.at(-1)!, all = run.to - run.from;
    // Points that share a level, with where it starts and ends
    let parts: { from: number; to: number; of: number[]; show?: number }[] = [];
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

    const stands = parts.map((part) => {
      const ranks = part.of.map((i) => points[i].rank!), half = part.of[part.of.length >> 1];
      const rank = part.show !== undefined ? points[part.show].rank! : ranks.includes(best) ? best : ranks.toSorted((a, b) => a - b)[ranks.length >> 1];
      const point = part.of.filter((i) => points[i].rank === rank).reduce((a, b) => (Math.abs(b - half) < Math.abs(a - half) ? b : a));
      const weight = part.show === last ? 5 : part.show === peak ? 4 : part.show === 0 ? 3 : part.show === end ? 2 : part.show === start ? 1 : 0;
      return { from: part.from, to: part.to, rank, y: top(rank), point, weight, quiet: false };
    });
    // Levels beside each other on one rank are one level, with one figure
    const join = () => { for (let n = stands.length - 1; n > 0; n--) if (stands[n].rank === stands[n - 1].rank) { const [gone] = stands.splice(n, 1), one = stands[n - 1]; one.to = gone.to; if (gone.weight > one.weight) { one.weight = gone.weight; one.point = gone.point; } } };
    join();
    const step = (n: number, m: number) => Math.abs(stands[n].y - stands[m].y);
    // Room for the figure, for both sides of a peak or a dip, and between a cut and a steep bend
    const need = (n: number) => {
      const [left, right] = [n - 1, n + 1].map((m) => (stands[m] ? Math.sign(stands[m].y - stands[n].y) * reachOf(step(n, m)) : 0));
      return Math.max(stands[n].quiet ? 0 : figureOf(stands[n].rank) + 2 * air, left * right < 0 ? Math.abs(left + right) + broad * 0.2 : Math.abs(left + right) + (left && right ? 0 : short));
    };
    // Today's figure stays wherever its stay is as broad as the figure
    const today = end === last && all >= figureOf(points[last].rank!) + 2 * air ? points[last].rank : null;
    let needs = stands.map((_, n) => need(n));
    for (; needs.reduce((a, b) => a + b) > all; needs = stands.map((_, n) => need(n))) {
      const inner = stands.map((_, n) => n).slice(1, -1), smallest = (some: number[]) => some.reduce((a, b) => (Math.min(step(b, b - 1), step(b, b + 1)) < Math.min(step(a, a - 1), step(a, a + 1)) ? b : a));
      const plain = inner.filter((n) => !stands[n].weight), loud = stands.filter(({ quiet, weight }) => !quiet && (today === null || weight < 5)).sort((a, b) => a.weight - b.weight)[0];
      if (!plain.length && loud) { loud.quiet = true; continue; }
      if (!plain.length && inner.length) break;
      if (!inner.length) { const own = today === null ? 0 : figureOf(today) + 2 * air, sum = needs[0] + needs[1] - own; needs = [((all - own) * needs[0]) / sum, own + ((all - own) * (needs[1] - own)) / sum]; break; }
      const gone = smallest(plain), nearer = step(gone, gone - 1) <= step(gone, gone + 1);
      if (nearer) stands[gone - 1].to = stands[gone].to; else stands[gone + 1].from = stands[gone].from;
      stands.splice(gone, 1);
      join();
      stands.forEach((one) => { one.quiet = false; });
    }
    stands.forEach((one, n) => { if (n) one.from = stands[n - 1].to; one.to = n < stands.length - 1 ? Math.max(one.to, one.from + needs[n]) : run.to; });
    for (let n = stands.length - 1; n > 0; n--) stands[n].from = stands[n - 1].to = Math.min(stands[n].from, stands[n].to - needs[n]);
    const figure = stands.map(({ quiet }, n) => !quiet && needs[n] >= figureOf(stands[n].rank) + 2 * air - 0.01);

    const y = stands[0].y, low = stands.at(-1)!.y;
    // The longest bend that stays clear of the figures, the cuts and the next bend. A large jump gets a longer one
    const longest = (step: number, fits: (half: number, apart: number) => boolean) => { let half = wide * (0.45 + (0.5 * Math.abs(step)) / THICK); while (half > wide * 0.08 && !fits(half, apart(half, step) / 2)) half *= 0.92; return half; };
    const bends = stands.slice(1).map((next, n): Bend => {
      const step = stands[n].y - next.y;
      return {
        x: next.from, from: stands[n].y, to: next.y,
        half: longest(step, (half, away) => [n, n + 1].every((m) => {
          const { from, to, rank } = stands[m], inner = m > 0 && m < stands.length - 1, other = stands[m === n ? n - 1 : n + 2];
          const mine = reachOf(step), room = (to - from) * (inner ? mine / (mine + reachOf(other.y - stands[m].y)) : 1);
          const stairs = inner && (other.y - stands[m].y) * (stands[m === n ? n + 1 : n].y - stands[m].y) < 0;
          return half + (stairs ? 0 : away) <= room && (!figure[m] || half - away <= (to - from - figureOf(rank) - air) / (inner ? 2 : 1) - (inner ? 0 : air * 0.5));
        })),
      };
    });
    if (run.guessed && before) {
      const room = (run.from - before.x) / 2, bend = [{ x: before.x + room, from: before.y, to: y, half: longest(before.y - y, (half, away) => half + away <= room) }];
      picture.guessed.push(outline(before.x, run.from, before.y, y, edge(bend, 0), edge(bend, THICK)));
    }
    before = { x: run.to, y: low };
    for (const { point } of stands) picture.kept.push(points[point]);
    if (end !== last && points[end + 1].rank === null) picture.kept.push(points[end + 1]);

    if (needs.reduce((a, b) => a + b) > all + 0.01) {
      // Only its first, best and last rank are left, and they do not fit beside each other. Below, it goes down at once, or up at the last, so that it stays broad
      const { rank, y: high } = stands[1], side = Math.min(short, all / 24), slope = Math.min(wide * 0.5, all / 6), x0 = run.from + side, x1 = run.to - side;
      picture.band.push(outline(run.from, run.to, y, low, [{ x0, x1: x0 + slope, y0: y, y1: high }, { x0: x1 - slope, x1, y0: high, y1: low }], [{ x0: y < low ? x0 : x1 - slope, x1: y < low ? x0 + slope : x1, y0: y + THICK, y1: low + THICK }]));
      boxes.push({ from: run.from, to: run.to, top: high, bottom: Math.max(y, low) + THICK });
      const room = x1 - x0 - 2 * slope, mid = (x0 + x1) / 2;
      if (today !== null && room >= figureOf(today) + air) {
        // It is printed below the hill too, at the height of today
        const x = y < low ? run.to - air - figureOf(today) / 2 : x1 - slope - (air + figureOf(today)) / 2;
        picture.ranks.push({ x, y: low + THICK / 2, text: String(today) });
        told = true;
        if (low - high < 170 && x - mid < (figureOf(today) + figureOf(rank) + air) / 2) continue;
      }
      // Never a last figure that is not today's
      if (room >= figureOf(rank) + 2 * air && (end !== last || told)) picture.ranks.push({ x: mid, y: high + THICK / 2, text: String(rank) });
      continue;
    }
    picture.band.push(outline(run.from, run.to, y, low, edge(bends, 0), edge(bends, THICK)));
    boxes.push(...stands.map(({ from, to, y }) => ({ from, to, top: y, bottom: y + THICK })), ...bends.map(({ x, half, from, to }) => {
      const far = half + apart(half, from - to) / 2;
      return { from: Math.max(run.from, x - far), to: Math.min(run.to, x + far), top: Math.min(from, to), bottom: Math.max(from, to) + THICK };
    }));
    stands.forEach(({ from, to, rank, y }, n) => {
      if (!figure[n]) return;
      if (end === last && n === stands.length - 1) told = true;
      // In the middle of what is printed on both its sides, with air to a cut. Today's stands at today
      const half = figureOf(rank) / 2, [left, right] = [bends[n - 1], bends[n]].map((bend) => (bend ? bend.half - apart(bend.half, bend.from - bend.to) / 2 : 0));
      picture.ranks.push({ x: Math.min(to - air - half, Math.max(from + air + half, to === 1000 ? 1000 - wide / 2 : 0, (from + left + to - right) / 2)), y: y + THICK / 2, text: String(rank) });
    });
  }

  // Today's figure, or the last one when no other had room
  const here = runs.at(-1), rank = here && points[here.of.at(-1)!].rank;
  if (here && rank && !told && (points[last].rank !== null || !picture.ranks.length)) {
    // Beside the band, in the nearest place where nothing is printed, and after every other figure. One that leaves no such place gives way
    const wideness = figureOf(rank) / 2 + air / 2, high = 90, y = top(rank) + THICK / 2;
    picture.ranks.sort((a, b) => a.x - b.x);
    for (let nearest = Infinity, place = { x: 0, y }; ; picture.ranks.pop()) {
      for (let x = Math.max(wideness, picture.ranks.at(-1)?.x ?? 0); x <= 1000 - wideness; x += 5) for (const at of [y, ...boxes.flatMap(({ top, bottom }) => [top - high - 5, bottom + high + 5])]) {
        const away = Math.abs(x - (here.from + here.to) / 2) + Math.abs(at - y);
        if (away < nearest && at >= high && at <= 1000 - high && boxes.every((box) => x + wideness < box.from || x - wideness > box.to || at + high < box.top || at - high > box.bottom)) { nearest = away; place = { x, y: at }; }
      }
      if (nearest < Infinity) picture.ranks.push({ ...place, text: String(rank), beside: true });
      if (nearest < Infinity || !picture.ranks.length) break;
    }
  }
  return picture;
}
