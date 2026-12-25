import { day } from "./bands";

/** One saved list: the rank on it, or null when the artist, song or album was not on it. */
export interface Point { at: string; rank: number | null; /** There is no list from this date: nobody knows. */ unknown?: boolean }

/** The saved lists without one of today, which gives way to the live list: it may be half saved, or older than the one on the page. */
export const beforeToday = <T extends { at: string }>(saved: T[], now: string): T[] => saved.filter(({ at }) => at.slice(0, 10) < now.slice(0, 10));

/** The saved lists and then today's, which is on Spotify before we have saved it. */
export function withToday(saved: Point[], rank: number | null, now = new Date().toISOString()): Point[] {
  return [...beforeToday(saved, now), { at: now, rank }];
}

/**
 * What there is room to draw, from its first list on: the last `months`, or the months it was on the lists when that was longer ago.
 * The month after it left is there too, so that its end is seen to be one.
 */
export function recent(points: Point[], months: number): Point[] {
  const seen = points.findLastIndex(({ rank }) => rank !== null);
  if (seen < 0) return points;
  const since = (iso: string) => { const date = new Date(iso); date.setUTCMonth(date.getUTCMonth() - months); return date.getTime(); };
  let end = points.length - 1, from = since(points[end].at);
  if (Date.parse(points[seen].at) < from) {
    const month = Date.parse(points[seen].at) + 30 * DAY;
    end = Math.max(seen + 1, points.findLastIndex(({ at }) => Date.parse(at) <= month));
    from = since(points[seen].at);
  }
  const shown = points.slice(0, end + 1).filter(({ at }) => Date.parse(at) >= from);
  return shown.slice(shown.findIndex(({ rank }) => rank !== null));
}

/** One printed piece, cut straight off at both ends: its path goes on a little past them. */
export interface Piece { from: number; to: number; path: string }

/** Everything here is in a picture of 1000 by 1000. */
export interface HistoryPicture {
  /** The stays broad enough to be seen, and always the last one and the best. A short absence is no break. */
  band: Piece[];
  /** Between the pieces, and where there is room for words over lists that it really was off. */
  off: Piece[];
  offAt?: { x: number; y: number };
  /** Where no list was saved for a long time: the band is only guessed. */
  guessed: Piece[];
  /** The figures in the band: every piece with room for one has one. */
  ranks: { x: number; y: number; text: string }[];
  /** The part of the height that the band takes: nothing is left empty above or under it. */
  top: number;
  high: number;
  /** How far along the picture each point is. */
  at: number[];
  /** One point for each level of the drawing. */
  kept: Point[];
}

/** How broad the band is, of the height of the picture. */
export const THICK = 300;
const DAY = 86_400_000;
/** What one more level must save: so much nearer its dates, for as long as a level. */
const WORTH = 60;
/** How far a date may be from its level and still be near it. A level should have three quarters of its dates near: each one that is missing costs so much more. */
const NEAR = 100, BAD = 1000;
/** The least that the scale holds, so that a history of a few ranks is not blown up: from 1 to 4, or from 40 to 67. */
const FLAT = 0.5;
const round = Math.round;

/** The names of the months along the picture, always as many months apart and at least `gap`. Every January is among them and says its year, and so does the oldest. Where only one name has room the first and last date do instead. */
export function monthsOf(points: Point[], gap: number): { x: number; text: string }[] {
  const start = Date.parse(points[0].at), length = Math.max(1, Date.parse(points.at(-1)!.at) - start), first = new Date(start);
  const every = [1, 2, 3, 4, 6, 12, 24, 36, 60, 120].find((months) => (months * 30.4 * DAY * 1000) / length >= gap) ?? 240, names: { x: number; text: string }[] = [];
  for (let month = Math.ceil((first.getUTCFullYear() * 12 + first.getUTCMonth() + 1) / every) * every; ; month += every) {
    const date = new Date(Date.UTC(0, month % 12)), x = (1000 * (date.setUTCFullYear(Math.floor(month / 12)) - start)) / length;
    if (x > 1000 - gap * 0.55) break;
    const year = date.getUTCFullYear(), name = date.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
    if (x > gap * (names.length || !(month % 12) ? 0.55 : 0.75)) names.push({ x, text: !(month % 12) ? String(year) : names.length ? name : `${name} ${year}` });
  }
  if (names.length > 1) return names;
  return points.length < 2 ? [{ x: 500, text: day(points[0].at, "short") }] : [{ x: 0, text: day(points[0].at, "short") }, { x: 1000, text: day(points.at(-1)!.at, "short") }];
}

