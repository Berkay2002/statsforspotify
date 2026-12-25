import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchHistory } from "./detail";

type Row = Record<string, unknown>;
/** A database whose tables change between one question and the next, as while a list is being saved. */
function database(answers: Record<string, Row[][]>) {
  const from = (table: string) => {
    let rows = answers[table].length > 1 ? answers[table].shift()! : answers[table][0];
    const query = {
      select: () => query, order: () => query, range: () => query, limit: () => query,
      eq: (column: string, value: unknown) => { rows = rows.filter((row) => !(column in row) || row[column] === value); return query; },
      then: (done: (answer: { data: Row[]; error: null }) => void) => done({ data: rows.map((row) => ({ ...row, id: row.artist_id ?? row.id })), error: null }),
    };
    return query;
  };
  return { from } as unknown as Parameters<typeof fetchHistory>[0];
}
const lists = [{ id: "monday", created_at: "2026-12-24T06:00:00Z" }, { id: "tuesday", created_at: "2026-12-25T06:00:00Z" }];
const monday = { snapshot_id: "monday", artist_id: "a", rank: 1 };
const ranks = async (later: Row[]) => (await fetchHistory(database({ snapshots: [lists], artist_rankings: [[monday], [monday, ...later]] }), "me", "artist", "a", "short_term")).points.map(({ rank }) => rank);

test("a list whose places are saved while it is read counts with the rank it got", async () => {
  assert.deepEqual(await ranks([{ snapshot_id: "tuesday", artist_id: "a", rank: 1 }, { snapshot_id: "tuesday", artist_id: "b", rank: 2 }]), [1, 1]);
});

test("a list without places is left out, and one without this artist says so", async () => {
  assert.deepEqual(await ranks([]), [1]);
  assert.deepEqual(await ranks([{ snapshot_id: "tuesday", artist_id: "b", rank: 1 }]), [1, null]);
});
