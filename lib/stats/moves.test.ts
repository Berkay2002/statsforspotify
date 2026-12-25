import assert from "node:assert/strict";
import { test } from "node:test";
import { BAND, bendOf, inkMoves } from "./moves";

const item = (id: string, rank: number, previousRank: number | null, movement: "up" | "down" | "same" | "new" | null) => ({ id, rank, previousRank, movement });

test("ink goes to the four largest moves, and who already has one keeps it", () => {
  const items = [item("a", 1, 1, "same"), item("b", 2, 4, "up"), item("c", 3, 2, "down"), item("d", 4, 3, "down"), item("e", 5, null, "new"), item("f", 6, 12, "up")];
  assert.deepEqual([...inkMoves(items)], [["e", 1], ["f", 2], ["b", 3], ["c", 4]]);
  assert.deepEqual([...inkMoves(items, new Map([["a", 1], ["f", 2]]))], [["a", 1], ["f", 2], ["e", 3], ["b", 4]]);
  assert.equal(inkMoves([item("a", 1, null, null)]).size, 0);
});

test("a band goes the way of the move, steeper for a longer one, and stays in its row", () => {
  const far = bendOf(item("a", 1, 50, "up")), near = bendOf(item("a", 7, 8, "up")), down = bendOf(item("a", 50, 1, "down")), still = bendOf(item("a", 3, 3, "same"));
  assert.ok(far.from > near.from && near.from > near.to && near.to > far.to);
  assert.ok(far.from + BAND <= 60 && far.to >= 0 && down.from >= 0 && down.to + BAND <= 60);
  assert.equal(still.from, still.to);
});
