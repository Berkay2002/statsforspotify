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
 * What there is room to draw, from its first list on: the last `months`, or the months before it `left` the lists, also when that was longer ago.
 * The month after it left is there too, so that its end is seen to be one.
 */
export function recent(points: Point[], months: number, left = false): Point[] {
  const seen = points.findLastIndex(({ rank }) => rank !== null);
  if (seen < 0) return points;
  const since = (iso: string) => { const date = new Date(iso); date.setUTCMonth(date.getUTCMonth() - months); return date.getTime(); };
  let end = points.length - 1, from = since(points[end].at);
  if (left || Date.parse(points[seen].at) < from) {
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
  /** Between the pieces, and where in them there is room to say that it was off the list. */
  off: Piece[];
  words: { x: number; y: number }[];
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
  /** The longest time that every list in a row is clearly better or worse than the band, by more than a third of its breadth, in days, and half of them in a bend between these ranks. */
  lies: number;
}

/** How broad the band is, of the height of the picture. */
export const THICK = 300;
const DAY = 86_400_000;
/** What one more level must save: so much nearer its dates, for as long as a level. */
const WORTH = 60;
/** How far a date may be from its level and still be near it. A level should have three quarters of its dates near: each one that is missing costs so much more. */
const AGAINST = 180; // so much of the height, of 1000, one way in the lists and the other in the band
const NEAR = 100, BAD = 1000;
/** Ranks that are clearly better or worse than a level: more than a quarter of the band's breadth from it, and not `close`. With half a breadth 12 and 25 both hid in a flat 20. */
const FAR = THICK / 4;
/** What it costs, for as long as it lasts, to lie level for two weeks or more while all lists in a row are so far better or worse. */
const LIE = 10000;
/** What it costs to begin so far from the first list, which is the date that a list is compared with until there are older ones. */
const START = 1000;
/** What a step costs between two ranks that say about the same. */
const SAME = 200;
/** The least that the scale holds, so that a history of a few ranks is not blown up: from 1 to 4, or from 40 to 67. */
const FLAT = 0.5;
/** How far each edge of a bend runs at the least, of its drop: a steeper one looks like a wall. The second is for where the best four weeks and today's rank have little room. */
export const SLANT = 0.5, TIGHT = 0.4;
const round = Math.round;

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });

/** The names of the months along the picture, always as many months apart and at least `gap`. Every January is among them and says its year, and so does the oldest. Where only one name has room the first and last date do instead. */
export function monthsOf(points: Point[], gap: number): { x: number; text: string }[] {
  const start = Date.parse(points[0].at), length = Math.max(1, Date.parse(points.at(-1)!.at) - start), first = new Date(start);
  const every = [1, 2, 3, 4, 6, 12, 24, 36, 60, 120].find((months) => (months * 30.4 * DAY * 1000) / length >= gap) ?? 240, names: { x: number; text: string }[] = [];
  for (let month = Math.ceil((first.getUTCFullYear() * 12 + first.getUTCMonth() + 1) / every) * every; ; month += every) {
    const date = new Date(Date.UTC(0, month % 12)), x = (1000 * (date.setUTCFullYear(Math.floor(month / 12)) - start)) / length;
    if (x > 1000 - gap * 0.55) break;
    const year = date.getUTCFullYear(), name = MONTH.format(date);
    if (x > gap * (names.length || !(month % 12) ? 0.55 : 0.75)) names.push({ x, text: !(month % 12) ? String(year) : names.length ? name : `${name} ${year}` });
  }
  if (names.length > 1) return names;
  return points.length < 2 ? [{ x: 1000, text: day(points[0].at, "short") }] : [{ x: 0, text: day(points[0].at, "short") }, { x: 1000, text: day(points.at(-1)!.at, "short") }];
}

/** Ranks that say about the same: two apart, in the top ten one. */
const close = (a: number, b: number) => Math.abs(a - b) <= (Math.min(a, b) > 10 ? 2 : 1);

