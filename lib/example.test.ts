import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { exampleFriend, exampleTimeline } from "./example";

test("each example date has the ranks 1 to 10 once, and everyone has a picture and a place", () => {
  exampleTimeline.dates.forEach((date, i) => {
    const ranks = exampleTimeline.items.map((item) => item.ranks[i]).filter((rank) => rank !== null).toSorted((a, b) => a - b);
    assert.deepEqual(ranks, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], date);
  });
  for (const { name, imageUrl, ranks } of exampleTimeline.items) assert.ok(existsSync(`public${imageUrl}`) && ranks.some(Boolean), name);
});

test("the friend has the same six artists as the last list, so that every band has two ends", () => {
  const six = exampleTimeline.items.filter(({ ranks }) => (ranks.at(-1) ?? 99) <= 6).map(({ id }) => id);
  assert.deepEqual(exampleFriend.topSix.toSorted(), six.toSorted());
});
