import { test } from "node:test";
import assert from "node:assert/strict";
import { exampleTimeline } from "@/lib/example";
import { bandPath, chooseInks, halfOf, headlineOf, lanes, lifeOf, shortName, widthOf } from "./bands";
import type { ListItem } from "./lists";

const item = (rank: number, previousRank: number | null, movement: ListItem["movement"], name = `N${rank}`): ListItem =>
  ({ id: name, name, by: null, imageUrl: null, spotifyUrl: "", explicit: false, rank, previousRank, movement });

test("the lanes fill the height, and the followed one is twice as broad", () => {
  const all = lanes(10, 6), plain = lanes(10, null);
  for (const list of [all, plain]) assert.ok(Math.abs(list.reduce((sum, lane) => sum + lane.height, 0) - 1) < 1e-9);
  assert.ok(Math.abs(all[5].height - 2 * all[4].height) < 1e-9);
  assert.ok(plain.every(({ height }) => Math.abs(height - 0.1) < 1e-9));
});

test("a band is one piece while it is on the list, and is cut where it is not", () => {
  const path = (places: (number | null | undefined)[]) => bandPath(places, places.map(() => lanes(10, null)));
  assert.equal(path([1, 4, null, 2]).match(/M/g)?.length, 1);
  assert.equal(path([1, undefined, 2]).match(/M/g)?.length, 2);
  assert.equal(path([undefined, undefined]), "");
});

test("a name is split where its two lines are most alike", () => {
  assert.equal(halfOf("DJ Amber Alley"), widthOf("DJ Amber"));
  assert.equal(halfOf("Sixfold"), widthOf("Sixfold"));
});

test("ink is for the largest moves, four at the most, and the followed band has the first", () => {
  const moves = (id: string, ...places: (number | null)[]) => ({ id, places });
  const items = [moves("a", 9, 1), moves("b", 1, 2), moves("c", 2, 2), moves("d", 3, 8), moves("e", 4, 7), moves("f", 5, 3)];
  const inks = chooseInks(items, "a");
  assert.equal(inks.get("a"), 1);
  assert.deepEqual([...inks.keys()].sort(), ["a", "d", "e", "f"]);
  assert.equal(chooseInks([moves("a", 1, 1), moves("b", 2, 2)], "a").size, 0);
});

test("the example has the inks of the start page: Marta's first, then Ferro, Juno and Harbor", () => {
  const inks = chooseInks(exampleTimeline.items.map(({ id, ranks }) => ({ id, places: ranks })), "marta");
  assert.deepEqual([...inks].sort((a, b) => a[1] - b[1]).map(([id]) => id), ["marta", "ferro", "juno", "harbor"]);
});

test("the headline says the most important change", () => {
  const say = (...items: ListItem[]) => headlineOf({ items, comparedWith: "2026-12-20" }).text.replaceAll("\u00a0", " ");
  assert.equal(say(item(1, 3, "up"), item(2, 1, "down")), "N1 is your new number 1");
  assert.equal(say(item(1, null, "new")), "N1 is new at number 1");
  assert.equal(say(item(1, 1, "same"), item(2, 3, "up"), item(3, 9, "up")), "N3 climbed 6");
  assert.equal(say(item(1, 1, "same"), item(2, null, "back")), "N2 is back at number 2");
  assert.equal(say(item(1, 1, "same"), item(9, 14, "up")), "N9 climbed into your top ten");
  assert.equal(say(item(1, 1, "same"), item(2, 3, "up"), item(13, 25, "up")), "N1 is still your number 1");
  assert.equal(say(item(1, 1, "same"), item(40, null, "back")), "N40 is back");
  assert.equal(say(item(1, 1, "same")), "N1 is still your number 1");
  assert.equal(headlineOf({ items: [item(1, null, null)], comparedWith: null }).text, "");
});

test("a name that would fill several lines is cut after a whole word in the headline", () => {
  assert.equal(shortName("Marta Vey"), "Marta Vey");
  assert.equal(shortName("The Extraordinarily Long-Winded Orchestra of the North"), "The Extraordinarily Long-Winded…");
  assert.equal(shortName("Something to Say About This, (Remastered 2009)"), "Something to Say About This…");
  assert.equal(shortName("L".repeat(58)), `${"L".repeat(32)}…`);
});

test("the headline knows whose band it is about", () => {
  assert.equal(headlineOf({ items: [item(1, 1, "same"), item(2, 9, "up")], comparedWith: "2026-12-20" }).id, "N2");
});

test("a followed name gets a true sentence", () => {
  const life = (id: string) => { const { name, ranks } = exampleTimeline.items.find((entry) => entry.id === id)!; return lifeOf(name, exampleTimeline.dates.map((at, i) => ({ at, rank: ranks[i] }))); };
  assert.equal(life("marta"), "Marta Vey was number 9 on 14 February and is now 1.");
  assert.equal(life("ferro"), "Ferro Norte was number 2 on 14 February, got as high as 1 and is now 2.");
  assert.equal(life("sixfold"), "Sixfold was number 6 on 14 February and was last seen on 4 July.");
  assert.equal(life("wren"), "Wren Abbott came in at 8 on 17 October, on the latest list.");
  assert.equal(lifeOf("A", [{ at: "2026-01-01", rank: 2 }, { at: "2026-01-02", rank: 2 }]), "A has been number 2 on every list since 1 January.");
  assert.equal(lifeOf("A", [{ at: "2025-12-31", rank: 3 }, { at: "2026-01-02", rank: 2 }]), "A was number 3 on 31 December 2025 and is now 2.");
  assert.equal(lifeOf("A", [{ at: "2026-01-01", rank: null }]), "A is not on any saved list.");
});
