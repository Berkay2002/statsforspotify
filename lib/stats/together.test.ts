import { test } from "node:test";
import assert from "node:assert/strict";
import { acrossOf, acrossPath, bestOrder, togetherText } from "./together";

const list = (id: string, names: string) => ({ id, ids: [...names] });

test("you stay first, and the others stand where most bands run on", () => {
  const order = bestOrder([list("you", "abc"), list("far", "xyz"), list("near", "abx"), list("next", "cxy")]);
  assert.equal(order[0].id, "you");
  assert.equal(order[1].id, "near");
  assert.deepEqual(bestOrder([list("you", "a")]).map(({ id }) => id), ["you"]);
});

test("only names on more than one list have a band, the most shared first", () => {
  const across = acrossOf([list("1", "abcd"), list("2", "xbad"), list("3", "yzwb")]);
  assert.deepEqual(across.map(({ id, lists }) => id + lists), ["b3", "a2", "d2"]);
  assert.deepEqual(across[0].places, [1, 1, 3]);
  assert.deepEqual(across[1].places, [0, 2, null]);
});

test("a colour is one name", () => {
  const across = acrossOf([list("1", "abcdefghij"), list("2", "jihgfedcba")]);
  assert.deepEqual(across.map(({ ink }) => ink), [1, 2, 3, 4, null, null, null, null, null, null]);
});

test("a band is one piece as long as the next one has it, and is cut where somebody doesn't", () => {
  const pieces = (places: (number | null)[]) => acrossPath(places, 10).match(/M/g)?.length ?? 0;
  assert.equal(pieces([1, 2, 3]), 1);
  assert.equal(pieces([1, null, 3, 4]), 2);
  assert.equal(pieces([null, 0, null]), 1);
  assert.match(acrossPath([null, 3], 10), /^M500 300H1005V400H500Z$/);
});

test("the headline counts lists", () => {
  assert.equal(togetherText("Ferro Norte", 4, 5, true, "artist"), "Ferro Norte is in four of your five top\u00a0tens");
  assert.equal(togetherText("Ferro Norte", 3, 3, true, "artist"), "Ferro Norte is in all three of your top\u00a0tens");
  assert.equal(togetherText(null, 0, 3, false, "song"), "No song is in two of their top\u00a0tens");
});
