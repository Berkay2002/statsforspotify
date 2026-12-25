import { test } from "node:test";
import assert from "node:assert/strict";
import { accounts, DAY, RANGES, topItems } from "@/scripts/stand-in/history.mjs";
import { drawHistory, THICK, type Point } from "./history";

/** The pieces of a drawing: from where to where, and how high each begins and ends. */
const piecesOf = (path: string) => path.split("M").slice(1).map((piece) => {
  const [, from, first] = piece.match(/^(\S+) ([\d.-]+)/)!, [, to, bottom] = piece.match(/H([\d.]+)V(\d+)/)!;
  return { from: Number(from), to: Number(to), first: Number(first), last: Number(bottom) - THICK };
});

/** Everything that would make the band say something that is not so. */
function untruths(points: Point[], levels: number): string[] {
  const { band, at, ranks } = drawHistory(points, levels), pieces = piecesOf(band), wrong: string[] = [];
  const height = new Map<number, number>(), rankAt = (y: number, rank: number) => { if ((height.get(rank) ?? y) !== y) wrong.push(`number ${rank} has two heights`); height.set(rank, y); };
  const stays: { first: number; last: number }[] = [];
  points.forEach(({ rank }, i) => { if (rank !== null) { if (i && points[i - 1].rank !== null) stays.at(-1)!.last = i; else stays.push({ first: i, last: i }); } });
  points.forEach(({ rank }, i) => { if (rank === null && pieces.some(({ from, to }) => at[i] >= from && at[i] <= to)) wrong.push(`printed on list ${i}, where it was not`); });
  for (const { first, last } of stays) {
    // Where no list was saved for a long time a stay has more than one piece
    const own = pieces.filter(({ from, to }) => to >= at[first] - 0.05 - 8 && from <= at[last] + 0.05 + 8 && !points.some(({ rank }, i) => rank === null && ((at[i] < at[first] && at[i] > from) || (at[i] > at[last] && at[i] < to) || (i < first && to < at[i]) || (i > last && from > at[i]))));
    if (!own.length) { wrong.push(`list ${first} to ${last} is not drawn`); continue; }
    rankAt(own[0].first, points[first].rank!);
    rankAt(own.at(-1)!.last, points[last].rank!);
  }
  if (new Set(height.values()).size < Math.min(height.size, 2)) wrong.push("ranks that differ stand on one height");
  const ups = [...height].sort((a, b) => a[0] - b[0]);
  ups.slice(1).forEach(([rank, y], i) => { if (y < ups[i][1]) wrong.push(`number ${rank} stands above number ${ups[i][0]}`); });
  for (const { text, x } of ranks) if (!pieces.some(({ from, to }) => x > from && x < to)) wrong.push(`the figure ${text} stands beside the band`);
  return wrong;
}

// Every artist, song and album of every account with a history, in all three periods
for (const account of accounts.filter(({ days, key }) => days && key !== "down")) for (const range of Object.keys(RANGES)) test(`the bands of ${account.key}, ${range}: cut at every absence, and each stay begins and ends at its real rank`, () => {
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
    for (const shown of [points, points.slice(places.findIndex((rank) => rank !== null))]) for (const levels of [7, 14])
      for (const one of untruths(shown, levels)) wrong.push(`${id} ${levels}: ${one}`);
  }
  assert.deepEqual([wrong.length, wrong.slice(0, 8)], [0, []]);
});
