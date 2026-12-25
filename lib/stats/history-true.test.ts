import { test } from "node:test";
import assert from "node:assert/strict";
import { accounts, DAY, RANGES, topItems } from "@/scripts/stand-in/history.mjs";
import { drawHistory, recent, THICK, type Point } from "./history";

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

// The narrowest width of each shape in rank-history.tsx, with its height in bands.css, and a common one of the broadest
const SCREENS = [{ months: 12, wide: 360, tall: 240, levels: 7, broad: 200, stay: 9 }, { months: 12, wide: 480, tall: 240, levels: 8, broad: 150, stay: 10 }, { months: 24, wide: 1024, tall: 384, levels: 14, broad: 110, stay: 12 }, { months: 24, wide: 1440, tall: 384, levels: 14, broad: 82, stay: 14 }];

/** Everything that would make the band say something that is not so, or look like something other than one broad band. */
function faults(points: Point[], { wide, tall, levels, broad, stay }: (typeof SCREENS)[number]): string[] {
  const { band, at, ranks } = drawHistory(points, levels, broad), wrong: string[] = [], px = wide / 1000, thick = (THICK * tall) / 1000;
  const last = points.length - 1, today = points[last].rank, size = levels < 14 ? Math.min(48, 0.11 * wide) : Math.min(64, 0.056 * wide);
  const seen = points.flatMap(({ rank }) => rank ?? []), scale = (rank: number) => Math.log(rank + 3), top = Math.min(...seen);
  const heightOf = (rank: number) => Math.round(((scale(rank) - scale(top)) / (scale(Math.max(...seen, top + 6)) - scale(top))) * (1000 - THICK));
  const stays: { first: number; last: number }[] = [];
  points.forEach(({ rank }, i) => { if (rank !== null) { if (i && points[i - 1].rank !== null) stays.at(-1)!.last = i; else stays.push({ first: i, last: i }); } });
  points.forEach(({ rank }, i) => { if (rank === null && band.some(({ from, to }) => at[i] >= from && at[i] <= to)) wrong.push(`printed on list ${i}, where it was not`); });
  band.slice(1).forEach(({ from, to }, i) => {
    const before = band[i], off = points.some(({ rank }, n) => rank === null && at[n] > before.to && at[n] < from);
    if (from < before.to) wrong.push(`piece ${i + 1} lies over the one before`);
    // Two that are 1 px thin already have nothing left to give
    if (off && (from - before.to) * px < 3 && Math.max(to - from, before.to - before.from) * px > 2) wrong.push(`only ${((from - before.to) * px).toFixed(1)} px between ${before.to} and ${from}`);
  });
  const edges = band.map(({ path }) => edgesOf(path, wide, tall)), up = (y: number) => (y * tall) / 1000, same = (a: number, b: number) => Math.abs(a - b) < 0.3;
  for (const { first, last: end } of stays) {
    // Where no list was saved for a long time a stay has more than one piece
    const after = first ? at[first - 1] : -1, until = end < last ? at[end + 1] : 1001, own = band.flatMap(({ from, to }, n) => (from > after && to < until ? [n] : []));
    if (!own.length) { wrong.push(`list ${first} to ${end} is not drawn`); continue; }
    if (own.length > 1) continue;
    const { from, to } = band[own[0]], [upper] = edges[own[0]], room = (to - from) * px, name = `list ${first} to ${end}`;
    const best = Math.min(...points.slice(first, end + 1).map(({ rank }) => rank!)), left = upper[0][1], right = upper.at(-1)![1], highest = Math.min(...upper.map(([, y]) => y));
    if (first && end < last && room < Math.min(stay, (until - after) * px - 0.14 * (wide / levels))) wrong.push(`${name} is only ${room.toFixed(1)} px`);
    if (upper.every(([, y]) => y === left)) {
      const rank = end === last ? today! : best, figure = ranks.some(({ x, beside }) => !beside && x > from && x < to);
      if (!figure && room > (wide / levels) * (0.35 + 0.325 * String(rank).length)) wrong.push(`${name} has room for its figure`);
      if (figure || end === last ? !same(left, up(heightOf(rank))) : !points.some(({ rank: other }) => other && Math.abs(scale(other) - scale(rank)) < 0.2 && same(left, up(heightOf(other))))) wrong.push(`${name} is level, but not at ${rank}`);
    } else {
      if (!same(right, up(heightOf(points[end].rank!)))) wrong.push(`${name} does not end at its rank`);
      if (!same(left, up(heightOf(points[first].rank!))) && !(end === last && same(left, up(heightOf(best))))) wrong.push(`${name} does not begin at its rank`);
      if (!same(highest, up(heightOf(best)))) wrong.push(`${name} bends, but not to its best, ${best}`);
    }
  }

  band.forEach(({ from, to }, n) => {
    const [upper, lower] = edges[n], room = (to - from) * px;
    if ([upper, lower].some((edge) => edge.some(([x], i) => i && x < edge[i - 1][0] - 0.1))) wrong.push(`a knot in the piece from ${from}`);
    // At right angles: the shortest way from one edge to the other. Never a block that covers several ranks
    for (const [edge, other] of [[upper, lower], [lower, upper]]) for (const [i, dot] of edge.entries()) {
      if (dot[0] < from * px || dot[0] > to * px || dot[1] === edge[i - 1]?.[1]) continue;
      const breadth = distance(dot, other, 2 * thick);
      if (breadth < 0.7 * Math.min(thick, room) || breadth > 1.25 * thick) { wrong.push(`${breadth.toFixed(0)} px broad at ${dot[0].toFixed(0)} in a piece of ${room.toFixed(0)} px`); return; }
    }
    if (upper.every(([, y]) => y === upper[0][1]) && !same(Math.max(...lower.map(([, y]) => y)) - upper[0][1], thick)) wrong.push(`the level piece from ${from} covers more than one rank`);
  });
  if (!ranks.length || (today && ranks.reduce((a, b) => (b.x > a.x ? b : a)).text !== String(today))) wrong.push(`the last figure is not today's, ${today}`);
  for (const { text, x, y, beside } of ranks) {
    if (!beside && y !== heightOf(Number(text)) + THICK / 2) wrong.push(`the figure ${text} stands at the height of another rank`);
    // Printed all round the figure, with air on both sides
    const n = band.findIndex(({ from, to }) => x > from && x < to), half = 0.215 * size * text.length, high = (y * tall) / 1000;
    if (beside) {
      // Wholly on the page's own ground, and on the screen
      const [left, right] = [x * px - half - 2, x * px + half + 2], touches = edges.some(([upper, lower], i) => [0, 0.25, 0.5, 0.75, 1].map((part) => left + part * (right - left)).concat(band[i].from * px, band[i].to * px).some((at) => at >= left && at <= right && at >= band[i].from * px && at <= band[i].to * px && Math.min(...heightsAt(upper, at)) < high + 0.37 * size && Math.max(...heightsAt(lower, at)) > high - 0.37 * size));
      if (touches || left < 0 || right > wide || high < 0.37 * size || high > tall - 0.37 * size) wrong.push(`the figure ${text} beside the band at ${x.toFixed(0)} is not clear of it`);
      continue;
    }
    const bare = n < 0 ? "stands beside the band" : [-1, 1].flatMap((way) => {
      const at = x * px + way * (half + 7.5);
      return at < band[n].from * px || at > band[n].to * px ? ["is too near a cut"] : Math.max(...heightsAt(edges[n][0], at)) > high - 0.36 * size || Math.min(...heightsAt(edges[n][1], at)) < high + 0.36 * size ? ["is too near a bend"] : [];
    })[0];
    if (bare) wrong.push(`the figure ${text} at ${x.toFixed(0)} ${bare}`);
  }
  return wrong;
}

