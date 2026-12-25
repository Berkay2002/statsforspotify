import assert from "node:assert/strict";
import { test } from "node:test";
import { comparisonCutoff, nextVisitCookie } from "./since";
import { movementOf, movementText, moveWord } from "./changes";
import { spreadDates } from "./timeline";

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

test("dates are spread evenly and keep the first and the last", () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({ created_at: new Date(Date.UTC(2026, 0, 1 + i)).toISOString() }));
  const picked = spreadDates(rows, 8).map((row) => new Date(row.created_at).getUTCDate());
  assert.deepEqual(picked, [1, 5, 9, 13, 18, 22, 26, 30]);
  assert.equal(new Set(spreadDates(rows.slice(0, 9), 8)).size, 8);
  assert.equal(spreadDates(rows.slice(0, 3), 8).length, 3);
});

test("a row says how far it moved, and nothing where it stood still", () => {
  assert.deepEqual([moveWord(3, 8, "up"), moveWord(8, 7, "down"), moveWord(4, null, "new"), moveWord(4, null, "back"), moveWord(4, 4, "same"), moveWord(4, null, null)], ["Up 5", "Down 1", "New", "Back", null, null]);
});