/**
 * One band through all saved lists, oldest first: time runs evenly from left to right, and the height at a date is the rank held around then.
 * Each stay is drawn as the levels that lie nearest its ranks, at most about `levels` in the whole picture, each at the median of its own dates. A peak or a dip too brief for a level and both its bends is not drawn, and a stay without room for bends is level.
 * Where today's list holds it the band ends at today's rank, with one more bend when that is another than it held before: the only level that may be wider than its own dates.
 * The best four weeks are always drawn, at the rank held then: only the saved lists choose them, never what fits.
 * Every figure is the rank on the list under it, but the best stay's, which says how good that was where today's rank pushes it a little aside: of those where it has room, the one nearest the rank of its level, and never one that belongs more than half a breadth higher or lower. Where that would put the same or a worse figure higher up, it is the rank of its level.
 * While it is off the list the band goes on unprinted at the height where it left. An absence of less than about four weeks is no break. A stay broad enough to be seen, about three weeks where the picture is full, is always printed, without a figure where it has no room for one. Only shorter ones are left out. The list for screen readers has them all.
 * `broad` is how far the band reaches along the picture where it stands on end, which depends on the shape of the screen.
 */
export function drawHistory(points: Point[], levels: number, broad: number, tight = false): HistoryPicture {
  const time = points.map(({ at }) => Date.parse(at)), length = Math.max(1, time.at(-1)! - time[0]);
  const at = time.map((t) => (1000 * (t - time[0])) / length), wide = 1000 / levels, last = points.length - 1;
  const seen = [...new Set(points.flatMap(({ rank }) => rank ?? []))].sort((a, b) => a - b);
  // The top of the list gets the most height, because a step there means more
  const best = seen[0], scale = (rank: number) => Math.log(rank + 3), reach = Math.max(FLAT, scale(seen.at(-1)!) - scale(best));
  const top = (rank: number) => round(((scale(rank) - scale(best)) / reach) * (1000 - THICK));
  /** Not worth a step: they say about the same, and stand at about the same height. */
  const same = (a: number, b: number) => close(a, b) && Math.abs(top(a) - top(b)) <= NEAR;
  /** Clearly better or worse than the rank that stands at this height: a level is looked for from `FAR` on, and only beyond `NEAR` are fewer months better. */
  const far = (rank: number, y: number, by = FAR) => Math.abs(top(rank) - y) > by && !close(rank, round(Math.exp((y / (1000 - THICK)) * reach + scale(best)) - 3));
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

  // Where none lasted four weeks, it is the one with the best rank
  const lasted = !!peak;
  if (!peak && all.length) { const { of } = all.reduce((a, b) => (Math.min(...a.of.map(rankAt)) <= Math.min(...b.of.map(rankAt)) ? a : b)), rank = typical(of); peak = { of, rank, mean: rank, from: at[of[0]], to: at[of.at(-1)!] }; }

  /** Whether this stay ends today at another rank than its best: then it needs both. */
  const falls = ({ of }: Run) => peak?.of === of && of.at(-1) === last && !same(peak.rank, rankAt(last)) && of.some((i) => at[i] > peak!.to && rankAt(i) > peak!.rank && !same(rankAt(i), peak!.rank));
  /** The room for its figure, or for both. */
  const roomOf = (run: Run) => (figureOf(Math.max(...run.of.map(rankAt))) + 2 * air) * (falls(run) ? 2 : 1) + (falls(run) ? wide * 0.2 : 0);
  // The last stay and the best get the room for their figure. Any other that is broad enough to be seen is there without one, or the band would say that it was off the list
  const runs: Run[] = [];
  for (const run of all.toReversed()) {
    const next = runs[0], room = roomOf(run), kept = run === all.at(-1) || run.of === peak?.of, length = run.to - run.from;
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

  const picture: HistoryPicture = { band: [], off: [], guessed: [], words: [], ranks: [], top: 0, high: 1000, at, kept: [], lies: 0 };
  if (!runs.length) return picture;
  const fine = (x: number) => round(x * 10) / 10;
  // A bend of `half` to both sides. Its two edges are the same curve, the steeper the further apart along the picture, so that at right angles the band has 0.8 of its breadth, and less where it is steep: that room is better used for a longer bend
  const apart = (half: number, step: number) => { const drop = (Math.abs(step) * broad) / THICK, lean = Math.atan2(drop, half), keep = Math.max(levels < 14 ? 0.58 : 0.76, Math.min(0.8, 0.3 + half / drop)); return (broad * Math.max(0, keep - Math.cos(lean))) / Math.sin(lean); };
  /** The shortest bend that is still a slanting ribbon with round corners, never a wall: each edge runs half as far as it drops, and where there is little room 0.4 of that. */
  const shortest = (step: number, squeeze = 0) => Math.max(broad * (squeeze < 2 ? 0.18 : 0.1), ((squeeze < 2 ? SLANT : TIGHT) * Math.abs(step) * broad) / THICK / 2);
  /** The least that a bend reaches to one side. */
  const reaches = new Float64Array(3 * 1001 + 3), reachOf = (step: number, squeeze = 0) => { const half = shortest(step, squeeze); return (reaches[Math.abs(step) * 3 + Math.min(squeeze, 2)] ||= half + apart(half, step) / 2); };
  /** The room that a level needs for the bends to the levels before and after it, which are so much lower. A stair between two has room for its figure, or it is part of the bend. */
  const need = (before: number, after: number, squeeze: number) => {
    const left = before && reachOf(before, squeeze), right = after && reachOf(after, squeeze);
    return !left || !right ? left + right + (squeeze < 2 ? short : 0) : before > 0 === after > 0 ? left + right + broad * 0.2 : wide * 0.8;
  };
  const of = runs.flatMap((run) => run.of), newest = runs.at(-1)!, today = newest.of.at(-1) === last ? rankAt(last) : 0, home = runs.find((run) => run.of === peak?.of);
  /** The room that today's rank needs after the bend to it. */
  const landingOf = (step: number, squeeze: number) => { const half = Math.max(broad * 0.25, shortest(step, squeeze)), away = apart(half, step) / 2; return Math.max(half + away, (step ? half - away : 0) + figureOf(today) + 1.5 * air); };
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
  const outline = (from: number, to: number, first: number, above: Line[], below: Line[]): Piece => {
    const mid = ({ x0, x1 }: Line) => fine((x0 + x1) / 2);
    const upper = above.map((one) => `H${fine(one.x0)}C${mid(one)} ${one.y0} ${mid(one)} ${one.y1} ${fine(one.x1)} ${one.y1}`).join("");
    const lower = below.toReversed().map((one) => `H${fine(one.x1)}C${mid(one)} ${one.y1} ${mid(one)} ${one.y0} ${fine(one.x0)} ${one.y0}`).join("");
    const left = Math.min(from, ...[above, below].flatMap((line) => line[0]?.x0 ?? [])) - broad, right = Math.max(to, ...[above, below].flatMap((line) => line.at(-1)?.x1 ?? [])) + broad;
    return { from: fine(from), to: fine(to), path: `M${fine(left)} ${first}${upper}H${fine(right)}V${(above.at(-1)?.y1 ?? first) + THICK}${lower}H${fine(left)}Z` };
  };

  /** The absence that this place lies in. */
  const gapAt = (x: number) => { const n = runs.findIndex((run) => x < run.from); return n > 0 && x > runs[n - 1].to ? { from: runs[n - 1].to, to: runs[n].from } : undefined; };
  /** Of a bend that is as long as looks well: the larger the jump, the longer. */
  const wanted = (step: number) => Math.max(broad * 0.1, wide * (0.45 + (0.5 * Math.abs(step)) / THICK));
  /** How long before it is back the band bends in an absence so wide: with room for the words where there is any. */
  const roomIn = (gap: number, step: number) => { const half = wanted(step), words = (gap - wide * 2.5) / 2; return Math.min(half + apart(half, step) / 2, words >= reachOf(step) ? words : gap / 2.5); };
  /** The times of two weeks or more when all lists in a row are far above or below these heights. */
  const weeks = (14 * DAY * 1000) / length, level = points.map(({ rank }) => (rank === null ? 0 : top(rank)));
  const farOf = new Map<number, [from: number, to: number][]>();
  const farFrom = (high: number, low: number) => {
    const known = farOf.get(high * 1001 + low);
    if (known) return known;
    const times: [number, number][] = [];
    for (const { of } of runs) for (let n = 0, since = -1; n <= of.length; n++) {
      const y = n < of.length ? level[of[n]] : high;
      if ((y < high && far(rankAt(of[n]), high)) || (y > low && far(rankAt(of[n]), low))) { if (since < 0) since = n; continue; }
      if (since >= 0 && at[of[n - 1]] - at[of[since]] >= weeks) times.push([at[of[since]], at[of[n - 1]]]);
      since = -1;
    }
    farOf.set(high * 1001 + low, times);
    return times;
  };
  /** How much of those times lies here. */
  const liesIn = (high: number, low: number, from: number, to: number) => { let sum = 0; for (const [a, b] of farFrom(high, low)) if (a < to && b > from) sum += Math.min(b, to) - Math.max(a, from); return sum; };
  interface Stand { from: number; to: number; rank: number; y: number; /** Of the best stay: the room for its figure. */ least: number; /** Today's rank where the dates before it say something else. */ landing?: boolean }
  /** The same for a level from the bend before it to the one after it, and for that bend: they come from and go to levels that are so much lower. */
  const liesOf = ({ y, from, to }: Stand, before: number, after: number) => {
    const next = after && reachOf(after);
    if (!liesIn(y, y, from, to + next)) return 0; // what is far from both is far from this one
    return liesIn(y, y, from + (before && reachOf(before)), to - next) + (after && liesIn(Math.min(y, y + after), Math.max(y, y + after), to - next, to + next));
  };
  const lies = (stands: Stand[]) => stands.reduce((sum, stand, n) => sum + liesOf(stand, n && stand.y - stands[n - 1].y, n < stands.length - 1 ? stands[n + 1].y - stand.y : 0), 0);
  /** The levels of one ribbon through the whole picture that lie nearest the ranks: of all ways to part it, the one with the least distance from its dates, where one more level must be worth it and every bend has room. Off the list it may be at any height, so that is where it bends. `plain` keeps the bends as long as they are and the best stay's figure over the middle of it. */
  const standsOf = (squeeze = 0, plain = false): Stand[] => {
    // Its cells are the same days whatever was saved last, or every new list would part it a little differently
    const step = Math.max(1, round((wide * length) / 5000 / DAY)) * DAY, size = (1000 * step) / length, x = [0];
    for (let t = Math.floor(time[0] / step + 1.5) * step; (1000 * (t - time[0])) / length < 1000 - size / 2; t += step) x.push((1000 * (t - time[0])) / length);
    const cells = x.push(1000) - 1, cellOf = (at: number) => Math.max(0, Math.min(cells - 1, x.findLastIndex((one) => one <= at)));
    // The last bend ends at the edge, and today's figure stands clear of it
    const lastOf = (step: number) => Math.max(landingOf(step, 2), reachOf(step, 2) + (squeeze < 2 ? short : 0));
    // The level of the best stay is over the middle of it, or as near to that as the landing lets it
    const apiece = !!home && falls(home), held = peak && (!today || home !== newest || apiece || of.some((i) => at[i] > peak!.to && rankAt(i) > peak!.rank && !same(rankAt(i), peak!.rank))) && squeeze < 3 ? peak : undefined;
    const half = held ? figureOf(held.rank) / 2 + air : 0, middle = held && Math.max(home!.from + half, Math.min(home!.to - half, (held.from + held.to) / 2));
    const over = held && Math.max(home!.from + half, Math.min(middle!, today && !same(held.rank, today) ? 1000 - lastOf(top(held.rank) - top(today)) - half : 1000)), hold = over === undefined ? -1 : cellOf(over);
    // Its figure may stand anywhere in those weeks
    const early = held && Math.min(over!, plain ? over! : Math.max(half, held.from)), later = held && Math.max(over!, plain ? over! : Math.min(1000 - half, held.to));
    if (held && squeeze < 2 && over! < Math.min(held.from, middle!)) return standsOf(squeeze + 1, plain);
    // How many of its dates before each cell had a rank better than each
    const counts = Array.from({ length: cells + 1 }, () => new Uint32Array(seen.length + 1));
    for (const i of of) counts[cellOf(at[i]) + 1][seen.indexOf(rankAt(i)) + 1]++;
    for (const one of counts) for (let n = 1; n < one.length; n++) one[n] += one[n - 1];
    for (let c = 1; c <= cells; c++) for (let n = 0; n <= seen.length; n++) counts[c][n] += counts[c - 1][n];
    // And how high those stood together
    const sums = counts.map((one) => { let sum = 0; return Float64Array.from(one, (_, n) => (n ? (sum += (one[n] - one[n - 1]) * heights[n - 1]) : 0)); });
    const each = runs.reduce((sum, run) => sum + run.to - run.from, 0) / of.length, first = heights.map((y) => heights.findIndex((one) => one >= y - NEAR)), after = heights.map((y) => heights.findLastIndex((one) => one <= y + NEAR) + 1);
    // Off the list it stays where it was, and bends just before it is back
    const late = (at: number, step: number) => { const gap = gapAt(at); return gap ? 5 * Math.abs(gap.to - at - roomIn(gap.to - gap.from, step)) : 0; };
    interface Part extends Stand { cost: number; /** What it lies, whatever comes after it: that is in the cost already. */ lies: number; step: number; room: number; /** The height of its own dates, when it is at the rank of the first list instead. */ usual?: number; before?: Part }
    const ends: Part[][] = Array.from({ length: cells + 1 }, () => []), better = new Uint32Array(seen.length + 1); // of a level's own dates, those with a rank better than each
    // It never bends so long before it is back
    const idle = x.map((one, i) => { const gap = i < cells && gapAt(one); return !!gap && gap.to - one > wide * 3; });
    let known = -1, median = 0, about = 0;
    const most = reachOf(1000 - THICK), oldest = seen.indexOf(rankAt(of[0]));
    for (let end = 1; end <= cells; known = -1, ends[end++].sort((a, b) => a.cost - b.cost)) for (let start = 0; start < end; start++) {
      const room = x[end] - x[start], upTo = counts[end], less = counts[start], all = upTo[seen.length] - less[seen.length];
      if (idle[end] || !all || (start && !ends[start].length) || (room < wide * 0.4 && (start || end < cells))) continue;
      // The one over the best stay is at its rank, and its figure stands in its own ink
      const best = held && start <= hold && hold < end ? held : undefined, ending = end === cells && today;
      if (best && ((ending && !same(best.rank, today)) || x[start] > later! - half + size || x[end] < early! + half - size)) continue;
      const nearTo = (m: number) => better[after[m]] - better[first[m]];
      if (known !== all) { // through an absence these stay as they are
        known = all;
        for (let m = 0; m <= seen.length; m++) better[m] = upTo[m] - less[m];
        median = 0;
        while (better[median + 1] * 2 < all) median++;
        about = nearTo(median);
        // Between two groups of ranks the median may lie near neither: then it goes to the larger one, if that is most of them
        if (about < all * 0.75) for (let m = 0; m < seen.length; m++) { const other = nearTo(m); if (other > about && other >= all * 0.75 && better[m + 1] > better[m]) { median = m; about = other; } }
      }
      let n = median, near = about;
      if (best) { n = seen.indexOf(best.rank); near = nearTo(n); }
      // No other is above it in those weeks
      else if (held && hold >= 0 && seen[n] < held.rank && x[start] >= held.from - size && x[end] <= held.to + size) continue;
      // The last one is today's rank. Where its dates say something else it is a landing: just the room for a bend and the figure
      const landing = ending && !same(seen[n], today);
      const clear = (step: number) => (squeeze < 2 && step ? reachOf(step, 2) * 0.9 : 0);
      if (ending) n = seen.indexOf(today);
      // The first one may be at the rank of the first list instead, for no longer than a bend and its figure need
      const ways = !start && !best && !ending && n !== oldest && room <= wide * 1.1 ? [n, oldest] : [n];
      for (n of ways) {
        near = nearTo(n);
        const y = heights[n], least = best ? figureOf(seen[n]) + 2 * air : 0;
        let own = landing ? 0 : BAD * Math.max(0, all * 0.75 - near);
        // The distance of its dates from it: those above it, and those below
        const above = sums[end][n] - sums[start][n], every = sums[end][seen.length] - sums[start][seen.length];
        own = (own + y * (2 * better[n] - all) - 2 * above + every) * each;
        const fits = (step: number) => !ending ? end < cells || room >= Math.max(least, need(-step, 0, squeeze)) : room >= lastOf(step) && (!landing || (1000 - Math.max(x[start], newest.from) - size < lastOf(step) && (room - size < lastOf(step) || x[start] >= (runs.at(-2)?.to ?? 1000) - size)));
        // They stand with the cheapest first, but for the times that a level lies far from its lists: these are known when the next bend is
        let found: Part | undefined, lowest = Infinity;
        for (const one of ends[start]) {
          if (one.cost >= lowest) break;
          const step = y - one.y;
          if (step && (one.usual === undefined || Math.sign(y - one.usual) === Math.sign(step)) && fits(step) && one.room >= Math.max(one.least, need(-one.step, step, squeeze)) + (landing && !one.least && one.step * step < 0 ? wide * 0.3 : 0)
            && (!best || x[start] + clear(step) <= later! - half + size) && (!one.least || x[start] - clear(step) >= early! + half - size)) {
            const cost = one.cost + LIE * (liesOf(one, one.step, step) - one.lies) + (same(one.rank, seen[n]) ? SAME * wide : 0);
            if (cost < lowest) { found = one; lowest = cost; }
          }
        }
        // A landing over a whole stay only where there is no room for anything else
        if (start && !found) continue;
        const step = found ? y - found.y : 0;
        const lies = landing ? 0 : liesIn(y, y, x[start] + (step && reachOf(step)), x[end] - (end < cells ? most : 0)), cost = (found ? lowest + own + WORTH * wide + late(x[start], step) : (landing ? 1e12 : own) + (far(rankAt(of[0]), y) ? START * wide : 0)) + LIE * lies;
        ends[end].push({ from: found?.to ?? 0, to: x[end], rank: seen[n], y, cost, lies, step, room, least, landing: !!landing, usual: n === ways[0] ? undefined : heights[ways[0]], before: found });
      }
    }
    if (!ends[cells].length) return standsOf(squeeze + 1, plain);
    const stands: Stand[] = [];
    for (let part: Part | undefined = ends[cells][0]; part; part = part.before) stands.unshift({ from: part.from, to: part.to, rank: part.rank, y: part.y, least: part.least, landing: part.landing });
    // Where it still lies level far from its lists, shorter bends may make room for one more level
    const mine = squeeze < 2 && !plain && lies(stands), other = mine && standsOf(squeeze + 1);
    if (other && lies(other) < mine - (7 * DAY * 1000) / length) return other;
    return stands;
  };

  const drawn = (stands: Stand[]) => {
    // The bend to a landing begins no earlier than its shape and today's figure need
    stands.slice(1).forEach((next, n) => { if (next.landing) next.from = stands[n].to = Math.max(next.from, 1000 - landingOf(next.y - stands[n].y, tight ? 2 : 0)); });
    const bends = stands.slice(1).map((next, n): Bend => ({ x: next.from, from: stands[n].y, to: next.y, half: shortest(next.y - stands[n].y, 2) }));
    // The figures come first, clear of the shortest bends: wherever one has room it is what the list under it says, nearest the rank of its level. Today's stands at the end in any case, and the best stay's as near to its lists as there is room
    const least = [edge(bends, 0), edge(bends, THICK)];
    const figureIn = (run: Run, { rank, y, from: left, to: right }: Stand, n: number, sure: boolean, only = false, /** Whether this figure may stand here. */ may: (rank: number) => boolean = () => true) => {
      const from = Math.max(run.from, left), to = Math.min(run.to, right), middle = (from + to) / 2;
      const put = (x: number, rank: number) => ({ run, n, x, half: figureOf(rank) / 2, y: y + THICK / 2, text: String(rank), room: to - from });
      if (today && run === newest && n === stands.length - 1) return [put(1000 - figureOf(rank) / 2 - air, rank)];
      let found: ReturnType<typeof put> | undefined, away = 1e6 + wide;
      for (let x = middle - Math.floor(((to - from) * 8) / wide) * (wide / 16), i = 0; x <= to; x += wide / 16) {
        while (i < last && at[i + 1] - x < x - at[i]) i++; // the list under it
        const said = points[i].rank, own = said !== null && may(said) && (only || Math.abs(top(said) - y) <= THICK / 2), beside = sure && said !== rank && run.of.some((i) => rankAt(i) === rank && Math.abs(at[i] - x) < wide / 2), under = beside ? rank : own ? said : sure ? rank : null;
        if (under === null) continue;
        const side = figureOf(under) / 2 + air, far = beside ? 500 + Math.abs(x - middle) / 2 : own ? Math.abs(under - rank) * 1000 + Math.abs(x - middle) : 1e6 + Math.min(...run.of.map((i) => (close(rankAt(i), rank) ? Math.abs(at[i] - x) : 1000)));
        if (far >= away || x - side < from - 0.01 || x + side > to + 0.01) continue;
        // Wholly in the band
        if ([x - side, x + side].every((x) => heightAt(least[0], x, y) <= y + THICK / 2 - 95 && heightAt(least[1], x, y + THICK) >= y + THICK / 2 + 95)) { found = put(x, under); away = far; }
      }
      return found ? [found] : [];
    };
    const figures = runs.flatMap((run) => {
      const all = stands.flatMap((stand, n) => figureIn(run, stand, n, lasted && run === home && stand.least > 0));
      return all.length || run !== home ? all : stands.flatMap((stand, n) => figureIn(run, stand, n, true, true)).sort((a, b) => b.room - a.room).slice(0, 1);
    });
    // The higher the band, the better the figure in it. Where a list says something else, the figure is that of the nearest list that does not, and only where there is none the rank of the level
    const order = (y: number, others: typeof figures) => (rank: number) => others.every((b) => Math.sign(b.y - y) === Math.sign(Number(b.text) - rank)), moved = new Set<string>();
    for (;;) {
      const n = figures.findIndex((a) => Number(a.text) !== stands[a.n].rank && !order(a.y, figures.filter((b) => b !== a))(Number(a.text)));
      if (n < 0) break;
      const { run, n: level, y } = figures[n], again = moved.has(`${runs.indexOf(run)} ${level}`), other = again ? [] : figureIn(run, stands[level], level, false, false, order(y, figures.filter((_, i) => i !== n)));
      moved.add(`${runs.indexOf(run)} ${level}`);
      figures.splice(n, 1, ...(other.length ? other : figureIn(run, stands[level], level, true, false, () => false)));
    }
    return { stands, bends, figures };
  };
  // Without any figure, or without the best stay's, the longer bends are better after all
  const whole = ({ stands, figures }: ReturnType<typeof drawn>) => figures.length > 0 && stands.every(({ least }, n) => !least || figures.some((one) => one.n === n));
  let shown = drawn(standsOf(tight ? 2 : 0));
  if (!whole(shown)) shown = drawn(standsOf(0, true));
  const { stands, bends, figures } = shown;
  // Then each bend is as long as it can be, clear of the figures and the next bend, and in an absence with room for the words. A large jump gets a longer one
  bends.forEach((bend, n) => {
    const step = bend.from - bend.to, gap = gapAt(bend.x);
    const fits = (half: number, away: number) => [n, n + 1].every((m) => {
      const { from, to, y } = stands[m], inner = m > 0 && m < stands.length - 1, other = stands[m === n ? n - 1 : n + 2], mine = reachOf(step);
      const stairs = inner && (other.y - y) * (stands[m === n ? n + 1 : n].y - y) < 0, room = (to - from) * (inner ? mine / (mine + reachOf(other.y - y)) : 1);
      return half + (stairs ? 0 : away) <= room && figures.every((one) => one.n !== m || half - away <= Math.abs(one.x - bend.x) - one.half - air / 2);
    }) && (!gap || gap.to - gap.from < wide * 1.5 || half + away <= Math.max(gap.to - bend.x, reachOf(step)));
    bend.half = Math.max(wanted(step), shortest(step));
    while (bend.half > shortest(step, 2) && !fits(bend.half, apart(bend.half, step) / 2)) bend.half = Math.max(shortest(step, 2), bend.half * 0.92);
  });
  const above = edge(bends, 0), below = edge(bends, THICK), starts = bends.map((_, n) => Math.min(above[n].x0, below[n].x0)), stops = bends.map((_, n) => Math.max(above[n].x1, below[n].x1));
  // What every list says beside where the band is on its day. No bend can jump as a list does: one between the ranks of these days counts half
  for (const { of } of runs) for (let n = 0, sum = -1; n < of.length; n++) {
    const i = of[n], x = at[i], y = level[i], a = heightAt(above, x, stands[0].y), b = heightAt(below, x, stands[0].y + THICK) - THICK;
    if ((y >= Math.min(a, b) && y <= Math.max(a, b)) || !far(rankAt(i), y < a ? Math.min(a, b) : Math.max(a, b), NEAR)) { sum = -1; continue; }
    const passes = bends.some((bend, n) => starts[n] < x && x < stops[n] && y >= Math.min(bend.from, bend.to) - NEAR && y <= Math.max(bend.from, bend.to) + NEAR);
    sum = sum < 0 ? 0 : sum + ((time[i] - time[of[n - 1]]) / DAY) * (passes ? (stands.at(-1)!.landing && x > starts.at(-1)! ? 0.25 : 0.5) : 1);
    picture.lies = Math.max(picture.lies, sum);
  }
  // Nor may it clearly climb where the lists of these four weeks fell, or fall where they climbed: the usual rank of a fortnight against the band
  const month = 28 * DAY;
  let left = 0, right = 0;
  const usual = of.map((i) => {
    while (time[i] - time[of[left]] > 7 * DAY) left++;
    while (right < of.length && time[of[right]] - time[i] <= 7 * DAY) right++;
    return right - left < 5 ? NaN : of.slice(left, right).map((k) => level[k]).sort((a, b) => a - b)[(right - left) >> 1];
  });
  const drawnAt = of.map((i) => (heightAt(above, at[i], stands[0].y) + heightAt(below, at[i], stands[0].y + THICK) - THICK) / 2);
  for (let n = 0, m = 0; m < of.length; n++) {
    while (m < of.length && time[of[m]] - time[of[n]] < month) m++;
    const listed = usual[m] - usual[n], went = drawnAt[m] - drawnAt[n];
    if (m < of.length && time[of[m]] - time[of[n]] < 1.25 * month && listed * went < 0 && Math.min(Math.abs(listed), Math.abs(went)) > AGAINST) picture.lies = Math.max(picture.lies, 14);
  }
  // Too long from its lists: as tight as it may bend it may be nearer
  if (picture.lies >= 14 && !tight) { const other = drawHistory(points, levels, broad, true); if (other.lies < 14) return other; }
  /** A part of the ribbon, printed or not: its ink ends straight at a date, and the ribbon goes on. */
  const part = (pieces: Piece[], from: number, to: number) => {
    if (to - from < 0.1) return;
    const n = stops.filter((x) => x <= from - 1).length, most = starts.filter((x) => x < to + 1).length; // also one that only just begins or ends there
    pieces.push(outline(from, to, stands[n].y, above.slice(n, most), below.slice(n, most)));
  };
  runs.forEach((run, n) => { part(run.guessed ? picture.guessed : picture.off, runs[n - 1]?.to ?? 0, run.from); part(picture.band, run.from, run.to); });
  part(points[last].unknown ? picture.guessed : picture.off, newest.to, 1000);
  // The words stand in the middle of every unprinted stretch with room for them, or as near to it as they fit in the band, and never over a long time without saved lists. A stay too short to be drawn does not move them: the list for screen readers has it
  const topAt = (x: number) => heightAt(above, x, stands[0].y), footAt = (x: number) => heightAt(below, x, stands[0].y + THICK);
  for (const { from, to } of picture.off) for (let i = 0, room = (to - from) / 2 - wide * 1.15; i * (wide / 16) <= room; i++) {
    const spot = [i, -i].map((step) => (from + to) / 2 + step * (wide / 16)).find((x) => {
      const y = (topAt(x) + footAt(x)) / 2;
      return [-1, -0.5, 0.5, 1].every((side) => topAt(x + side * wide) < y - 55 && footAt(x + side * wide) > y + 55) && !time.some((t, i) => i && t - time[i - 1] > long && at[i] > x - wide && at[i - 1] < x + wide);
    });
    if (spot !== undefined) { picture.words.push({ x: spot, y: round((topAt(spot) + footAt(spot)) / 2) }); break; }
  }
  picture.ranks = figures.map(({ x, y, text }) => ({ x, y, text }));
  const tops = stands.map(({ y }) => y);
  picture.top = Math.min(...tops); picture.high = Math.max(...tops) + THICK - picture.top;

  // The list for screen readers has what each stay came in at, was best at and left at, also where there was no room to draw it
  const told = new Set([last]);
  points.forEach(({ rank }, i) => { if (rank === null ? points[i - 1]?.rank : !i || points[i - 1].rank === null) told.add(i); });
  for (const { of } of all) told.add(of.reduce((a, b) => (rankAt(b) < rankAt(a) ? b : a)));
  for (const { from, to, rank } of stands) {
    const own = of.filter((i) => rankAt(i) === rank && at[i] >= from && at[i] <= to), middle = (from + to) / 2;
    if (own.length) told.add(own.reduce((a, b) => (Math.abs(at[b] - middle) < Math.abs(at[a] - middle) ? b : a)));
  }
  picture.kept = [...told].sort((a, b) => a - b).map((i) => points[i]);

  return picture;
}
