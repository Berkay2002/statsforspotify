import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchHistory } from "./detail";
import { fetchTimeline, withTodaysIds } from "./timeline";

type Row = Record<string, unknown>;
/** A database whose tables change between one question and the next, as while a list is being saved. */
function database(answers: Record<string, Row[][]>) {
  const from = (table: string) => {
    let rows = answers[table].length > 1 ? answers[table].shift()! : answers[table][0];
    const query = {
      select: () => query, order: () => query, range: () => query, limit: () => query,
      eq: (column: string, value: unknown) => { rows = rows.filter((row) => !(column in row) || row[column] === value); return query; },
      match: (all: Row) => { rows = rows.filter((row) => Object.entries(all).every(([column, value]) => row[column] === value)); return query; },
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

test("the overview says the same as the page of an artist, also of one day off the list among hundreds", async () => {
  const lists = Array.from({ length: 400 }, (_, i) => ({ id: `list ${i}`, created_at: new Date(Date.UTC(2025, 0, 1 + i)).toISOString() }));
  const places = lists.flatMap(({ id }, i) => (i === 201 ? [{ snapshot_id: id, artist_id: "b", rank: 1 }] : [{ snapshot_id: id, artist_id: "a", rank: 1 + (i % 9) }]));
  const tables = () => database({ snapshots: [lists], artist_rankings: [places] });
  const { dates, items } = await fetchTimeline(tables(), "me", "artist", "short_term", ["a", "never"]), { points } = await fetchHistory(tables(), "me", "artist", "a", "short_term");
  assert.deepEqual(items.map(({ id }) => id), ["a"]);
  assert.deepEqual(dates.map((at, i) => ({ at, rank: items[0].ranks[i] })), points);
  assert.equal(points[201].rank, null);
});

test("a song that Spotify gave the id of another release never left the list", async () => {
  const song = { artist_id: "x", artistId: "x", track_name: "Cry", name: "Cry" };
  const saved = [{ ...song, snapshot_id: "monday", track_id: "old", rank: 4 }, { ...song, snapshot_id: "tuesday", track_id: "new", rank: 3 }, { ...song, artist_id: "y", artistId: "y", snapshot_id: "tuesday", track_id: "other", rank: 1 }];
  for (const id of ["old", "new"]) {
    const { points } = await fetchHistory(database({ snapshots: [lists], track_rankings: [saved] }), "me", "track", id, "short_term");
    assert.deepEqual(points.map(({ rank }) => rank), [4, 3]);
  }
  const now = [{ id: "new", name: "Cry", artistId: "x" }], row = (id: string, name: string, artistId: string) => ({ id, name, artistId });
  assert.deepEqual(withTodaysIds("track", [row("old", "Cry", "x"), row("other", "Cry", "y"), row("else", "Fly", "x")], now).map(({ id }) => id), ["new", "other", "else"]);
});
