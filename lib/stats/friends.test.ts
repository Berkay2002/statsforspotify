import { test } from "node:test";
import assert from "node:assert/strict";
import { crosses } from "./bands";
import { maySee, parseSearch, relationOf, shareInks, sharedOf, throughPath } from "./friends";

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
  const shared = sharedOf(["a", "b", "c", "d"], ["a", "d", "x", "c"]);
  assert.deepEqual(shared, [{ id: "a", places: [1, 1] }, { id: "d", places: [4, 2] }, { id: "c", places: [3, 4] }]);
  assert.equal(shareInks(shared).get("a"), 1);
});

test("no ink crosses or touches itself", () => {
  const names = [..."abcdefghij"];
  for (const yours of [names, names.toReversed(), [..."bacedgfihj"], [..."fghijabcde"], [..."jaibhcgdfe"]]) {
    const shared = sharedOf(names, yours), inks = shareInks(shared);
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

test("a band keeps its ink from one day to the next while no other needs it", () => {
  const before = new Map([["c", 1], ["gone", 2]]), inks = shareInks([{ id: "a", places: [1, 1] }, { id: "c", places: [2, 6] }], before);
  assert.equal(inks.get("c"), 1);
  assert.ok(inks.get("a") !== 1);
  assert.equal(shareInks([{ id: "a", places: [1, 2] }, { id: "c", places: [2, 1] }], new Map([["a", 3], ["c", 3]])).get("a"), 3);
});

test("a steep band stays broad halfway, and what is not shared stops on its own side", () => {
  const numbers = (path: string) => path.match(/-?[\d.]+/g)!.map(Number), at = (left: number | null, right: number | null, joined = 1) => throughPath({ left, right, joined }, 10);
  const whole = numbers(at(9, 0)), upper = whole[3], lower = whole.at(-7)!;
  assert.ok(lower - upper > 80);
  assert.ok(numbers(at(2, null)).filter((_, i) => i === 2)[0] < 500);
  assert.match(at(null, 2), /^M1005 200H/);
  assert.equal(at(2, null).match(/M/g)!.length, 1);
});

test("two halves that have not met are two pieces with a gap that closes", () => {
  const path = (joined: number) => throughPath({ left: 1, right: 4.5, joined }, 10), pieces = (joined: number) => path(joined).match(/M/g)!.length;
  assert.deepEqual([0, 0.5, 1].map(pieces), [2, 2, 1]);
  const reach = (joined: number) => Math.max(...path(joined).split("Z")[0].match(/L(\d+)/g)!.map((x) => Number(x.slice(1))));
  assert.ok(reach(0.2) < reach(0.6) && reach(0.6) < reach(0.95) && reach(0.95) <= 500);
  assert.ok(!/NaN|undefined/.test(path(0) + path(0.3) + path(1)));
});
