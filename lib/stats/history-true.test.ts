import { test } from "node:test";
import assert from "node:assert/strict";
import { accounts, DAY, RANGES, topItems, visitsOf } from "@/scripts/stand-in/history.mjs";
import { historyOf, SCREENS as REAL } from "@/components/bands/history-shapes";
import { drawHistory, recent, THICK, TIGHT, type Point } from "./history";

type Dot = [x: number, y: number];
/** The upper and the lower edge of a piece on the screen, from left to right, as points close together. */
function edgesOf(path: string, wide: number, tall: number): [Dot[], Dot[]] {
  const dots: Dot[] = [];
  let x = 0, y = 0, turn = 0;
  for (const [, letter, rest] of path.matchAll(/([MHVC])([^MHVCZ]*)/g)) {
    const n = rest.trim().split(" ").map(Number);
    if (letter === "M") [x, y] = n;
    else if (letter === "H") { for (let i = 1; i < 8; i++) dots.push([x + ((n[0] - x) * i) / 8, y]); x = n[0]; }
    else if (letter === "V") { dots.push([x, y]); turn = dots.length; y = n[0]; }
    else {
      const [x1, y1, x2, y2, x3, y3] = n, on = (t: number, a: number, b: number, c: number, d: number) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;
      for (let i = 0; i < 16; i++) dots.push([on(i / 16, x, x1, x2, x3), on(i / 16, y, y1, y2, y3)]);
      [x, y] = [x3, y3];
    }
    dots.push([x, y]);
  }
  const px = dots.map(([x, y]): Dot => [(x * wide) / 1000, (y * tall) / 1000]);
  return [px.slice(0, turn), px.slice(turn).reverse()];
}
/** How high an edge is at `x`: the highest and the lowest, where it stands on end. */
const heightsAt = (edge: Dot[], x: number) => edge.slice(1).flatMap(([x1, y1], i) => { const [x0, y0] = edge[i]; return x0 <= x + 0.01 && x1 >= x - 0.01 ? (x1 - x0 < 0.02 ? [y0, y1] : [y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)]) : []; });
/** From a point to the nearest place on an edge, when that is within `reach`. */
const distance = ([x, y]: Dot, edge: Dot[], reach: number) => Math.sqrt(edge.reduce((least, [x1, y1], i) => {
  const [x0, y0] = edge[Math.max(0, i - 1)];
  if (x1 < x - reach || x0 > x + reach) return least;
  const a = x1 - x0, b = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * a + (y - y0) * b) / (a * a + b * b || 1)));
  return Math.min(least, (x0 + t * a - x) ** 2 + (y0 + t * b - y) ** 2);
}, reach * reach));

// The narrowest width of each shape in history-shapes.tsx, with its height in bands.css
const SCREENS = [{ months: 12, wide: 320, tall: 240, levels: 7, broad: 200 }, { months: 12, wide: 480, tall: 240, levels: 8, broad: 150 }, { months: 24, wide: 900, tall: 384, levels: 14, broad: 110 }, { months: 24, wide: 1280, tall: 384, levels: 14, broad: 82 }];
/** How far a date may lie from the band and still be near it: a third of the band's breadth, in the picture of 1000 by 1000. */
const NEAR = 100.6;

