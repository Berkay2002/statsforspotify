import { test } from "node:test";
import assert from "node:assert/strict";
import { acrossOf, togetherText } from "./together";

const list = (id: string, names: string) => ({ id, ids: [...names] });

test("the most shared stand first", () => {
  const across = acrossOf([list("1", "abcd"), list("2", "xbad"), list("3", "yzwb")]).filter(({ lists }) => lists > 1);
  assert.deepEqual(across.map(({ id, lists }) => id + lists), ["b3", "a2", "d2"]);
  assert.deepEqual(across[0].places, [1, 1, 3]);
  assert.deepEqual(across[1].places, [0, 2, null]);
});

test("a colour is one name", () => {
  const across = acrossOf([list("1", "abcdefghij"), list("2", "jihgfedcba")]);
  assert.deepEqual(across.map(({ ink }) => ink), [1, 2, 3, 4, null, null, null, null, null, null]);
});

test("when little is shared, everybody's number one follows without an ink", () => {
  assert.deepEqual(acrossOf([list("1", "ab"), list("2", "cd")]), [{ id: "a", places: [0, null], lists: 1, ink: null }, { id: "c", places: [null, 0], lists: 1, ink: null }]);
  assert.deepEqual(acrossOf([list("1", "ab"), list("2", "cb")]).map(({ id, ink }) => [id, ink]), [["b", 1], ["a", null], ["c", null]]);
  assert.deepEqual(acrossOf([]), []);
});

test("the headline counts lists", () => {
  assert.equal(togetherText("Ferro Norte", 4, 5, true, "artist"), "Ferro Norte is in four of your five top\u00a0tens");
  assert.equal(togetherText("Ferro Norte", 3, 3, true, "artist"), "Ferro Norte is in all three of your top\u00a0tens");
  assert.equal(togetherText("Teo Marsh", 1, 3, false, "song"), "No song is in two of their top\u00a0tens");
});
