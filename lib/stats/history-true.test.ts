import { test } from "node:test";
import assert from "node:assert/strict";
import { accounts, DAY, RANGES, topItems } from "@/scripts/stand-in/history.mjs";
import { drawHistory, THICK, type Point } from "./history";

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
const SCREENS = [{ wide: 360, tall: 240, levels: 7, broad: 200, stay: 9 }, { wide: 480, tall: 240, levels: 8, broad: 150, stay: 10 }, { wide: 1024, tall: 384, levels: 14, broad: 110, stay: 12 }, { wide: 1440, tall: 384, levels: 14, broad: 82, stay: 14 }];

/** Everything that would make the band say something that is not so, or look like something other than one broad band. */
function faults(points: Point[], { wide, tall, levels, broad, stay }: (typeof SCREENS)[number]): string[] {
  const { band, at, ranks } = drawHistory(points, levels, broad), wrong: string[] = [], px = wide / 1000, thick = (THICK * tall) / 1000;
  const height = new Map<number, number>(), rankAt = (y: number, rank: number) => { if ((height.get(rank) ?? y) !== y) wrong.push(`number ${rank} has two heights`); height.set(rank, y); };
  const stays: { first: number; last: number }[] = [];
  points.forEach(({ rank }, i) => { if (rank !== null) { if (i && points[i - 1].rank !== null) stays.at(-1)!.last = i; else stays.push({ first: i, last: i }); } });
  points.forEach(({ rank }, i) => { if (rank === null && band.some(({ from, to }) => at[i] >= from && at[i] <= to)) wrong.push(`printed on list ${i}, where it was not`); });
  band.slice(1).forEach(({ from }, i) => { if (from < band[i].to) wrong.push(`piece ${i + 1} lies over the one before`); });
  const edges = band.map(({ path }) => edgesOf(path, wide, tall));
  for (const { first, last } of stays) {
    // Where no list was saved for a long time a stay has more than one piece
    const after = first ? at[first - 1] : -1, until = last < points.length - 1 ? at[last + 1] : 1001, own = band.flatMap(({ from, to }, n) => (from > after && to < until ? [n] : []));
    if (!own.length) { wrong.push(`list ${first} to ${last} is not drawn`); continue; }
    rankAt(edges[own[0]][0][0][1], points[first].rank!);
    rankAt(edges[own.at(-1)!][0].at(-1)![1], points[last].rank!);
    const { from, to } = band[own[0]];
    if (own.length === 1 && first && last < points.length - 1 && (to - from) * px < Math.min(stay, (until - after - 8.2) * px)) wrong.push(`list ${first} to ${last} is only ${((to - from) * px).toFixed(1)} px`);
  }
  // A short piece may have none of the points in it, so its middle and ends are looked at too
  if (!band.some(({ from, to }, n) => edges[n][0].some(([x, y]) => y < 0.5 && x >= from * px && x <= to * px) || [from, (from + to) / 2, to].some((x) => Math.min(...heightsAt(edges[n][0], x * px)) < 0.5))) wrong.push("its best rank is not drawn");
  if (new Set(height.values()).size < Math.min(height.size, 2)) wrong.push("ranks that differ stand on one height");
  const ups = [...height].sort((a, b) => a[0] - b[0]);
  ups.slice(1).forEach(([rank, y], i) => { if (y < ups[i][1]) wrong.push(`number ${rank} stands above number ${ups[i][0]}`); });

  band.forEach(({ from, to }, n) => {
    const [upper, lower] = edges[n], room = (to - from) * px;
    if ([upper, lower].some((edge) => edge.some(([x], i) => i && x < edge[i - 1][0] - 0.1))) wrong.push(`a knot in the piece from ${from}`);
    // At right angles: the shortest way from one edge to the other
    for (const [i, dot] of upper.entries()) {
      if (dot[0] < from * px || dot[0] > to * px || dot[1] === upper[i - 1]?.[1]) continue;
      const breadth = distance(dot, lower, thick);
      if (breadth < 0.7 * Math.min(thick, room)) { wrong.push(`${breadth.toFixed(0)} px broad at ${dot[0].toFixed(0)} in a piece of ${room.toFixed(0)} px`); return; }
    }
  });
  const size = levels < 14 ? Math.min(48, 0.11 * wide) : Math.min(64, 0.056 * wide);
  const today = points.at(-1)!.rank;
  if (!ranks.length || (today && ranks.reduce((a, b) => (b.x > a.x ? b : a)).text !== String(today))) wrong.push(`the last figure is not today's, ${today}`);
  for (const { text, x, y, beside } of ranks) {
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
for (const account of accounts.filter(({ days, key }) => days && key !== "down")) for (const range of Object.keys(RANGES)) test(`the bands of ${account.key}, ${range}: cut at every absence, and each stay begins and ends at its real rank, one breadth, and air round the figures`, { timeout: 60_000 }, () => {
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
    // The overview gives every list, the page of an artist, song or album those since it first came in
    const since = places.findIndex((rank) => rank !== null);
    for (const shown of since ? [points, points.slice(since)] : [points]) for (const screen of SCREENS)
      for (const one of faults(shown, screen)) wrong.push(`${id} ${screen.wide}: ${one}`);
  }
  assert.deepEqual([wrong.length, wrong.slice(0, 8)], [0, []]);
});
