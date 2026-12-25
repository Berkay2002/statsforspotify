import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { exampleTimeline, exampleTracks } from "./example";

test("each example date has the ranks 1 to 10 once, and every picture exists", () => {
  exampleTimeline.dates.forEach((date, i) => {
    const ranks = exampleTimeline.items.map((item) => item.ranks[i]).filter((rank) => rank !== null).toSorted((a, b) => a - b);
    assert.deepEqual(ranks, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], date);
  });
  for (const { imageUrl } of [...exampleTimeline.items, ...exampleTracks]) assert.ok(existsSync(`public${imageUrl}`), imageUrl);
});
