import { test } from "node:test";
import assert from "node:assert/strict";
import { clearOf, maySee, parseSearch, relationOf, shareInks, sharedOf, throughPath } from "./friends";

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

test("an ink stands for one only: the four best have one each, and the others none", () => {
  const names = [..."abcdefghij"];
  for (const yours of [names, names.toReversed(), [..."bacedgfihj"], [..."fghijabcde"], [..."jaibhcgdfe"]]) {
    const shared = sharedOf(names, yours), inks = shareInks(shared);
    assert.deepEqual([...inks], shared.slice(0, 4).map(({ id }, i) => [id, i + 1]));
  }
});

test("whoever is still among the four keeps the ink from one day to the next", () => {
  const four = (ids: string) => [...ids].map((id, i) => ({ id, places: [i + 1, i + 1] as [number, number] }));
  const before = shareInks(four("abcde"));
  assert.deepEqual([...shareInks(four("ecab"), before)], [["e", 4], ["c", 3], ["a", 1], ["b", 2]]);
  assert.deepEqual([...shareInks(four("xc"), before)], [["x", 1], ["c", 3]]);
});

test("a steep band stays broad halfway, and what is not shared stops on its own side", () => {
  const numbers = (path: string) => path.match(/-?[\d.]+/g)!.map(Number), at = (left: number | null, right: number | null) => throughPath(left, right, 10);
  const whole = numbers(at(9, 0)), upper = whole[3], lower = whole.at(-7)!;
  assert.ok(lower - upper > 80);
  assert.ok(numbers(at(2, null))[2] < 500);
  assert.match(at(null, 2), /^M1010 200H/);
});

test("a band is one shape wherever it is, and lies edge to edge with the next", () => {
  for (const [left, right] of [[0, 9], [2.37, 2.4], [null, 3], [3.5, null]]) assert.match(throughPath(left, right, 7), /^M[^MNZ]+Z$/);
  const [upper, lower] = [throughPath(3, 3, 7), throughPath(4, 4, 7)];
  assert.equal(upper.match(/V([\d.]+)/)![1], lower.match(/^M-10 ([\d.]+)/)![1]);
});

test("a name gives way to the bend of a band on top of it, and to no other", () => {
  assert.equal(clearOf(1, [], 10), 0);
  assert.equal(clearOf(1, [[0, 0], [5, 5], [0, 1]], 10), 0, "level, far away, or it only comes in beyond the end of the lane");
  assert.equal(clearOf(1, [[1, 9]], 10), 0, "its own band");
  assert.equal(clearOf(2, [[1, 0], [3, 9]], 10), 0, "they bend away from it");
  const down = clearOf(1, [[0, 9]], 10);
  assert.ok(down > 10, String(down));
  assert.equal(clearOf(8, [[9, 0]], 10), down, "up as down");
  for (let depth = 2; depth <= 10; depth++) for (let lane = 0; lane < depth; lane++) for (let i = 0; i < depth * depth; i++) assert.ok(clearOf(lane, [[i % depth, Math.floor(i / depth)]], depth) <= 31, "friends.css counts on it");
});