/** Ranks that say about the same: two apart, in the top ten one. */
const close = (a: number, b: number) => Math.abs(a - b) <= (Math.min(a, b) > 10 ? 2 : 1);

/**
 * One band through all saved lists, oldest first: time runs evenly from left to right, and the height at a date is the rank held around then.
 * Each stay is drawn as the levels that lie nearest its ranks, at most about `levels` in the whole picture, each at the median of its own dates. A peak or a dip too brief for a level and both its bends is not drawn, and a stay without room for bends is level.
 * Where today's list holds it the band ends at today's rank, with one more bend when that is another than it held before: the only level that may be wider than its own dates.
 * The best four weeks are always drawn, at the rank held then: only the saved lists choose them, never what fits.
 * Every other figure is only printed where the list under it says so.
 * While it is off the list the band goes on unprinted at the height where it left. An absence of less than about four weeks is no break. A stay broad enough to be seen, about three weeks where the picture is full, is always printed, without a figure where it has no room for one. Only shorter ones are left out. The list for screen readers has them all.
 * `broad` is how far the band reaches along the picture where it stands on end, which depends on the shape of the screen.
 */
export function drawHistory(points: Point[], levels: number, broad: number): HistoryPicture {
  const time = points.map(({ at }) => Date.parse(at)), length = Math.max(1, time.at(-1)! - time[0]);
  const at = time.map((t) => (1000 * (t - time[0])) / length), wide = 1000 / levels, last = points.length - 1;
  const seen = [...new Set(points.flatMap(({ rank }) => rank ?? []))].sort((a, b) => a - b);
  // The top of the list gets the most height, because a step there means more
  const best = seen[0], scale = (rank: number) => Math.log(rank + 3), reach = Math.max(FLAT, scale(seen.at(-1)!) - scale(best));
  const top = (rank: number) => round(((scale(rank) - scale(best)) / reach) * (1000 - THICK));
  /** Not worth a step: they say about the same, and stand at about the same height. */
  const same = (a: number, b: number) => close(a, b) && Math.abs(top(a) - top(b)) <= NEAR;
  const heights = seen.map(top), rankAt = (i: number) => points[i].rank!, typical = (of: number[]) => of.map(rankAt).sort((a, b) => a - b)[(of.length - 1) >> 1];

  // What things measure along the picture: a figure and the air beside it, the least cut (3 px on the narrowest screen) and level, an absence that is no break, about four weeks, and a stay that is seen as a band, about three
  const air = wide * 0.17, figureOf = (rank: number) => wide * 0.325 * String(rank).length, cut = wide * 0.07, short = wide * 0.14, brief = wide * 0.5, visible = wide * 0.37;

  const gaps = time.slice(1).map((t, i) => t - time[i]).sort((a, b) => a - b), long = Math.max(21 * DAY, 3 * (gaps[gaps.length >> 1] ?? 0));
  // One run for each stay. The band goes on over a short absence, but not over a long time without saved lists: there it is only guessed
  interface Run { of: number[]; from: number; to: number; guessed: boolean; /** The least it is printed for. */ least: number }
  const all: Run[] = [];
  points.forEach(({ rank }, i) => {
    if (rank === null) return;
    const before = all.at(-1)?.of.at(-1) ?? -1, guessed = i > 0 && before === i - 1 && time[i] - time[before] > long;
    if (before < 0 || guessed || (before < i - 1 && at[i] - at[before] >= brief)) all.push({ of: [], from: at[i], to: 0, guessed, least: 0 });
    all.at(-1)!.of.push(i);
    all.at(-1)!.to = i === last ? 1000 : at[i];
  });
  // The best stay of four weeks or more, the oldest of those that were as good. Only the saved lists choose it, so that it is there whatever has room, and one more list does not take it away
  let peak: { of: number[]; rank: number; mean: number; from: number; to: number } | undefined;
  for (const { of } of all) for (let i = 0, end = 0; i < of.length; i++) {
    while (end < of.length && time[of[end]] - time[of[i]] < 28 * DAY) end++;
    if (end === of.length) break;
    const own = of.slice(i, end + 1), rank = typical(own), mean = own.reduce((sum, one) => sum + rankAt(one), 0) / own.length;
    if (!peak || rank < peak.rank || (rank === peak.rank && mean < peak.mean)) peak = { of, rank, mean, from: at[of[i]], to: at[of[end]] };
  }

  /** Whether this stay ends today at another rank than its best: then it needs both. */
  const falls = ({ of }: Run) => peak?.of === of && of.at(-1) === last && !same(peak.rank, rankAt(last)) && of.some((i) => at[i] > peak!.to && rankAt(i) > peak!.rank && !same(rankAt(i), peak!.rank));
  /** The room for its figure, or for both. */
  const roomOf = (run: Run) => (figureOf(Math.max(...run.of.map(rankAt))) + 2 * air) * (falls(run) ? 2 : 1) + (falls(run) ? wide * 0.2 : 0);
  const highest = all.reduce<Run | undefined>((a, b) => (a && Math.min(...a.of.map(rankAt)) <= Math.min(...b.of.map(rankAt)) ? a : b), undefined);
  // The last stay and the best get the room for their figure. Any other that is broad enough to be seen is there without one, or the band would say that it was off the list
  const runs: Run[] = [];
  for (const run of all.toReversed()) {
    const next = runs[0], room = roomOf(run), kept = run === all.at(-1) || run.of === (peak ?? highest)?.of, length = run.to - run.from;
    const most = run.of.at(-1) === last ? 1000 : next ? next.from - (run.of.at(-1)! + 1 === next.of[0] ? 0 : cut) : 1000 - wide * 0.2;
    if (!kept && length < visible) continue;
    // Next to one that was given room it is shorter, and only then earlier
    run.least = kept || length >= room ? room : visible;
    run.to = Math.min(most, Math.max(run.to + (run === all.at(-1) ? 0 : Math.max(0, run.least - length) / 2), run.least));
    run.from = Math.max(0, Math.min(run.from, run.to - run.least));
    runs.unshift(run);
  }
  runs.forEach((run, n) => {
    const before = runs[n - 1], least = !before ? 0 : before.of.at(-1) === run.of[0] - 1 ? before.to : before.to + cut;
    run.guessed &&= before?.of.at(-1) === run.of[0] - 1;
    // The best one may push those after it aside
    run.from = Math.max(run.from, least);
    run.to = Math.max(run.to, run.from + run.least);
  });

  const picture: HistoryPicture = { band: [], off: [], guessed: [], ranks: [], top: 0, high: 1000, at, kept: [] };
  const fine = (x: number) => round(x * 10) / 10;
  // A bend of `half` to both sides. Its two edges are the same curve, the steeper the further apart along the picture, so that at right angles the band never has less than 0.8 of its breadth
  const apart = (half: number, step: number) => { const lean = Math.atan2((Math.abs(step) * broad) / THICK, half); return (broad * Math.max(0, 0.8 - Math.cos(lean))) / Math.sin(lean); };
  /** The least that a bend reaches to one side, still smooth. */
  const reaches: number[] = [], reachOf = (step: number, squeeze = 0) => { const half = broad * (squeeze < 2 ? 0.18 : 0.1); return (reaches[Math.abs(step) * 3 + squeeze] ??= half + apart(half, step) / 2); };
  /** The room that a level needs for the bends to the levels before and after it, which are so much lower. A stair between two has room for its figure, or it is part of the bend. */
  const need = (before: number, after: number, squeeze: number) => {
    const left = before && reachOf(before, squeeze), right = after && reachOf(after, squeeze);
    return !left || !right ? left + right + (squeeze < 2 ? short : 0) : before > 0 === after > 0 ? left + right + broad * 0.2 : wide * 0.8;
  };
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
  /** How high an edge is at `x`. */
  const heightAt = (lines: Line[], x: number, level: number) => {
    const line = lines.findLast(({ x0 }) => x0 < x);
    if (!line || x >= line.x1) return line ? line.y1 : lines[0]?.y0 ?? level;
    let from = 0, to = 1;
    for (let i = 0; i < 12; i++) { const t = (from + to) / 2; if (1.5 * t - 1.5 * t * t + t ** 3 < (x - line.x0) / (line.x1 - line.x0)) from = t; else to = t; }
    return line.y0 + (line.y1 - line.y0) * from * from * (3 - 2 * from);
  };
  const outline = (from: number, to: number, first: number, end: number, above: Line[], below: Line[]) => {
    const mid = ({ x0, x1 }: Line) => fine((x0 + x1) / 2);
    const upper = above.map((one) => `H${fine(one.x0)}C${mid(one)} ${one.y0} ${mid(one)} ${one.y1} ${fine(one.x1)} ${one.y1}`).join("");
    const lower = below.toReversed().map((one) => `H${fine(one.x1)}C${mid(one)} ${one.y1} ${mid(one)} ${one.y0} ${fine(one.x0)} ${one.y0}`).join("");
    return { from: fine(from), to: fine(to), path: `M${fine(from - 2 * broad)} ${first}${upper}H${fine(to + 2 * broad)}V${end + THICK}${lower}H${fine(from - 2 * broad)}Z` };
  };

  interface Stand { from: number; to: number; rank: number; y: number; /** Of the best stay: the room for its figure. */ least: number }
  /** The levels that lie nearest the ranks of a stay: of all ways to part it, the one with the least distance from its dates, where one more level must be worth it and every bend has room. */
  const standsOf = (run: Run, squeeze = 0): Stand[] => {
    const { of, from, to } = run;
    // Its cells are the same days whatever was saved last, or every new list would part it a little differently
    const step = Math.max(1, round((wide * length) / 8000 / DAY)) * DAY, size = (1000 * step) / length, x = [from];
    for (let t = Math.floor((time[0] + (from * length) / 1000) / step + 1.5) * step; (1000 * (t - time[0])) / length < to - size / 2; t += step) x.push((1000 * (t - time[0])) / length);
    const cells = x.push(to) - 1, cellOf = (at: number) => Math.max(0, Math.min(cells - 1, x.findLastIndex((one) => one <= at))), today = of.at(-1) === last ? rankAt(last) : 0;
    // Where there is little room for the best stay, first today's figure comes close to its bend, and then the bends get shorter
    const lastOf = (step: number) => squeeze ? Math.max(reachOf(step, squeeze) + (squeeze < 2 ? short : 0), figureOf(today) + 2 * air) : reachOf(step) + figureOf(today) + 2 * air;
    // The level of the best stay is over the middle of it, or as near to that as the landing lets it
    const apiece = falls(run), held = peak?.of === of && (!today || apiece || of.some((i) => at[i] > peak!.to && rankAt(i) > peak!.rank && !same(rankAt(i), peak!.rank))) && squeeze < 3 ? peak : undefined;
    const over = held && Math.min((held.from + held.to) / 2, apiece ? to - lastOf(top(held.rank) - top(today)) - size : to), hold = over === undefined ? -1 : cellOf(over);
    if (held && squeeze < 2 && over! < held.from) return standsOf(run, squeeze + 1);
    // How many of its dates before each cell had a rank better than each
    const counts = Array.from({ length: cells + 1 }, () => new Uint32Array(seen.length + 1));
    for (const i of of) counts[cellOf(at[i]) + 1][seen.indexOf(rankAt(i)) + 1]++;
    for (const one of counts) for (let n = 1; n < one.length; n++) one[n] += one[n - 1];
    for (let c = 1; c <= cells; c++) for (let n = 0; n <= seen.length; n++) counts[c][n] += counts[c - 1][n];
    // And how high those stood together
    const sums = counts.map((one) => { let sum = 0; return Float64Array.from(one, (_, n) => (n ? (sum += (one[n] - one[n - 1]) * heights[n - 1]) : 0)); });
    const each = (to - from) / of.length, first = heights.map((y) => heights.findIndex((one) => one >= y - NEAR)), after = heights.map((y) => heights.findLastIndex((one) => one <= y + NEAR) + 1);
    interface Part extends Stand { cost: number; step: number; room: number; before?: Part }
    const ends: Part[][] = Array.from({ length: cells + 1 }, () => []), better = new Uint32Array(seen.length + 1); // of a level's own dates, those with a rank better than each
    for (let end = 1; end <= cells; ends[end++].sort((a, b) => a.cost - b.cost)) for (let start = 0; start < end; start++) {
      const room = x[end] - x[start], upTo = counts[end], less = counts[start], all = upTo[seen.length] - less[seen.length];
      if (!all || (start && !ends[start].length) || (room < wide * 0.4 && (start || end < cells))) continue;
      for (let m = 0; m <= seen.length; m++) better[m] = upTo[m] - less[m];
      let n = 0;
      while (better[n + 1] * 2 < all) n++;
      const nearTo = (m: number) => better[after[m]] - better[first[m]];
      let near = nearTo(n);
      // Between two groups of ranks the median may lie near neither: then it goes to the larger one, if that is most of them
      if (near < all * 0.75) for (let m = 0; m < seen.length; m++) { const other = nearTo(m); if (other > near && other >= all * 0.75 && better[m + 1] > better[m]) { n = m; near = other; } }
      // The one over the best stay is at its rank
      const best = held && start <= hold && hold < end ? held : undefined;
      if (best) { n = seen.indexOf(best.rank); near = nearTo(n); }
      // No other is above it in those weeks
      else if (held && hold >= 0 && seen[n] < held.rank && x[start] >= held.from - size && x[end] <= held.to + size) continue;
      // The last one is today's rank. Where its dates say something else it is a landing: just the room for a bend and the figure
      const ending = end === cells && today, landing = ending && !same(seen[n], today);
      if (best && ending && apiece) continue;
      if (ending) { n = seen.indexOf(today); near = nearTo(n); }
      const y = heights[n], least = best ? figureOf(seen[n]) + 2 * air : 0;
      let own = landing ? 0 : BAD * Math.max(0, all * 0.75 - near);
      // The distance of its dates from it: those above it, and those below
      const above = sums[end][n] - sums[start][n], every = sums[end][seen.length] - sums[start][seen.length];
      own = (own + y * (2 * better[n] - all) - 2 * above + every) * each;
      const fits = (step: number) => !ending ? end < cells || room >= Math.max(least, need(-step, 0, squeeze)) : room >= lastOf(step) && (!landing || room - size < lastOf(step));
      // They stand with the cheapest first
      const found = ends[start].find((one) => fits(y - one.y) && !same(one.rank, seen[n]) && one.room >= Math.max(one.least, need(-one.step, y - one.y, squeeze)) + (landing && !one.least && one.step * (one.y - y) > 0 ? wide * 0.3 : 0));
      // A landing over a whole stay only where there is no room for anything else
      const cost = found ? found.cost + own + WORTH * wide : landing ? 1e12 : own;
      if (start && !found) continue;
      const step = found ? y - found.y : 0;
      ends[end].push({ from: found?.to ?? from, to: x[end], rank: seen[n], y, cost, step, room, least, before: found });
    }
    if (!ends[cells].length) return standsOf(run, squeeze + 1);
    const stands: Stand[] = [];
    for (let part: Part | undefined = ends[cells][0]; part; part = part.before) stands.unshift({ from: part.from, to: part.to, rank: part.rank, y: part.y, least: part.least });
    return stands;
  };

  let before: { x: number; y: number } | undefined, widest = wide * 2.3;
  /** The unprinted band between two pieces, level as far as `level`. */
  const bare = (pieces: Piece[], from: number, to: number, y: number, bend: Bend[], level: number) => {
    if (to - from < 0.1) return;
    pieces.push(outline(from, to, y, bend[0]?.to ?? y, edge(bend, 0), edge(bend, THICK)));
    // The words stand in the longest time that it was off every list, also those of a stay too short to be drawn
    if (pieces === picture.off) for (let i = 0, since = -1; i <= last; i++) {
      if (points[i].rank !== null || points[i].unknown) { since = -1; continue; }
      if (since < 0 || time[i] - time[i - 1] > long) since = i;
      const start = Math.max(from, at[since]), end = Math.min(level, at[i]);
      if (end - start > widest) { widest = end - start; picture.offAt = { x: (start + end) / 2, y: y + THICK / 2 }; }
    }
  };
  // The longest bend that stays clear of the figures, the cuts and the next bend. A large jump gets a longer one
  const longest = (step: number, fits: (half: number, apart: number) => boolean) => { let half = wide * (0.45 + (0.5 * Math.abs(step)) / THICK); while (half > wide * 0.08 && !fits(half, apart(half, step) / 2)) half *= 0.92; return half; };
  /** The bends of a stay, and its figures: those that the lists under them bear out, else the one with the most room. */
  const drawn = (run: Run, stands: Stand[]) => {
    const end = run.of.at(-1)!, y = stands[0].y, low = stands.at(-1)!.y;
    const bends = stands.slice(1).map((next, n): Bend => {
      const step = stands[n].y - next.y;
      return {
        x: next.from, from: stands[n].y, to: next.y,
        half: longest(step, (half, away) => [n, n + 1].every((m) => {
          const { from, to, rank } = stands[m], inner = m > 0 && m < stands.length - 1, other = stands[m === n ? n - 1 : n + 2];
          const mine = reachOf(step), room = (to - from) * (inner ? mine / (mine + reachOf(other.y - stands[m].y)) : 1), free = (to - from - figureOf(rank) - air) / (inner ? 2 : 1) - (inner ? 0 : air * 0.5);
          const stairs = inner && (other.y - stands[m].y) * (stands[m === n ? n + 1 : n].y - stands[m].y) < 0;
          return half + (stairs ? 0 : away) <= room && (free < wide * 0.08 || half - away <= free);
        })),
      };
    });
    const above = edge(bends, 0), below = edge(bends, THICK);
    const figures = stands.map(({ from, to, rank, y: high, least }, n) => {
      const half = figureOf(rank) / 2, today = end === last && n === stands.length - 1, middle = (from + to) / 2;
      const first = from + half + air, room = to - half - air - first, steps = Math.ceil(room / (wide / 16)) || 1;
      let place = today ? to - half - air : undefined, away = Infinity;
      if (!today) for (let i = 0; room >= -0.01 && i <= steps; i++) {
        const x = first + (room * i) / steps;
        if (Math.abs(x - middle) >= away) continue;
        // Wholly in the band, and over lists that say the same
        if (![x - half - air, x + half + air].every((x) => heightAt(above, x, y) <= high + THICK / 2 - 95 && heightAt(below, x, y + THICK) >= high + THICK / 2 + 95)) continue;
        let read = 0, near = 0, all = 0;
        at.forEach((one, i) => {
          if (Math.abs(one - x) < Math.abs(at[read] - x)) read = i;
          if (Math.abs(one - x) <= half) { all++; if (points[i].rank !== null && close(rankAt(i), rank)) near++; }
        });
        const so = points[read].rank !== null && Math.abs(rankAt(read) - rank) <= (rank > 10 ? 1 : 0) && near * 2 >= all;
        // Else the figure is only for the best stay, as near to its lists as there is room, and for a piece without any other
        const far = so ? Math.abs(x - middle) : 1000 + Math.abs(x - (least ? (peak!.from + peak!.to) / 2 : middle));
        if (far < away) { place = x; away = far; }
      }
      return { x: place ?? middle, y: high + THICK / 2, text: String(rank), sure: today || away < 1000 || (least > 0 && place !== undefined), room: place === undefined ? 0 : to - from };
    });
    const sure = figures.filter((one) => one.sure), shown = sure.length ? sure : figures.filter(({ room }) => room).sort((a, b) => b.room - a.room).slice(0, 1);
    return { run, stands, y, low, above, below, shown };
  };
  const plans = runs.map((run) => {
    const stands = standsOf(run), plan = drawn(run, stands);
    // Where no level has room for its figure, it is one level
    return plan.shown.length ? plan : drawn(run, [{ from: run.from, to: run.to, rank: typical(run.of), y: top(typical(run.of)), least: 0 }]);
  }), tops = plans.flatMap(({ stands }) => stands.map(({ y }) => y));
  if (tops.length) { picture.top = Math.min(...tops); picture.high = Math.max(...tops) + THICK - picture.top; }
  for (const { run, y, low, above, below, shown } of plans) {
    if (before) {
      // Off the list it stays where it was, and bends just before it is back, if it can leave room for the words. Where there is no room for a smooth bend it stays level
      const { x, y: was } = before, room = run.from - x, step = was - y;
      const within = (space: number) => { const half = longest(step, (half, away) => half + away <= space); return step && half >= broad * 0.3 ? half : 0; };
      const half = run.guessed ? within(room / 2) : within((room - wide * 2.4) / 2) || within(room / 3), reach = half + apart(half, step) / 2;
      const bend = half ? [{ x: run.from - (run.guessed ? room / 2 : reach), from: was, to: y, half }] : [];
      bare(run.guessed ? picture.guessed : picture.off, x, run.from, was, bend, bend.length ? run.from - 2 * reach : run.from);
    }
    else if (run.from > 0) bare(picture.off, 0, run.from, y, [], run.from);
    before = { x: run.to, y: low };
    picture.band.push(outline(run.from, run.to, y, low, above, below));
    picture.ranks.push(...shown.map(({ x, y, text }) => ({ x, y, text })));
  }

  // The list for screen readers has what each stay came in at, was best at and left at, also where there was no room to draw it
  const told = new Set([last]);
  points.forEach(({ rank }, i) => { if (rank === null ? points[i - 1]?.rank : !i || points[i - 1].rank === null) told.add(i); });
  for (const { of } of all) told.add(of.reduce((a, b) => (rankAt(b) < rankAt(a) ? b : a)));
  for (const { run: { of }, stands } of plans) for (const { from, to, rank } of stands) {
    const own = of.filter((i) => rankAt(i) === rank), middle = (from + to) / 2;
    if (own.length) told.add(own.reduce((a, b) => (Math.abs(at[b] - middle) < Math.abs(at[a] - middle) ? b : a)));
  }
  picture.kept = seen.length ? [...told].sort((a, b) => a - b).map((i) => points[i]) : [];
  if (before && points[last].rank === null) bare(points[last].unknown ? picture.guessed : picture.off, before.x, 1000, before.y, [], 1000);

  return picture;
}