/** Ranks that stand at about the same place. */
const close = (a: number, b: number) => Math.abs(a - b) <= 2;
/** The heights of a piece's levels, from left to right. */
const levelsOf = (path: string) => [...path.matchAll(/^M\S+ (\d+)|C\S+ \S+ \S+ (\d+)/g)].slice(0, 1 + (path.match(/C/g) ?? []).length / 2).map(([, first, next]) => Number(first ?? next));
const scale = (rank: number) => Math.log(rank + 3);
/** The height of a rank in the picture of these lists. */
const heightsOf = (points: Point[]) => {
  const seen = points.flatMap(({ rank }) => rank ?? []), top = Math.min(...seen), reach = Math.max(0.5, scale(Math.max(...seen)) - scale(top));
  return (rank: number) => Math.round(((scale(rank) - scale(top)) / reach) * (1000 - THICK));
};
/** The rank of the highest level. */
const highestOf = (points: Point[], band: { path: string }[]) => { const heightOf = heightsOf(points), top = Math.min(...band.flatMap(({ path }) => levelsOf(path))); return points.find(({ rank }) => rank !== null && heightOf(rank) === top)!.rank!; };
/** The first day of any four weeks in a row on lists that are all `so`. */
function weeks(points: Point[], so: (rank: number) => boolean): string | undefined {
  let since: string | undefined;
  for (const { rank, at } of points) {
    if (rank === null || !so(rank)) since = undefined; else since ??= at;
    if (since && Date.parse(at) - Date.parse(since) >= 28 * DAY) return since.slice(0, 10);
  }
}
/** The usual rank of the best four weeks of any of these stays. */
const bestOf = (points: Point[], stays: number[][]) => Math.min(...stays.flatMap((stay) => stay.flatMap((first, n) => {
  const time = (i: number) => Date.parse(points[i].at), end = stay.findIndex((i) => time(i) - time(first) >= 28 * DAY);
  return end < 0 ? [] : [stay.slice(n, end + 1).map((i) => points[i].rank!).sort((a, b) => a - b)[(end - n) >> 1]];
})));
/** Four weeks that were better than everything drawn: the band leaves out the best there was. */
const missing = (points: Point[], band: { path: string }[]) => { const heightOf = heightsOf(points), highest = highestOf(points, band); return weeks(points, (rank) => rank < highest - 2 && heightOf(rank) < heightOf(highest) - NEAR); };

/**
 * What the levels say against the lists: a climb where the ranks got worse or a fall where they got better, from all dates of one level to all of the next, and four weeks that were clearly better or worse than the level they are drawn in.
 * The bend to today's rank is left out, which may be that of one list, and so are four weeks in a picture that says itself that it has no room for them (`lies`): `historyOf` takes fewer months then.
 */
function untold(points: Point[], { band, off, guessed, at, lies }: ReturnType<typeof drawHistory>): string[] {
  const wrong: string[] = [], bends = new Map<string, { from: number; to: number; y: number }>(), parts = [...band, ...off, ...guessed].sort((a, b) => a.from - b.from);
  for (const { path } of parts) {
    const all = [...path.matchAll(/H([-.\d]+)C\S+ \S+ \S+ (\S+) (\S+) (\d+)/g)].map(([, x0, , x1, y]) => ({ x0: Number(x0), x1: Number(x1), y: Number(y) })), upper = all.slice(0, all.length / 2);
    upper.forEach(({ x0, x1, y }, i) => { const other = all[all.length - 1 - i], from = Math.min(x0, other.x1), to = Math.max(x1, other.x0); bends.set(`${from} ${y}`, { from, to, y }); });
  }
  const heightOf = heightsOf(points), turns = [...bends.values()].sort((a, b) => a.from - b.from), middle = turns.map(({ from, to }) => (from + to) / 2), day = (i: number) => Date.parse(points[i].at) / DAY;
  const levels = [Number(parts[0].path.match(/^M\S+ (\d+)/)![1]), ...turns.map(({ y }) => y)].map((y, n) => ({ y, own: points.flatMap(({ rank }, i) => (rank !== null && at[i] >= (middle[n - 1] ?? 0) && at[i] < (middle[n] ?? 1001) ? [i] : [])) }));
  const usual = (own: number[]) => own.map((i) => points[i].rank!).sort((a, b) => a - b)[(own.length - 1) >> 1], alike = (a: number, b: number) => Math.abs(a - b) <= (Math.min(a, b) > 10 ? 2 : 1);
  levels.slice(1, points.at(-1)!.rank === null ? undefined : -1).forEach(({ y, own }, n) => {
    const before = levels[n];
    if (own.length < 3 || before.own.length < 3) return;
    const [then, now] = [usual(before.own), usual(own)];
    if (!alike(then, now) && now < then !== y < before.y) wrong.push(`${y < before.y ? "climbs" : "falls"} at ${middle[n].toFixed(0)}, where it went from ${then} to ${now}`);
  });
  if (lies < 14) levels.forEach(({ y, own }, n) => {
    const said = points.reduce((a, { rank }) => (rank !== null && Math.abs(heightOf(rank) - y) < Math.abs(heightOf(a) - y) ? rank : a), usual(own.length ? own : [points.findIndex(({ rank }) => rank !== null)])), clear = (i: number) => { const rank = points[i].rank!; return Math.abs(heightOf(rank) - y) > NEAR && !alike(rank, said); };
    let since: number | undefined, last: number | undefined;
    for (const i of own) if (at[i] > (turns[n - 1]?.to ?? -1) && at[i] < (turns[n]?.from ?? 1001)) {
      if (!clear(i) || (last !== undefined && day(i) - day(last) > 14)) since = undefined; // an absence is another matter
      if (clear(i)) since ??= i;
      last = i;
      if (since !== undefined && day(i) - day(since) >= 28) { wrong.push(`${points[since].rank} to ${points[i].rank} for four weeks from ${points[since].at.slice(0, 10)} in a level at ${said}`); return; }
    }
  });
  return wrong;
}

