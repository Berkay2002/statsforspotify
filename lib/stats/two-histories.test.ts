import { test } from "node:test";
import assert from "node:assert/strict";
import type { Point } from "./history";
import { drawTwo, SHOWS, THIN } from "./two-histories";

const monthly = (...ranks: (number | null)[]): Point[] => ranks.map((rank, i) => ({ at: new Date(Date.UTC(2026, i, 1)).toISOString(), rank }));
const draw = (theirs: Point[], yours: Point[]) => drawTwo(theirs, yours, 5, 180, ["Iris", "You"], { wide: 30, tall: 75 });
const heights = (path: string) => [...path.matchAll(/M[\d.-]+ ([\d.-]+)/g)].map(([, y]) => Number(y));

test("on the same rank they lie half on each other, and both figures can be read", () => {
  const { theirs, yours, figures } = draw(monthly(3, 3, 3, 3), monthly(3, 3, 3, 3)), [a, b] = [heights(theirs!)[0], heights(yours!)[0]];
  assert.equal(b - a, SHOWS);
  assert.deepEqual(figures.map(({ whose, text }) => whose + text), ["theirs3", "yours3"]);
  const better = draw(monthly(1, 30, 30, 30), monthly(null, 29, 29, 29)), thirty = better.figures.find(({ text }) => text === "30")!.y - THIN / 2;
  assert.equal(Math.round(thirty - heights(better.yours!)[0]), SHOWS, "the better one stays above");
});

test("a better rank is higher, whoever has it", () => {
  const { theirs, yours, figures } = draw(monthly(9, 9, 9, 9), monthly(1, 1, 1, 1));
  assert.ok(heights(yours!)[0] < heights(theirs!)[0]);
  assert.deepEqual(figures.map(({ whose, text }) => whose + text).sort(), ["theirs9", "yours1"]);
});

test("whoever came later starts later, with the name where the band starts", () => {
  const { yours, labels } = draw(monthly(4, 4, 4, 4, 4, 4), monthly(null, null, null, 8, 8, 8));
  assert.ok(Number(yours!.match(/^M([\d.]+)/)![1]) > 400);
  assert.equal(labels[0].x, 0);
  assert.ok(labels[1].x > 400);
});

test("only one of them ever had it", () => {
  const only = draw(monthly(2, 3, 2), monthly(null, null, null));
  assert.equal(only.yours, null);
  assert.deepEqual(only.labels.map(({ whose }) => whose), ["theirs"]);
});

test("names never lie on each other or on the other band when there is room", () => {
  const { labels } = draw(monthly(5, 5, 5, 5), monthly(5, 5, 5, 5));
  assert.ok(Math.abs(labels[0].y - labels[1].y) >= 75);
});
