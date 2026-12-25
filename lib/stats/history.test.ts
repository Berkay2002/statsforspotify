import { test } from "node:test";
import assert from "node:assert/strict";
import { drawHistory, monthsOf, type Point } from "./history";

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