/** Everything that would make the band say something that is not so, or look like something other than one broad band. `count` collects how many dates and long levels lie near the ranks. */
function faults(points: Point[], { wide, tall, levels, broad }: (typeof SCREENS)[number], count: { dates: number; near: number; levels: number; steep: number }): string[] {
  const picture = drawHistory(points, levels, broad), { band, off, words, guessed, at, ranks } = picture, wrong: string[] = [], px = wide / 1000, thick = (THICK * tall) / 1000;
  const last = points.length - 1, today = points[last].rank, size = levels < 14 ? Math.min(48, 0.11 * wide) : Math.min(64, 0.056 * wide);
  const heightOf = heightsOf(points), highest = highestOf(points, band), better = missing(points, band);
  wrong.push(...untold(points, picture));
  if (better) wrong.push(`better than ${highest} for four weeks from ${better}, and that is not drawn`);
  const day = (i: number) => Date.parse(points[i].at) / DAY;

  // The stays: an absence of less than half a level is no break. Every one that is broad enough to be seen is drawn, and always the last one and the one with the best rank
  const stays: number[][] = [], room = (figures: string) => (325 * figures.length + 340) / levels;
  points.forEach(({ rank }, i) => { if (rank === null) return; const before = stays.at(-1)?.at(-1); if (before === undefined || (before < i - 1 && at[i] - at[before] >= 500 / levels)) stays.push([]); stays.at(-1)!.push(i); });
  // The best stay of four weeks and today's rank are always there, and these two may be wider than their dates
  const top = bestOf(points, stays), best = (y: number) => y === heightOf(top);
  // One that ended a few days ago stands a little earlier, so that its end is seen
  const drawn = (i: number) => band.some(({ from, to }, n) => at[i] >= from - 0.1 && at[i] <= to + (n === band.length - 1 ? 200 / levels : 0.1));
  stays.forEach((stay, n) => { if ((n === stays.length - 1 || at[stay.at(-1)!] - at[stay[0]] > 380 / levels) && !stay.some(drawn)) wrong.push(`the stay from list ${stay[0]} to ${stay.at(-1)} is not drawn`); });
  // Off the list it is unprinted, but for what a figure needs, or two
  stays.slice(1).forEach((stay, n) => {
    const from = at[stays[n].at(-1)!], to = at[stay[0]], printed = band.reduce((sum, one) => sum + Math.max(0, Math.min(to, one.to) - Math.max(from, one.from)), 0);
    if (printed > 2 * room("50") + 200 / levels) wrong.push(`printed for ${printed.toFixed(0)} from list ${stays[n].at(-1)} to ${stay[0]}, where it was not`);
  });
  // The band goes from edge to edge without a hole, printed or not, and no printed piece is a hairline, or narrower than its figure
  const parts = [...band, ...off, ...guessed].sort((a, b) => a.from - b.from);
  [...parts, { from: 1000 }].forEach(({ from }, n) => { if (Math.abs(from - (parts[n - 1]?.to ?? 0)) > 0.2) wrong.push(`a hole or two pieces over each other at ${from}`); });
  // It is one ribbon: where the ink ends it goes on at the same height, and no edge ever jumps
  const ribbon = parts.map(({ path }) => edgesOf(path, 1000, 1000));
  parts.slice(1).forEach(({ from }, n) => { for (const side of [0, 1]) if (Math.abs(heightsAt(ribbon[n][side], from)[0] - heightsAt(ribbon[n + 1][side], from)[0]) > 12) wrong.push(`the band jumps at ${from}`); });
  parts.forEach(({ from, to }, n) => { for (const edge of ribbon[n]) if (edge.some(([x, y], i) => i && x > from && x < to && x - edge[i - 1][0] < 0.5 && Math.abs(y - edge[i - 1][1]) > 60)) wrong.push(`an edge stands on end between ${from} and ${to}`); });
  for (const { x } of words) if (!off.some(({ from, to }) => from < x - 1000 / levels && to > x + 1000 / levels)) wrong.push(`no room for the words at ${x}`);
  // An absence much longer than the words says that it is one, unless there is a long time without lists in it
  for (const { from, to } of off) if (to - from > 3500 / levels && !words.some(({ x }) => x > from && x < to) && !at.some((x, i) => i && x > from && at[i - 1] < to && day(i) - day(i - 1) > 20)) wrong.push(`nothing says that ${from} to ${to} is an absence`);
  // Three weeks on the list are always seen as printed band, for half of their time at the least
  for (const stay of stays) if (day(stay.at(-1)!) - day(stay[0]) >= 21) {
    const from = at[stay[0]], to = at[stay.at(-1)!], printed = band.reduce((sum, one) => sum + Math.max(0, Math.min(to, one.to) - Math.max(from, one.from)), 0);
    if (printed < (to - from) / 2) wrong.push(`of ${(day(stay.at(-1)!) - day(stay[0])).toFixed(0)} days from list ${stay[0]} only ${((100 * printed) / (to - from)).toFixed(0)}% is printed`);
  }
  band.forEach(({ from, to }) => { const own = ranks.filter(({ x }) => x > from && x < to); if (own.length ? to - from < room(own[0].text) - 0.2 : (to - from) * px < 16) wrong.push(`a piece of ${((to - from) * px).toFixed(1)} px at ${from} has ${own.length} figures`); });

  const edges = band.map(({ path }) => edgesOf(path, 1000, 1000)), real = band.map(({ path }) => edgesOf(path, wide, tall));
  band.forEach(({ from, to, path }, n) => {
    const [upper, lower] = edges[n];
    // Each level is at a rank it had, with three quarters of its dates near. Where they climb too steeply for that at any height, it is at their median
    const bends = [...path.matchAll(/H([-.\d]+)C\S+ (\S+) \S+ (\S+) (\S+) (\d+)/g)].map((one) => [(Number(one[1]) + Number(one[4])) / 2, Number(one[5])]), half = bends.length / 2;
    const turns = bends.slice(0, half).map(([x], i) => (x + bends[2 * half - 1 - i][0]) / 2), heights = [Number(path.match(/^M\S+ (\d+)/)![1]), ...bends.slice(0, half).map(([, y]) => y)];
    const inside = points.flatMap(({ rank }, i) => (rank !== null && at[i] >= from - 0.1 && at[i] <= to + 0.1 ? [i] : []));
    heights.forEach((y, i) => {
      const own = inside.filter((one) => at[one] >= (turns[i - 1] ?? from) - 0.1 && at[one] <= (turns[i] === undefined ? to + 0.1 : turns[i] - 0.1)), had = own.map((one) => points[one].rank!).sort((a, b) => a - b);
      if (!points.some(({ rank }) => rank !== null && heightOf(rank) === y)) wrong.push(`the level at ${from} at ${y} is not at a rank it had`);
      const near = (y: number) => had.filter((rank) => Math.abs(heightOf(rank) - y) <= NEAR).length / had.length;
      if (today && to === 1000 && i === half) {
        if (near(y) >= 0.75) count.levels++;
        // The band ends at today's rank. Where the dates there say something else it takes no more than a bend and a figure need, but for a stay without room for more
        if (y !== heightOf(today)) wrong.push(`the band ends at ${y}, not at today's ${heightOf(today)}`);
        const both = points.some(({ rank }, n) => rank !== null && at[n] > (turns[i - 1] ?? from) && close(rank, top));
        if (half && to - turns[i - 1] > 2000 / levels && !(both && close(today, top)) && had.slice(Math.max(0, (had.length >> 1) - 2), (had.length >> 1) + 3).every((rank) => Math.abs(rank - today) > 2 && Math.abs(heightOf(rank) - y) > NEAR)) wrong.push(`today's rank takes ${(to - turns[i - 1]).toFixed(0)}`);
        const ends = ranks.filter(({ x }) => x > (turns[i - 1] ?? from));
        if (ends.length !== 1 || ends[0].x < 1000 - 1000 / levels) wrong.push(`the figures at the end are ${ends.map(({ text, x }) => `${text} at ${x.toFixed(0)}`)}`);
        return;
      }
      if (!own.length || day(own.at(-1)!) - day(own[0]) < 21) return;
      // Where a level ends is read from its bends here, so that a date more or less may belong to it
      const middle = (had.length - 1) >> 1;
      count.levels++;
      if (best(y) || near(y) >= 0.75 - 1.5 / had.length) return;
      // The first one may be at the rank of the first list, for no longer than a bend and its figure need
      if (!i && from === 0 && points[own[0]].at === points[0].at && y === heightOf(points[0].rank!) && turns[0] <= 1200 / levels) return;
      // One that goes on through an absence is also the height of the stay on its other side: it lies within half a breadth of most of these, or near a quarter of them, or they are no longer than a bend
      if (((!i && from > 0) || (i === half && to < 1000)) && (near(y) > 0.25 || at[own.at(-1)!] - at[own[0]] < 750 / levels || Math.abs(heightOf(had[middle]) - y) <= THICK / 2)) return;
      count.steep++;
      if (had.some((rank) => near(heightOf(rank)) >= 0.75 + 3.5 / had.length) || y < heightOf(had[Math.max(0, middle - 2)]) - NEAR || y > heightOf(had[Math.min(had.length - 1, middle + 2)]) + NEAR) wrong.push(`the level at ${y} from list ${own[0]} has ${near(y).toFixed(2)} of its dates near: ${had}`);
    });
    // Wherever the band is, also in a bend, the rank of the date is in it or near it
    for (const i of inside) {
      const [a, b] = [Math.min(...heightsAt(upper, at[i])), Math.max(...heightsAt(lower, at[i])) - THICK], y = heightOf(points[i].rank!);
      count.dates++;
      if (y >= Math.min(a, b) - NEAR && y <= Math.max(a, b) + NEAR) count.near++;
    }
  });

  // At right angles the ribbon is one breadth, printed or not: the shortest way from one edge to the other. Never a block that covers several ranks
  parts.forEach(({ from, to, path }) => {
    const both = edgesOf(path, wide, tall);
    if (both.some((edge) => edge.some(([x], i) => i && x < edge[i - 1][0] - 0.1))) wrong.push(`a knot in the piece from ${from}`);
    for (const [edge, other] of [both, both.toReversed()]) for (const [i, dot] of edge.entries()) {
      if (dot[0] < from * px || dot[0] > to * px || dot[1] === edge[i - 1]?.[1]) continue;
      const breadth = distance(dot, other, 2 * thick);
      if (breadth < (levels < 14 ? 0.5 : 0.63) * thick || breadth > 1.25 * thick) { wrong.push(`${breadth.toFixed(0)} px broad at ${dot[0].toFixed(0)}`); return; }
    }
  });

  // No bend is a wall: each edge of one that goes half a breadth or more runs at least 0.36 of its drop along the screen
  for (const { path } of parts) for (const [, x0, y0, x1, y1] of path.matchAll(/H([-.\d]+)C\S+ (\S+) \S+ \S+ (\S+) (\d+)/g)) {
    const drop = Math.abs(Number(y1) - Number(y0)), run = Math.abs(Number(x1) - Number(x0));
    if (drop >= THICK / 2 && run < (0.9 * TIGHT * drop * broad) / THICK) { wrong.push(`an edge at ${x0} drops ${drop} and runs only ${run.toFixed(0)}`); break; }
  }

  if (!ranks.length || (today && ranks.reduce((a, b) => (b.x >= a.x ? b : a)).text !== String(today))) wrong.push(`the last figure is not today's, ${today}`);
  if (today && today > top + 2 && highest === top && !ranks.some((one) => one.y === heightOf(top) + THICK / 2) && band.some(({ path, from, to }) => levelsOf(path).some(best) && to - from > (325 * String(top).length + 341 + (levelsOf(path).length - 1) * 700) / levels)) wrong.push(`the best stay, ${top}, has no figure`);
  for (const { text, x, y } of ranks) {
    const half = 0.215 * size * text.length, high = (y * tall) / 1000;
    if (!band.some(({ path }) => levelsOf(path).includes(y - THICK / 2))) wrong.push(`the figure ${text} stands on no level`);
    const read = points[at.reduce((a, one, i) => (Math.abs(one - x) < Math.abs(at[a] - x) ? i : a), 0)].rank;
    // The higher the band, the better the figure
    const against = (said: number) => ranks.some((one) => one.x !== x && Math.sign(one.y - y) !== Math.sign(Number(one.text) - said));
    if (against(Number(text))) wrong.push(`the figure ${text} at ${x.toFixed(0)} is not in the order of the heights`);
    // It is what the list under it says. Only the best stay's, when that was given its room, stands as near to its lists as it can, and so does one that would be out of order
    const about = (rank: number | null) => rank !== null && Math.abs(rank - Number(text)) <= (Number(text) > 10 ? 2 : 1);
    if (!(today && x === Math.max(...ranks.map(({ x }) => x))) && read !== Number(text) && !(y === heightOf(Number(text)) + THICK / 2 && (read === null || Number(text) === top || against(read)) && points.some(({ rank }, i) => about(rank) && Math.abs(at[i] - x) < 1000 / levels))) wrong.push(`the figure ${text} at ${x.toFixed(0)} stands where it was ${read}`);
    if (highest === top && y === heightOf(top) + THICK / 2 && Number(text) !== top && x !== Math.max(...ranks.map(({ x }) => x)) && points.some(({ rank }, i) => rank === top && Math.abs(at[i] - x) < 450 / levels)) wrong.push(`the best stay says ${text} at ${x.toFixed(0)}, not ${top}`);
    // Printed all round the figure, with air on both sides
    const n = band.findIndex(({ from, to }) => x > from && x < to);
    const bare = n < 0 ? "stands beside the band" : [-1, 1].flatMap((way) => {
      const at = x * px + way * (half + 7);
      return at < band[n].from * px || at > band[n].to * px ? ["is too near a cut"] : Math.max(...heightsAt(real[n][0], at)) > high - 0.36 * size || Math.min(...heightsAt(real[n][1], at)) < high + 0.36 * size ? ["is too near a bend"] : [];
    })[0];
    if (bare) wrong.push(`the figure ${text} at ${x.toFixed(0)} ${bare}`);
  }
  return wrong;
}

