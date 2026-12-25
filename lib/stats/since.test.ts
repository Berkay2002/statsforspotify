import assert from "node:assert/strict";
import { test } from "node:test";
import { comparisonCutoff, nextVisitCookie } from "./since";
import { movementOf, movementText, moveWord } from "./changes";

const now = new Date("2026-12-25T10:00:00Z");

test("compares with the last visit when that is longer ago than the list needs to move", () => {
  assert.equal(comparisonCutoff("2026-12-01.2026-12-10", now, "short_term"), "2026-12-11T00:00:00.000Z");
  assert.equal(comparisonCutoff("2026-08-01.2026-09-10", now, "long_term"), "2026-09-11T00:00:00.000Z");
});

test("a visit every day still compares with a week, a month or three months ago", () => {
  const all = (cookie?: string) => (["short_term", "medium_term", "long_term"] as const).map((range) => comparisonCutoff(cookie, now, range).slice(0, 10));
  for (const cookie of [undefined, "", ".2026-12-25", "x.y", "2026-99-99.2026-12-25", "2027-01-01.2027-01-02", "2026-12-23.2026-12-24"]) {
    assert.deepEqual(all(cookie), ["2026-12-19", "2026-11-26", "2026-09-27"], String(cookie)); // the lists of the day before these
  }
});

test("the second look on one day still compares with the visit before it", () => {
  const cookie = nextVisitCookie("2026-11-01.2026-12-10", now);
  assert.equal(cookie, "2026-12-10.2026-12-25");
  assert.equal(nextVisitCookie(cookie, now), cookie);
  assert.equal(comparisonCutoff(cookie, now, "short_term"), "2026-12-11T00:00:00.000Z");
});

test("movement is told apart: up, down, same, new, back, and nothing to compare", () => {
  const of = (previous_rank: number | null, compared = true) => movementOf({ id: "a", rank: 3, previous_rank }, { compared, earlier: new Set() });
  assert.deepEqual([of(8), of(1), of(3), of(null), of(null, false)], ["up", "down", "same", "new", null]);
  assert.equal(movementOf({ id: "a", rank: 3, previous_rank: null }, { compared: true, earlier: new Set(["a"]) }), "back");
  assert.equal(movementText(3, 8, "up"), "Up 5, from 8 to 3");
});

test("a row says how far it moved, and nothing where it stood still", () => {
  assert.deepEqual([moveWord(3, 8, "up"), moveWord(8, 7, "down"), moveWord(4, null, "new"), moveWord(4, null, "back"), moveWord(4, 4, "same"), moveWord(4, null, null)], ["Up 5", "Down 1", "New", "Back", null, null]);
});
