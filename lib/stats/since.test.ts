import assert from "node:assert/strict";
import { test } from "node:test";
import { comparisonCutoff } from "./since";
import { movementOf, movementText, moveWord } from "./changes";

test("a period is compared with the list from as long ago as the period lasts", () => {
  const days = (now: string) => (["short_term", "medium_term", "long_term"] as const).map((range) => comparisonCutoff(new Date(now), range));
  // Before the end of 27 November, 25 June and 25 December the year before
  assert.deepEqual(days("2026-12-25T10:00:00Z"), ["2026-11-28T00:00:00.000Z", "2026-06-26T00:00:00.000Z", "2025-12-26T00:00:00.000Z"]);
  assert.deepEqual(days("2026-03-01T23:59:00Z"), ["2026-02-02T00:00:00.000Z", "2025-09-02T00:00:00.000Z", "2025-03-02T00:00:00.000Z"]);
  // A month without that day ends sooner: 28 February, and 30 September
  assert.equal(days("2026-08-31T10:00:00Z")[1], "2026-03-01T00:00:00.000Z");
  assert.equal(days("2026-03-31T10:00:00Z")[1], "2025-10-01T00:00:00.000Z");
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
