import { test } from "node:test";
import assert from "node:assert/strict";
import { placeOf, when } from "./facts";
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