// Every artist, song and album of every account with a history, in all three periods
for (const account of accounts.filter(({ days, key }) => days && key !== "down")) for (const range of Object.keys(RANGES)) test(`the bands of ${account.key}, ${range}: cut at every absence, and each stay at its real rank, one breadth and no blocks, and air round the figures`, { timeout: 60_000 }, () => {
  const days: number[] = [];
  for (let ago = account.days; ago >= account.lastSeen; ago -= account.every + (days.length % 11 === 7 ? account.every * 2 : 0)) days.push(ago);
  const ranks = new Map<string, (number | null)[]>(), wrong: string[] = [];
  days.forEach((ago, i) => {
    const { artists, tracks } = topItems(account, range, ago) as unknown as Record<string, { id: string; album: { id: string } }[]>;
    for (const list of [artists.map(({ id }) => id), tracks.map(({ id }) => id), [...new Set(tracks.map(({ album }) => album.id))]]) list.forEach((id, n) => {
      if (!ranks.has(id)) ranks.set(id, days.map(() => null));
      ranks.get(id)![i] = n + 1;
    });
  });
  assert.ok(ranks.size > 100);
  for (const [id, places] of ranks) {
    const points = places.map((rank, i) => ({ at: new Date(Date.UTC(2026, 11, 25, 18) - days[i] * DAY).toISOString(), rank }));
    for (const screen of SCREENS) for (const one of faults(recent(points, screen.months), screen)) wrong.push(`${id} ${screen.wide}: ${one}`);
  }
  assert.deepEqual([wrong.length, wrong.slice(0, 8)], [0, []]);
});
