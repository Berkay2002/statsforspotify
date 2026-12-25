import { test } from "node:test";
import assert from "node:assert/strict";
import { briefBest, openingOf, placeOf, when } from "./facts";
import type { Point } from "./history";

const now = new Date("2026-06-30T12:00:00Z");
/** One list a day, the last one today. */
const until = (ranks: (number | null)[], end = "2026-06-30T05:00:00Z"): Point[] => ranks.map((rank, i) => ({ at: new Date(Date.parse(end) - (ranks.length - 1 - i) * 86_400_000).toISOString(), rank }));

test("a place is now, on a day that is over, or gone since the first list without it", () => {
  assert.deepEqual(placeOf(until([3, 1]), now), { rank: 1, on: null });
  assert.deepEqual(placeOf(until([3, 1], "2026-06-29T18:00:00Z"), now), { rank: 1, on: null });
  assert.deepEqual(placeOf(until([3, 1], "2026-06-28T23:00:00Z"), now), { rank: 1, on: "2026-06-28T23:00:00.000Z" });
  assert.deepEqual(placeOf(until([40, 48, null, null]), now), { left: "2026-06-29T05:00:00.000Z" });
  assert.equal(placeOf(until([null, null]), now), null);
  assert.equal(placeOf([], now), null);
});

test("a day says its year only when it is another one", () => {
  assert.equal(when("2026-01-02T05:00:00Z", now), "2 January");
  assert.equal(when("2025-12-31T23:00:00Z", now), "31 December 2025");
});

const off = (days: number) => Array(days).fill(null);
test("a page without a period opens the first where it stands now, else the one where it was last", () => {
  const open = (short: Point[], medium: Point[], long: Point[]) => openingOf([{ range: "short_term", points: short }, { range: "medium_term", points: medium }, { range: "long_term", points: long }]);
  assert.equal(open(until([4, 4]), until([1, 1]), until([2, 2])), "short_term");
  assert.equal(open(until([48, null]), until([null, null]), until([null, 5])), "long_term");
  assert.equal(open(until([48, null, null, null]), until([null, null, 40, null]), until([null, 30, null, null])), "medium_term");
  assert.equal(open([], until([null, null]), until([null])), "short_term"); // never on any
});

test("two weeks at the most on a list it has left say only their best number", () => {
  assert.equal(briefBest(until([...off(60), 50, 48, 49, ...off(57)])), 48);
  assert.equal(briefBest(until([50, ...off(90), ...Array(13).fill(44), ...off(9)])), 44);
  assert.equal(briefBest(until([...Array(20).fill(44), ...off(9)])), null);
  assert.equal(briefBest(until([...off(60), 50, 48])), null); // there now
  assert.equal(briefBest(until([null, null])), null);
  assert.equal(briefBest([]), null);
  // Somebody who comes once a week: a list stands for its week
  assert.equal(briefBest(until([...Array(4).fill(30), ...off(4)]).map(({ rank }, i) => ({ at: new Date(Date.UTC(2026, 3, 1 + 7 * i)).toISOString(), rank }))), null);
});
