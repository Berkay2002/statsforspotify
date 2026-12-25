import assert from "node:assert/strict";
import { test } from "node:test";
import { comparisonCutoff, nextVisitCookie } from "./since";
import { movementOf, movementText } from "./changes";

const now = new Date("2026-12-25T10:00:00Z");

test("a new day compares with the end of the last visit's day", () => {
  assert.equal(comparisonCutoff("2026-12-01.2026-12-20", now), "2026-12-21T00:00:00.000Z");
});

test("the second look on one day still compares with the visit before it", () => {
  const cookie = nextVisitCookie("2026-12-01.2026-12-20", now);
  assert.equal(cookie, "2026-12-20.2026-12-25");
  assert.equal(nextVisitCookie(cookie, now), cookie);
  assert.equal(comparisonCutoff(cookie, now), "2026-12-21T00:00:00.000Z");
});

test("no cookie, or a broken one, compares with the newest list from before today", () => {
  for (const cookie of [undefined, "", ".2026-12-25", "x.y", "2026-99-99.2026-12-25", "2027-01-01.2027-01-02"]) {
    assert.equal(comparisonCutoff(cookie, now), "2026-12-25T00:00:00.000Z", String(cookie));
  }
});

test("movement is told apart: up, down, same, new, back, and nothing to compare", () => {
  const of = (previous_rank: number | null, compared = true) => movementOf({ id: "a", rank: 3, previous_rank }, { compared, earlier: new Set() });
  assert.deepEqual([of(8), of(1), of(3), of(null), of(null, false)], ["up", "down", "same", "new", null]);
  assert.equal(movementOf({ id: "a", rank: 3, previous_rank: null }, { compared: true, earlier: new Set(["a"]) }), "back");
  assert.equal(movementText(3, 8, "up"), "Up 5, from 8 to 3");
});
