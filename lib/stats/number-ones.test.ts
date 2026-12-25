import assert from "node:assert/strict";
import { test } from "node:test";
import { numberOneText, reignsOf, stripOf } from "./number-ones";

const now = new Date("2026-12-25T10:00:00Z");
const lists = (...all: [string, string][]) => all.map(([name, date]) => ({ id: name, name, at: `${date}T06:00:00Z` }));

test("lists in a row with the same artist are one reign", () => {
  const reigns = reignsOf(lists(["A", "2026-12-01"], ["A", "2026-12-02"], ["B", "2026-12-03"], ["A", "2026-12-04"]));
  assert.deepEqual(reigns.map(({ id, from, to }) => [id, from.slice(8, 10), to.slice(8, 10)]), [["A", "01", "02"], ["B", "03", "03"], ["A", "04", "04"]]);
});

test("the strip is the last year without holes, except where no list was saved for a long time", () => {
  const { parts } = stripOf(reignsOf(lists(["A", "2024-01-01"], ["B", "2026-06-01"], ["B", "2026-06-05"], ["C", "2026-06-09"], ["C", "2026-06-13"], ["C", "2026-12-16"], ["C", "2026-12-20"])), now);
  assert.deepEqual(parts.map(({ id }) => id), ["B", "C", "C"]); // A ended before this year started
  assert.equal(parts[0].end, parts[1].start);
  assert.ok(parts[1].end < parts[2].start);
  assert.equal(parts[2].end, 100);
});

test("the headline only claims what the saved lists say", () => {
  const reigns = reignsOf(lists(["A", "2025-11-30"], ["B", "2026-10-03"], ["B", "2026-10-04"]));
  assert.equal(numberOneText("B", "B", reigns, now), "B has been your number\u00a01 since 3\u00a0October");
  assert.equal(numberOneText("C", "C", reigns, now), "C is your new number\u00a01");
  assert.equal(numberOneText("A", "A", reigns.slice(0, 1), now), "A is number\u00a01 on every list since 30\u00a0November\u00a02025");
  assert.equal(numberOneText("A", "A", [], now), "A is your number\u00a01");
});
