import assert from "node:assert/strict";
import { test } from "node:test";
import { moveWord } from "./changes";
import { inkMoves } from "./moves";

const item = (id: string, rank: number, previousRank: number | null, movement: "up" | "down" | "same" | "new" | null) => ({ id, rank, previousRank, movement });

test("ink goes to the four largest moves, and who already has one keeps it", () => {
  const items = [item("a", 1, 1, "same"), item("b", 2, 4, "up"), item("c", 3, 2, "down"), item("d", 4, 3, "down"), item("e", 5, null, "new"), item("f", 6, 12, "up")];
  assert.deepEqual([...inkMoves(items)], [["e", 1], ["f", 2], ["b", 3], ["c", 4]]);
  assert.deepEqual([...inkMoves(items, new Map([["a", 1], ["f", 2]]))], [["a", 1], ["f", 2], ["e", 3], ["b", 4]]);
  assert.equal(inkMoves([item("a", 1, null, null)]).size, 0);
});

test("a row says how far it moved, and nothing where it stood still", () => {
  assert.deepEqual([moveWord(3, 8, "up"), moveWord(8, 7, "down"), moveWord(4, null, "new"), moveWord(4, null, "back"), moveWord(4, 4, "same"), moveWord(4, null, null)], ["Up 5", "Down 1", "New", "Back", null, null]);
});
