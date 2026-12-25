import { test } from "node:test";
import assert from "node:assert/strict";
import { exampleTimeline } from "@/lib/example";
import { assignInks, bandPath, crosses, halfOf, headlineOf, INKS, lanes, lifeOf, muddy, storyOf, widthOf } from "./bands";
import type { ListItem } from "./lists";

const item = (rank: number, previousRank: number | null, movement: ListItem["movement"], name = `N${rank}`): ListItem =>
  ({ id: name, name, by: null, imageUrl: null, spotifyUrl: "", explicit: false, rank, previousRank, movement });

test("the lanes fill the height, and a higher rank is broader", () => {
  const all = lanes();
  assert.ok(Math.abs(all.reduce((sum, lane) => sum + lane.height, 0) - 1) < 1e-9);
  all.slice(1).forEach((lane, i) => assert.ok(lane.height < all[i].height));
});

test("a band is one piece while it is on the list, and is cut where it is not", () => {
  assert.equal(bandPath([1, 4, null, 2]).match(/M/g)?.length, 1);
  assert.equal(bandPath([1, undefined, 2]).match(/M/g)?.length, 2);
  assert.equal(bandPath([undefined, undefined]), "");
  assert.ok(bandPath([3], 10, true).startsWith("M0 "));
  assert.ok(!bandPath([3]).startsWith("M0 "));
});

test("a name is split where its two lines are most alike", () => {
  assert.equal(halfOf("DJ Amber Alley"), widthOf("DJ Amber"));
  assert.equal(halfOf("Sixfold"), widthOf("Sixfold"));
});

test("no neighbours on the example's last date share an ink", () => {
  const items = exampleTimeline.items.map(({ id, ranks }) => ({ id, places: ranks }));
  const inks = assignInks(items);
  const last = items.filter((entry) => entry.places.at(-1)).sort((a, b) => a.places.at(-1)! - b.places.at(-1)!);
  last.slice(1).forEach((entry, i) => assert.notEqual(inks.get(entry.id), inks.get(last[i].id)));
  for (const ink of inks.values()) assert.ok(ink >= 1 && ink <= INKS);
});

test("where the example's bands cross, the inks stay clean", () => {
  const items = exampleTimeline.items.map(({ id, ranks }) => ({ id, places: ranks }));
  const inks = assignInks(items);
  const grey = items.flatMap((a, n) => items.slice(n + 1).filter((b) => muddy(inks.get(a.id)!, inks.get(b.id)!) && a.places.some((_, i) => crosses(a.places, b.places, i))));
  assert.ok(grey.length <= 1, `${grey.length} pairs turn grey`);
});

test("the headline says the most important change", () => {
  const say = (...items: ListItem[]) => headlineOf({ items, comparedWith: "2026-12-20" }).text.replaceAll("\u00a0", " ");
  assert.equal(say(item(1, 3, "up"), item(2, 1, "down")), "N1 is your new number 1");
  assert.equal(say(item(1, null, "new")), "N1 is new, straight in at number 1");
  assert.equal(say(item(1, 1, "same"), item(2, 3, "up"), item(3, 9, "up")), "N3 climbed 6, to number 3");
  assert.equal(say(item(1, 1, "same"), item(2, null, "back")), "N2 is back at number 2");
  assert.equal(say(item(1, 1, "same"), item(9, 14, "up")), "N9 climbed into your top ten");
  assert.equal(say(item(1, 1, "same"), item(2, 3, "up"), item(13, 25, "up")), "N1 is still your number 1");
  assert.equal(say(item(1, 1, "same"), item(40, null, "back")), "N40 is back on your list");
  assert.equal(say(item(1, 1, "same")), "N1 is still your number 1");
  assert.equal(headlineOf({ items: [item(1, null, null)], comparedWith: null }).text, "");
});

test("the headline knows whose band it is about", () => {
  assert.equal(headlineOf({ items: [item(1, 1, "same"), item(2, 9, "up")], comparedWith: "2026-12-20" }).id, "N2");
});

test("a followed name gets a true sentence", () => {
  assert.equal(lifeOf(exampleTimeline, "marta"), "Marta Vey came in at 9 on 14 February and is now 1.");
  assert.equal(lifeOf(exampleTimeline, "ferro"), "Ferro Norte was number 1 on 10 January and is now 4.");
  assert.equal(lifeOf(exampleTimeline, "sixfold"), "Sixfold was number 5 on 10 January and was last seen on 2 May.");
  const two = { dates: ["2026-01-01", "2026-01-02"], items: [{ id: "a", name: "A", imageUrl: null, ranks: [2, 2] }, { id: "b", name: "B", imageUrl: null, ranks: [null, 3] }] };
  assert.equal(lifeOf(two, "a"), "A has been number 2 on every list since 1 January.");
  assert.equal(lifeOf(two, "b"), "B came in at 3 on 2 January, on the latest list.");
});

test("each example date has a true sentence", () => {
  assert.equal(storyOf(exampleTimeline, 0), "The first saved list. Nothing to compare with yet.");
  assert.equal(storyOf(exampleTimeline, 7), "Oda Rask climbed from 8 to 6.");
});
