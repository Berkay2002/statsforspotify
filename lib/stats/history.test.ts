import { test } from "node:test";
import assert from "node:assert/strict";
import { drawHistory, monthsOf, withToday, type Point } from "./history";

const daily = (ranks: (number | null)[], from = "2026-01-10"): Point[] => ranks.map((rank, i) => ({ at: new Date(Date.parse(from) + i * 86_400_000).toISOString(), rank }));
const draw = (points: Point[]) => drawHistory(points, 7);
const pieces = (path: string) => path.match(/M/g)?.length ?? 0;

test("an absence is a cut, and the band is whole where it is on the list", () => {
  assert.equal(pieces(draw(daily([...Array(40).fill(3), ...Array(10).fill(null), ...Array(40).fill(1)])).band), 2);
  assert.equal(pieces(draw(daily(Array(90).fill(4))).band), 1);
  assert.equal(draw(daily([null, null])).band, "");
});

test("a long time without saved lists is guessed, not printed", () => {
  const picture = draw([...daily(Array(30).fill(5)), ...daily(Array(30).fill(2), "2026-06-01")]);
  assert.equal(pieces(picture.band), 2);
  assert.equal(pieces(picture.guessed), 1);
});

test("thousands of points become a short drawing with the first, the best and the last rank on it", () => {
  const ranks = Array.from({ length: 3000 }, (_, i) => 6 + ((i * 7) % 40));
  ranks[1500] = 1;
  const picture = draw(daily(ranks, "2018-01-01")), shown = picture.ranks.map(({ text }) => text);
  assert.ok(picture.kept.length <= 7 && picture.band.length < 1000);
  for (const rank of [ranks[0], 1, ranks.at(-1)!]) assert.ok(shown.includes(String(rank)), String(rank));
});

test("the first, the best and the last rank all show when they lie close together", () => {
  const shown = (...ranks: number[]) => { const { ranks: figures } = draw(daily(ranks)); figures.slice(1).forEach(({ x }, i) => assert.ok(x - figures[i].x >= 90, `${ranks[0]}: ${figures.map((one) => one.x)}`)); return figures.map(({ text }) => text); };
  const first = shown(20, 14, 1, 3, ...Array(400).fill(5), 6);
  assert.deepEqual([first[0], first[1], first.at(-1)], ["20", "1", "6"]);
  assert.deepEqual(shown(...Array(400).fill(9), 4, 1, 2, 7).slice(-2), ["1", "7"]);
  assert.deepEqual(shown(20, 1, 8), ["20", "1", "8"]);
});

test("the history ends with the list on the page, also while today's is being saved", () => {
  const saved = daily([4, 6]), now = "2026-01-11T18:00:00.000Z";
  assert.deepEqual(withToday(saved, 2, now).map(({ rank }) => rank), [4, 2]);
  assert.deepEqual(withToday(saved, 2, "2026-01-12T00:10:00.000Z").map(({ rank }) => rank), [4, 6, 2]);
});

test("a short absence is a cut too, and every figure is a rank it really had", () => {
  const points = daily(Array.from({ length: 400 }, (_, i) => (i % 60 < 2 ? null : 1 + (i % 23)))), picture = draw(points);
  assert.equal(pieces(picture.band), 7);
  for (const { text } of picture.ranks) assert.ok(points.some(({ rank }) => rank === Number(text)));
});

test("months never come too close, a January says its year, and a few days get dates", () => {
  const xs = monthsOf(daily(Array(700).fill(1)), 130);
  assert.ok(xs.some(({ text }) => text === "2027"));
  xs.slice(1).forEach(({ x }, i) => assert.ok(x - xs[i].x >= 130));
  assert.deepEqual(monthsOf(daily([1, 1, 2]), 130).map(({ text }) => text), ["10 Jan", "12 Jan"]);
});

test("one saved list is one whole band", () => {
  const picture = draw(daily([7]));
  assert.ok(picture.band.startsWith("M0 ") && picture.band.includes("H1000"));
  assert.deepEqual(picture.ranks.map(({ text }) => text), ["7"]);
});

test("no piece is a thin stripe, also when it was on and off the list all the time", () => {
  const widths = (path: string) => path.split("M").slice(1).map((piece) => { const xs = [...piece.matchAll(/(?:^|H)(\d+)/g)].map(([, x]) => Number(x)); return Math.max(...xs) - Math.min(...xs); });
  const flicker = daily(Array.from({ length: 1100 }, (_, i) => ((i * 7919) % 97 < 9 || i === 1099 ? 45 + (i % 5) : null)));
  for (const points of [flicker, daily([...Array(200).fill(null), 48, ...Array(200).fill(null)]), daily([...Array(200).fill(null), 48]), daily([48, ...Array(200).fill(null)])]) {
    const picture = draw(points);
    assert.ok(picture.ranks.length > 0);
    for (const width of widths(picture.band)) assert.ok(width >= 85, String(width));
  }
});

test("a rank that lasts until today is written once, today", () => {
  const points = Array.from({ length: 60 }, (_, i) => ({ at: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(), rank: i < 20 ? 30 : 12 }));
  const { ranks } = drawHistory(points, 7);
  assert.deepEqual(ranks.map(({ text }) => text), ["30", "12"]);
  assert.ok(ranks[1].x > 850);
});