/** On which days this account has a list, today last, and the rank of every artist, song and album on each. */
function listsOf(account: (typeof accounts)[number], range: string) {
  const days = [...visitsOf(account), 0], ranks = new Map<string, (number | null)[]>();
  days.forEach((ago, i) => {
    const { artists, tracks } = topItems(account, range, ago) as unknown as Record<string, { id: string; album: { id: string } }[]>, songs = new Map<string, number>();
    for (const { album } of tracks) songs.set(album.id, (songs.get(album.id) ?? 0) + 1);
    for (const list of [artists.map(({ id }) => id), tracks.map(({ id }) => id), [...songs].sort((a, b) => b[1] - a[1]).map(([id]) => id)]) list.forEach((id, n) => {
      if (!ranks.has(id)) ranks.set(id, days.map(() => null));
      ranks.get(id)![i] = n + 1;
    });
  });
  return [...ranks].map(([id, places]) => ({ id, points: places.map((rank, i): Point => ({ at: new Date(Date.UTC(2026, 11, 25, 18) - days[i] * DAY).toISOString(), rank })) }));
}

// Every artist, song and album on today's list and a fifth of the others, each in one shape of the screen (with ALL=1 every one in all four), of every account with a history, in all three periods, on the days and in the order that the stand-in saves them, and today
for (const account of accounts.filter(({ days, key }) => days && key !== "down")) for (const range of Object.keys(RANGES)) test(`the bands of ${account.key}, ${range}: the height is the rank held around then, a figure stands where the list says so, cuts and pieces can be seen, one breadth, and it ends at today's rank`, { timeout: 60_000 }, () => {
  const items = listsOf(account, range), wrong: string[] = [], count = { dates: 0, near: 0, levels: 0, steep: 0 };
  assert.ok(items.length > 100);
  let turn = 0;
  for (const { id, points } of items) {
    turn++;
    if (!process.env.ALL && points.at(-1)!.rank === null && turn % 5) continue;
    for (const [n, screen] of SCREENS.entries()) if (process.env.ALL || turn % SCREENS.length === n) {
      const shown = historyOf(points, REAL[n >> 1]), least = recent(points, REAL[n >> 1].fewer.at(-1)!);
      for (const one of faults(shown.points, screen, count)) wrong.push(`${id} ${screen.wide}: ${one}`);
      const { lies } = shown.pictures[n % 2];
      if (lies >= 14 && shown.points.length > least.length && REAL[n >> 1].shapes.every(({ levels, broad }) => drawHistory(least, levels, broad).lies < 14)) wrong.push(`${id} ${screen.wide}: ${lies} days far from the lists, and fewer months are not`);
    }
  }
  if (process.env.COUNT) console.log(account.key, range, JSON.stringify(count));
  assert.deepEqual([wrong.length, wrong.slice(0, 8)], [0, []]);
});

test("one more saved list never takes the best four weeks away", { timeout: 60_000 }, () => {
  const wrong: string[] = [], { months, levels, broad } = SCREENS[0];
  for (const { id, points } of listsOf(accounts[0], "short_term")) if (points.at(-1)!.rank && !id.startsWith("ALB")) for (let end = points.length - 40; end <= points.length; end++) {
    const shown = recent(points.slice(0, end), months);
    if (shown.at(-1)!.rank === null) continue;
    const since = missing(shown, drawHistory(shown, levels, broad).band);
    if (since) wrong.push(`${id} on list ${end}: ${since}`);
  }
  assert.deepEqual(wrong, []);
});
