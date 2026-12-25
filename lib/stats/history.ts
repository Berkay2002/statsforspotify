import { day } from "./bands";

/** One saved list: the rank on it, or null when the artist, song or album was not on it. */
export interface Point { at: string; rank: number | null }

/** The saved lists and then today's, which is on Spotify before we have saved it. A list saved today gives way: it may be half saved, or older than the one on the page. */
export function withToday(saved: Point[], rank: number | null, now = new Date().toISOString()): Point[] {
  return [...saved.filter(({ at }) => at.slice(0, 10) < now.slice(0, 10)), { at: now, rank }];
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
  /** Between two pieces it was off the list, and only there, but for absences too short for a cut. */
  band: Piece[];
  /** While it was off the list, and the middle of the widest one that has room for words. */
  off: Piece[];
  offAt?: { x: number; y: number };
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
/** What one more level must save: so much nearer its dates, for as long as a level. */
const WORTH = 60;
/** How far a date may be from its level and still be near it. A level should have three quarters of its dates near: each one that is missing costs so much more. */
const NEAR = 100, BAD = 1000;
/** The least that the scale holds, so that a history of a few ranks is not blown up: from 1 to 4, or from 40 to 67. */
const FLAT = 0.5;
const round = Math.round;

/** The names of the months along the picture, always as many months apart and at least `gap`. Every January is among them and says its year, and so does the oldest. Under two months the first and last date do instead. */
export function monthsOf(points: Point[], gap: number): { x: number; text: string }[] {
  const start = Date.parse(points[0].at), length = Math.max(1, Date.parse(points.at(-1)!.at) - start), first = new Date(start);
  const every = [1, 2, 3, 4, 6, 12, 24, 36, 60, 120].find((months) => (months * 30.4 * DAY * 1000) / length >= gap) ?? 240, names: { x: number; text: string }[] = [];
  for (let month = Math.ceil((first.getUTCFullYear() * 12 + first.getUTCMonth() + 1) / every) * every; ; month += every) {
    const date = new Date(Date.UTC(0, month % 12)), x = (1000 * (date.setUTCFullYear(Math.floor(month / 12)) - start)) / length;
    if (x > 1000 - gap * 0.55) break;
    const year = date.getUTCFullYear(), name = date.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
    if (x > gap * (names.length || !(month % 12) ? 0.55 : 0.75)) names.push({ x, text: !(month % 12) ? String(year) : names.length ? name : `${name} ${year}` });
  }
  if (names.length > 1 || length > 60 * DAY) return names;
  return points.length < 2 ? [{ x: 500, text: day(points[0].at, "short") }] : [{ x: 0, text: day(points[0].at, "short") }, { x: 1000, text: day(points.at(-1)!.at, "short") }];
}

/** Ranks that say about the same: two apart, in the top ten one. */
const close = (a: number, b: number) => Math.abs(a - b) <= (Math.min(a, b) > 10 ? 2 : 1);

/**
 * One band through all saved lists, oldest first: time runs evenly from left to right, and the height at a date is the rank held around then.
 * Each stay is drawn as the levels that lie nearest its ranks, at most about `levels` in the whole picture, each at the median of its own dates. A peak or a dip too brief for a level and both its bends is not drawn, and a stay without room for bends is level.
 * Where today's list holds it the band ends at today's rank, with one more bend when that is another than it held before: the only level that may be wider than its own dates.
 * Every other figure is only printed where the list under it says so. Today's stands beside the band only where its last piece is too short for it.
 * An absence is a cut. Where a torn band has no room for its pieces and cuts, the shortest absences between pieces of about the same rank close up.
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

  // What things measure along the picture, on the narrowest screens it is drawn for: a figure and the air beside it, the least piece (6 px), cut (3 px) and level
  const air = wide * 0.17, figureOf = (rank: number) => wide * 0.325 * String(rank).length, least = wide * 0.135, cut = wide * 0.07, short = wide * 0.14;

  const gaps = time.slice(1).map((t, i) => t - time[i]).sort((a, b) => a - b), long = Math.max(21 * DAY, 3 * (gaps[gaps.length >> 1] ?? 0));
  // One run for each stay, and one more after a long time without saved lists, where the band is only guessed
  const runs: { of: number[]; from: number; to: number; guessed: boolean }[] = [];
  points.forEach(({ rank }, i) => {
    if (rank === null) return;
    const guessed = i > 0 && points[i - 1].rank !== null && time[i] - time[i - 1] > long;
    if (!i || points[i - 1].rank === null || guessed) runs.push({ of: [], from: 0, to: 0, guessed });
    runs.at(-1)!.of.push(i);
  });
  for (;;) {
    for (const run of runs) {
      const from = run.of[0] ? at[run.of[0]] : 0, to = run.of.at(-1) === last ? 1000 : at[run.of.at(-1)!], size = Math.max(to - from, least);
      run.from = Math.max(0, Math.min(1000 - size, (from + to - size) / 2));
      run.to = run.from + size;
    }
    const tight = runs.slice(1).flatMap((run, n) => {
      // A short absence takes a little of the stays beside it, so that it can be seen
      const before = runs[n], less = Math.max(0, (run.guessed ? 0 : cut) - (run.from - before.to));
      const [left, right] = [before, run].map(({ from, to }) => to - from - least), mine = Math.min(left, Math.max(less / 2, less - right)), other = Math.min(right, less - mine);
      before.to -= mine;
      run.from += other;
      const gap = at[run.of[0]] - at[before.of.at(-1)!];
      return mine + other < less - 0.01 ? [{ n, apart: gap + (Math.abs(scale(typical(run.of)) - scale(typical(before.of))) < 0.2 ? 0 : 1000) }] : [];
    });
    if (!tight.length) break;
    const { n } = tight.reduce((a, b) => (b.apart < a.apart ? b : a));
    runs[n].of.push(...runs[n + 1].of);
    runs.splice(n + 1, 1);
  }
  // The best stay of four weeks or more, the oldest of those that were as good. Only the saved lists choose it, so that it is there whatever has room, and one more list does not take it away
  let peak: { rank: number; mean: number; from: number; to: number } | undefined;
  for (const { of } of runs) for (let i = 0, end = 0; i < of.length; i++) {
    while (end < of.length && time[of[end]] - time[of[i]] < 28 * DAY) end++;
    if (end === of.length) break;
    const own = of.slice(i, end + 1), rank = typical(own), mean = own.reduce((sum, one) => sum + rankAt(one), 0) / own.length;
    if (!peak || rank < peak.rank || (rank === peak.rank && mean < peak.mean)) peak = { rank, mean, from: at[of[i]], to: at[of[end]] };
  }

  const picture: HistoryPicture = { band: [], off: [], guessed: [], ranks: [], at, kept: [] };
  const fine = (x: number) => round(x * 10) / 10;
  // A bend of `half` to both sides. Its two edges are the same curve, the steeper the further apart along the picture, so that at right angles the band never has less than 0.8 of its breadth, or what the design lets a steep one keep where there is no other room
  const steep = broad > 120 ? 0.5 : 0.7, apart = (half: number, step: number, keeps = 0.8) => { const lean = Math.atan2((Math.abs(step) * broad) / THICK, half); return (broad * Math.max(0, keeps - Math.cos(lean))) / Math.sin(lean); };
  /** The least that a bend reaches to one side, still smooth. */
  const reaches: number[] = [], reachOf = (step: number, squeeze = 0) => { const half = broad * (squeeze < 2 ? 0.18 : 0.1); return (reaches[Math.abs(step) * 6 + squeeze] ??= half + apart(half, step, squeeze < 3 ? 0.8 : steep) / 2); };
  /** The room that a level needs for the bends to the levels before and after it, which are so much lower. A stair between two has room for its figure, or it is part of the bend. */
  const need = (before: number, after: number, squeeze: number) => {
    const left = before && reachOf(before, squeeze), right = after && reachOf(after, squeeze);
    return !left || !right ? left + right + (squeeze < 2 ? short : 0) : before > 0 === after > 0 ? left + right + broad * 0.2 : wide * 0.8;
  };
  interface Bend { x: number; half: number; from: number; to: number; keeps?: number }
  interface Line { x0: number; x1: number; y0: number; y1: number }
  const edge = (bends: Bend[], down: number): Line[] => {
    const lines = bends.map(({ x, half, from, to, keeps }) => {
      const at = x + ((down ? 1 : -1) * Math.sign(from - to) * apart(half, from - to, keeps)) / 2;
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
  const standsOf = ({ of, from, to }: (typeof runs)[number], squeeze = 0): { stands: Stand[]; keeps?: number } => {
    // Its cells are the same days whatever was saved last, or every new list would part it a little differently
    const step = Math.max(1, round((wide * length) / 8000 / DAY)) * DAY, size = (1000 * step) / length, x = [from];
    for (let t = Math.floor((time[0] + (from * length) / 1000) / step + 1.5) * step; (1000 * (t - time[0])) / length < to - size / 2; t += step) x.push((1000 * (t - time[0])) / length);
    const cells = x.push(to) - 1, cellOf = (at: number) => Math.max(0, Math.min(cells - 1, x.findLastIndex((one) => one <= at))), today = of.at(-1) === last ? rankAt(last) : 0;
    // Where there is little room for the best stay, first today's figure comes close to its bend, then the bends get shorter, then its figure stands beside the band and the bends get narrow, and at last the best stay goes without its figure
    const lastOf = (step: number) => squeeze ? Math.max(reachOf(step, squeeze) + (squeeze < 2 ? short : 0), squeeze < 3 ? figureOf(today) + 2 * air : wide * 0.4) : reachOf(step) + figureOf(today) + 2 * air;
    // The level of the best stay is over the middle of it, or as near to that as the landing lets it
    const held = peak && peak.from >= from && peak.to <= to && (!today || of.some((i) => at[i] > peak.to && rankAt(i) > peak.rank && !same(rankAt(i), peak.rank))) ? peak : undefined, apiece = held && today && !same(held.rank, today);
    const over = held && Math.min((held.from + held.to) / 2, apiece ? to - lastOf(top(held.rank) - top(today)) - size : to), hold = over === undefined || squeeze > 4 ? -1 : cellOf(over);
    if (held && squeeze < 3 && over! < held.from) return standsOf({ of, from, to, guessed: false }, squeeze + 1);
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
      const y = heights[n], least = best ? (squeeze < 4 ? figureOf(seen[n]) + 2 * air : 1) : 0;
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
    if (!ends[cells].length) return standsOf({ of, from, to, guessed: false }, squeeze + 1);
    const stands: Stand[] = [];
    for (let part: Part | undefined = ends[cells][0]; part; part = part.before) stands.unshift({ from: part.from, to: part.to, rank: part.rank, y: part.y, least: part.least });
    return { stands, keeps: squeeze < 3 ? undefined : steep };
  };

  let before: { x: number; y: number } | undefined, told = false, widest = wide * 2.3;
  const printed: ((x: number) => [number, number] | [])[] = []; // the upper and the lower edge of each piece
  /** The unprinted band between two pieces, level as far as `level`. */
  const bare = (pieces: Piece[], from: number, to: number, y: number, bend: Bend[], level: number) => {
    if (to - from < 0.1) return;
    const above = edge(bend, 0), below = edge(bend, THICK);
    pieces.push(outline(from, to, y, bend[0]?.to ?? y, above, below));
    printed.push((x) => x < from || x > to ? [] : [heightAt(above, x, y), heightAt(below, x, y + THICK)]);
    if (pieces === picture.off && level - from > widest) { widest = level - from; picture.offAt = { x: (from + level) / 2, y: y + THICK / 2 }; }
  };
  const plans = runs.map((run) => ({ run, ...standsOf(run) }));
  for (const { run, stands, keeps } of plans) {
    const end = run.of.at(-1)!, y = stands[0].y, low = stands.at(-1)!.y;
    // The longest bend that stays clear of the figures, the cuts and the next bend. A large jump gets a longer one
    const longest = (step: number, fits: (half: number, apart: number) => boolean) => { let half = wide * (0.45 + (0.5 * Math.abs(step)) / THICK); while (half > wide * 0.08 && !fits(half, apart(half, step, keeps) / 2)) half *= 0.92; return half; };
    const bends = stands.slice(1).map((next, n): Bend => {
      const step = stands[n].y - next.y;
      return {
        x: next.from, from: stands[n].y, to: next.y, keeps,
        half: longest(step, (half, away) => [n, n + 1].every((m) => {
          const { from, to, rank } = stands[m], inner = m > 0 && m < stands.length - 1, other = stands[m === n ? n - 1 : n + 2];
          const mine = reachOf(step), room = (to - from) * (inner ? mine / (mine + reachOf(other.y - stands[m].y)) : 1), free = (to - from - figureOf(rank) - air) / (inner ? 2 : 1) - (inner ? 0 : air * 0.5);
          const stairs = inner && (other.y - stands[m].y) * (stands[m === n ? n + 1 : n].y - stands[m].y) < 0;
          return half + (stairs ? 0 : away) <= room && (free < wide * 0.08 || half - away <= free);
        })),
      };
    });
    if (before) {
      // Off the list it stays where it was, and bends just before it is back. Where there is no room for that it stays level
      const { x, y: was } = before, room = run.from - x, step = was - y, half = longest(step, (half, away) => half + away <= room / (run.guessed ? 2 : 3)), reach = half + apart(half, step, keeps) / 2;
      const bend = step && 2 * reach <= room ? [{ x: run.from - (run.guessed ? room / 2 : reach), from: was, to: y, half, keeps }] : [];
      bare(run.guessed ? picture.guessed : picture.off, x, run.from, was, bend, bend.length ? run.from - 2 * reach : run.from);
    }
    before = { x: run.to, y: low };
    // The list for screen readers has what it came in at, was best at and left at too, also where there was no room to draw it
    const highest = run.of.reduce((a, b) => (rankAt(b) < rankAt(a) ? b : a)), told1 = new Set([highest, end]);
    for (const i of run.of) { if (!i || points[i - 1].rank === null) told1.add(i); if (i < last && points[i + 1].rank === null) told1.add(i + 1); }
    for (const { from, to, rank } of stands) {
      const own = run.of.filter((i) => rankAt(i) === rank), middle = (from + to) / 2;
      if (own.length) told1.add(own.reduce((a, b) => (Math.abs(at[b] - middle) < Math.abs(at[a] - middle) ? b : a)));
    }
    picture.kept.push(...[...told1].sort((a, b) => a - b).map((i) => points[i]));

    const above = edge(bends, 0), below = edge(bends, THICK);
    picture.band.push(outline(run.from, run.to, y, low, above, below));
    printed.push((x) => x < run.from || x > run.to ? [] : [heightAt(above, x, y), heightAt(below, x, y + THICK)]);
    stands.forEach(({ from, to, rank, y: high, least }, n) => {
      const half = figureOf(rank) / 2, today = end === last && n === stands.length - 1, middle = (from + to) / 2;
      const first = from + half + air, room = to - half - air - first, steps = Math.ceil(room / (wide / 16)) || 1;
      let place = today && room >= 0 ? to - half - air : undefined, away = Infinity;
      if (!today) for (let i = 0; room >= 0 && i <= steps; i++) {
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
        // The best stay always has its figure: where the level had to move, as near to its lists as there is room
        const far = so ? Math.abs(x - middle) : least ? 1000 + Math.abs(x - (peak!.from + peak!.to) / 2) : Infinity;
        if (far < away) { place = x; away = far; }
      }
      if (place === undefined) return;
      if (today) told = true;
      picture.ranks.push({ x: place, y: high + THICK / 2, text: String(rank) });
    });
  }

  if (before && points[last].rank === null) bare(picture.off, before.x, 1000, before.y, [], 1000);

  // Today's figure when the band has none, or the last one when there is no other at all
  const end = plans.at(-1), rank = end && (points[last].rank ?? end.stands.at(-1)!.rank);
  if (end && rank && !told && (points[last].rank !== null || !picture.ranks.length)) {
    // Above or below the end of the band, in the nearest place where nothing is printed, and after every other figure. One that leaves no such place gives way
    const wideness = figureOf(rank) / 2 + air / 2, high = 90, y = end.stands.at(-1)!.y + THICK / 2, middle = Math.max(end.run.from + wideness, end.run.to - wideness);
    picture.ranks.sort((a, b) => a.x - b.x);
    for (let nearest = Infinity, place = { x: 0, y }; ; picture.ranks.pop()) {
      for (let x = Math.max(wideness, picture.ranks.at(-1)?.x ?? 0); x <= 1000 - wideness; x += 5) {
        const under = Array.from({ length: 13 }, (_, n) => x + wideness * (n / 6 - 1)).flatMap((x) => printed.flatMap((edges) => edges(x)));
        for (const at of under.length ? [Math.min(...under) - high - 5, Math.max(...under) + high + 5] : [y]) {
          const away = Math.abs(x - middle) * 10 + Math.abs(at - y);
          if (away < nearest && at >= high && at <= 1000 - high) { nearest = away; place = { x, y: at }; }
        }
      }
      if (nearest < Infinity) picture.ranks.push({ ...place, text: String(rank), beside: true });
      if (nearest < Infinity || !picture.ranks.length) break;
    }
  }
  return picture;
}
