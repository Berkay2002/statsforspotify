import { test } from "node:test";
import assert from "node:assert/strict";
import { crosses, lanes } from "./bands";
import { maySee, parseSearch, relationOf, shareInks, sharedOf, throughPath, type SavedItem } from "./friends";

const list = (...names: string[]): SavedItem[] => names.map((name, i) => ({ id: name, name, by: null, imageUrl: null, rank: i + 1 }));

test("only friends see friends-only lists, and nobody sees private ones", () => {
  for (const relation of ["none", "asked", "asks", "friends"] as const) {
    assert.equal(maySee("public", relation), true);
    assert.equal(maySee("followers", relation), relation === "friends");
    assert.equal(maySee("private", relation), false);
    assert.equal(maySee("", relation), false);
  }
});

test("who asked whom", () => {
  const row = (user_id: string, friend_id: string, status: string) => ({ user_id, friend_id, status });
  assert.equal(relationOf("me", [row("me", "you", "pending")], "you"), "asked");
  assert.equal(relationOf("me", [row("you", "me", "pending")], "you"), "asks");
  assert.equal(relationOf("me", [row("you", "me", "accepted")], "you"), "friends");
  assert.equal(relationOf("me", [row("you", "me", "blocked")], "you"), "none");
  assert.equal(relationOf("me", [row("me", "other", "accepted"), row("you", "other", "accepted")], "you"), "none");
});

test("a search is a name and perhaps a number, and its signs are only signs", () => {
  assert.deepEqual(parseSearch(" Noah Berg #1930 "), { name: "Noah Berg", number: "1930" });
  assert.deepEqual(parseSearch("Noah#19"), { name: "Noah", number: "19" });
  assert.deepEqual(parseSearch("#1930"), { name: "", number: "1930" });
  assert.deepEqual(parseSearch("Blink 1982"), { name: "Blink 1982", number: "" });
  assert.deepEqual(parseSearch("C# major"), { name: "C# major", number: "" });
  assert.deepEqual(parseSearch("%_*\\"), { name: "\\%\\__\\\\", number: "" });
});

test("shared places are best first, and the same number one always has ink", () => {
  const shared = sharedOf(list("a", "b", "c", "d"), list("a", "d", "x", "c"));
  assert.deepEqual(shared, [{ id: "a", places: [1, 1] }, { id: "d", places: [4, 2] }, { id: "c", places: [3, 4] }]);
  assert.equal(shareInks(shared).get("a"), 1);
});

test("no ink crosses or touches itself", () => {
  const names = [..."abcdefghij"];
  for (const yours of [names, names.toReversed(), [..."bacedgfihj"], [..."fghijabcde"], [..."jaibhcgdfe"]]) {
    const shared = sharedOf(list(...names), list(...yours)), inks = shareInks(shared);
    assert.ok(inks.size >= 4);
    for (const a of shared) for (const b of shared) {
      const [one, two] = [inks.get(a.id), inks.get(b.id)];
      if (a === b || !one || !two) continue;
      if (one === two) assert.ok(!crosses(a.places, b.places, 1) && a.places.every((place, side) => Math.abs(place - b.places[side]) > 1));
    }
  }
});

test("the two inks that mix badly only cross when there is no other", () => {
  const inks = shareInks([{ id: "a", places: [1, 1] }, { id: "b", places: [3, 4] }, { id: "c", places: [4, 3] }]);
  assert.deepEqual([...inks.values()], [1, 2, 4]);
});

test("a steep band stays broad halfway, and what is not shared stops on its own side", () => {
  const all = lanes(10, null), numbers = (path: string) => path.match(/-?[\d.]+/g)!.map(Number);
  const [, , , upper] = numbers(throughPath([10, 1], all)), lower = numbers(throughPath([10, 1], all)).at(-7)!;
  assert.ok(lower - upper > 80);
  assert.ok(Math.max(...numbers(throughPath([3, undefined], all)).filter((_, i) => i === 2)) < 500);
  assert.match(throughPath([undefined, 3], all), /^M6/);
});
