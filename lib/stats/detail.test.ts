import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchHistory } from "./detail";
import { fetchTimeline, withIdsOf, type Known } from "./timeline";

type Row = Record<string, unknown>;
/** A database whose tables change between one question and the next, as while a list is being saved. */
function database(answers: Record<string, Row[][]>) {
  const from = (table: string) => {
    let rows = answers[table].length > 1 ? answers[table].shift()! : answers[table][0];
    const query = {
      select: () => query, order: () => query, range: () => query, limit: () => query,
      eq: (column: string, value: unknown) => { rows = rows.filter((row) => !(column in row) || row[column] === value); return query; },
      in: () => query,
      neq: (column: string, value: unknown) => { rows = rows.filter((row) => row[column] !== value); return query; },
      then: (done: (answer: { data: Row[]; error: null }) => void) => done({ data: rows.map((row) => ({ ...row, id: row.track_id ?? row.artist_id ?? row.id })), error: null }),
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

test("the overview says the same as the page of an artist, also of one day off the list among hundreds", async () => {
  const lists = Array.from({ length: 400 }, (_, i) => ({ id: `list ${i}`, created_at: new Date(Date.UTC(2025, 0, 1 + i)).toISOString() }));
  const places = lists.flatMap(({ id }, i) => (i === 201 ? [{ snapshot_id: id, artist_id: "b", rank: 1 }] : [{ snapshot_id: id, artist_id: "a", rank: 1 + (i % 9) }]));
  const tables = () => database({ snapshots: [lists], artist_rankings: [places] });
  const { dates, items } = await fetchTimeline(tables(), "me", "artist", "short_term", ["a", "never"]), { points } = await fetchHistory(tables(), "me", "artist", "a", "short_term");
  assert.deepEqual(items.map(({ id }) => id), ["a"]);
  assert.deepEqual(dates.map((at, i) => ({ at, rank: items[0].ranks[i] })), points);
  assert.equal(points[201].rank, null);
});

/** A song on Monday's or Tuesday's list. */
const song = (snapshot_id: string, track_id: string, rank: number, track_name = "Cry", artist_id = "x") => ({ snapshot_id, track_id, rank, track_name, artist_id, name: track_name, artistId: artist_id });
const history = async (id: string, saved: Row[]) => (await fetchHistory(database({ snapshots: [lists], track_rankings: [saved] }), "me", "track", id, "short_term")).points.map(({ rank }) => rank);

test("a song that Spotify gave the id of another release never left the list", async () => {
  const saved = [song("monday", "old", 4), song("tuesday", "new", 3), song("tuesday", "other", 1, "Cry", "y")];
  for (const id of ["old", "new"]) assert.deepEqual(await history(id, saved), [4, 3]);
});

test("the id counts before the name: another name or artist on another day is still the same", async () => {
  assert.deepEqual(await history("a", [song("monday", "a", 7, "Cry - Remastered"), song("tuesday", "a", 5)]), [7, 5]);
  assert.deepEqual(await history("a", [song("monday", "a", 3, "Soundtrack", "y"), song("tuesday", "a", 7, "Soundtrack")]), [3, 7]);
});

test("two of one name on one list are two", async () => {
  assert.deepEqual(await history("a", [song("monday", "a", 1), song("monday", "b", 2), song("tuesday", "b", 2)]), [1, null]);
  assert.deepEqual(await history("b", [song("monday", "a", 1), song("monday", "b", 2), song("tuesday", "b", 2)]), [2, 2]);
});

test("another list gets the ids of this one only where it has no other place for them", () => {
  const row = (id: string, name: string, artistId: string) => ({ id, name, artistId }), ids = (other: Known[], these: Known[]) => withIdsOf("track", other, these).map(({ id }) => id);
  assert.deepEqual(ids([row("old", "Cry", "x"), row("other", "Cry", "y"), row("else", "Fly", "x")], [row("new", "Cry", "x")]), ["new", "other", "else"]);
  assert.deepEqual(ids([row("a", "Cry", "x"), row("b", "Cry", "x")], [row("a", "Cry", "x")]), ["a", "b"]); // it is still there itself
  assert.deepEqual(ids([row("b", "Cry", "x"), row("c", "Cry", "x")], [row("a", "Cry", "x")]), ["a", "c"]); // only one of them can be it
  assert.deepEqual(ids([row("c", "Cry", "x")], [row("a", "Cry", "x"), row("b", "Cry", "x")]), ["c"]); // nobody knows which
});
