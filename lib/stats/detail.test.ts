import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchHistories, fetchHistory } from "./detail";
import { changesSince, fetchTimeline, ranksOf, underOneId, withIdsOf, type Known } from "./timeline";

type Row = Record<string, unknown>;
/** A database whose tables change between one question and the next, as while a list is being saved. */
function database(answers: Record<string, Row[][]>) {
  const from = (table: string) => {
    let rows = answers[table].length > 1 ? answers[table].shift()! : answers[table][0];
    const query = {
      select: () => query, order: () => query, range: () => query, limit: () => query,
      eq: (column: string, value: unknown) => { rows = rows.filter((row) => !(column in row) || row[column] === value); return query; },
      in: () => query, lt: () => query, or: () => query,
      filter: (column: string, _: "in", names: string) => { rows = rows.filter((row) => names.includes(`"${row[column]}"`)); return query; },
      not: (column: string, _: "in", ids: string) => { rows = rows.filter((row) => !ids.slice(1, -1).split(",").includes(String(row[column]))); return query; },
      then: (done: (answer: { data: Row[]; error: null }) => void) => done({ data: rows.map((row) => ({ ...row, list: row.snapshot_id, id: row.track_id ?? row.artist_id ?? row.id })), error: null }),
    };
    return query;
  };
  return { from } as unknown as Parameters<typeof fetchHistory>[0];
}
const lists = [{ id: "monday", created_at: "2026-12-24T06:00:00Z" }, { id: "tuesday", created_at: new Date().toISOString() }]; // Tuesday's is being saved right now
const monday = { snapshot_id: "monday", artist_id: "a", rank: 1 };
const ranks = async (later: Row[]) => (await fetchHistory(database({ snapshots: [lists], artist_rankings: [[monday], [monday, ...later]] }), "me", "artist", "a", "short_term", Promise.resolve(null))).points.map(({ rank }) => rank);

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
  const { dates, items } = await fetchTimeline(tables(), "me", "artist", "short_term", [{ id: "a" }, { id: "never" }]), { points } = await fetchHistory(tables(), "me", "artist", "a", "short_term", Promise.resolve(null));
  assert.deepEqual(items.map(({ id }) => id), ["a"]);
  assert.deepEqual(dates.map((at, i) => ({ at, rank: items[0].ranks[i] })), points);
  assert.equal(points[201].rank, null);
});

/** A song on Monday's or Tuesday's list. */
const song = (snapshot_id: string, track_id: string, rank: number, track_name = "Cry", artist_id = "x") => ({ snapshot_id, track_id, rank, track_name, artist_id, name: track_name, artistId: artist_id });
/** The history of an id, under the name of the newest list with it, or as it is known from elsewhere. */
const history = async (id: string, saved: Row[], known?: Known) => {
  const row = saved.findLast((row) => row.track_id === id), name = known ?? { id, name: String(row?.track_name), artistId: String(row?.artist_id) };
  return (await fetchHistory(database({ snapshots: [lists], track_rankings: [saved] }), "me", "track", id, "short_term", Promise.resolve(name))).points.map(({ rank }) => rank);
};

test("a song that Spotify gave the id of another release never left the list", async () => {
  const saved = [song("monday", "old", 4), song("tuesday", "new", 3), song("tuesday", "other", 1, "Cry", "y")];
  for (const id of ["old", "new"]) assert.deepEqual(await history(id, saved), [4, 3]);
});

test("the id counts before the name: another name or artist on another day is still the same", async () => {
  assert.deepEqual(await history("a", [song("monday", "a", 7, "Cry - Remastered"), song("tuesday", "a", 5)]), [7, 5]);
  assert.deepEqual(await history("a", [song("monday", "a", 3, "Soundtrack", "y"), song("tuesday", "a", 7, "Soundtrack")]), [3, 7]);
});

test("the periods that nobody looks at say whether it was ever on them, also as another release", async () => {
  const saved = [{ ...song("monday", "new", 4), of: { time_range: "short_term" }, user: "me" }, { ...song("tuesday", "old", 3), of: { time_range: "long_term" }, user: "me" }];
  const read = async (first: Row[]) => {
    // First the three periods ask for the id itself, then for other releases, and only a period with those asks for more
    const tables = database({ snapshots: [lists], track_rankings: [first, [], [], saved, []] }), known = Promise.resolve({ id: "new", name: "Cry", artistId: "x" });
    return (await fetchHistories(tables, "me", "track", "new", known, () => known, "short_term")).map(({ range, on, points }) => [range, on, points.length > 0]);
  };
  assert.deepEqual(await read([saved[0]]), [["short_term", true, true], ["medium_term", false, false], ["long_term", true, true]]);
});

test("two of one name on one list are two", async () => {
  assert.deepEqual(await history("a", [song("monday", "a", 1), song("monday", "b", 2), song("tuesday", "b", 2)]), [1, null]);
  assert.deepEqual(await history("b", [song("monday", "a", 1), song("monday", "b", 2), song("tuesday", "b", 2)]), [2, 2]);
});

test("one that was swapped after the last list was saved has its history under the name Spotify has for it", async () => {
  const cry = { id: "new", name: "Cry", artistId: "x" }, saved = [song("monday", "old", 4), song("tuesday", "old", 3)];
  assert.deepEqual(await history("new", saved, cry), [4, 3]);
  assert.deepEqual(await history("new", saved, { id: "new" }), [null, null]); // the old one is on today's list as well
  const { items } = await fetchTimeline(database({ snapshots: [lists], track_rankings: [saved] }), "me", "track", "short_term", [cry]);
  assert.deepEqual(items, [{ id: "new", ranks: [4, 3] }]);
});

test("both releases on one old list do not take away the time before the swap", async () => {
  const three = [{ id: "sunday", created_at: "2026-12-23T06:00:00Z" }, ...lists], saved = [song("sunday", "old", 9), song("monday", "old", 8), song("monday", "new", 5), song("tuesday", "new", 3)];
  const { points } = await fetchHistory(database({ snapshots: [three], track_rankings: [saved] }), "me", "track", "new", "short_term", Promise.resolve({ id: "new", name: "Cry", artistId: "x" }));
  assert.deepEqual(points.map(({ rank }) => rank), [9, 5, 3]);
});

test("a swapped one is found on a list that is saved while the page loads", async () => {
  const tables = database({ snapshots: [lists], track_rankings: [[song("monday", "new", 4)], [song("monday", "new", 4)], [song("monday", "new", 4), song("tuesday", "old", 3)]] });
  assert.deepEqual((await fetchHistory(tables, "me", "track", "new", "short_term", Promise.resolve({ id: "new", name: "Cry", artistId: "x" }))).points.map(({ rank }) => rank), [4, 3]);
});

test("what only a friend has beside its other release has no history here under the other's name", () => {
  const mine = { own: new Map<string, number>(), others: [{ list: "monday", rank: 4 }, { list: "theirs", rank: 7 }] };
  assert.deepEqual(ranksOf(["monday", "tuesday"], mine, "theirs"), { ranks: new Map(), apart: true });
  assert.deepEqual(ranksOf(["monday", "tuesday"], { ...mine, others: mine.others.slice(0, 1) }, "theirs"), { ranks: new Map([["monday", 4]]), apart: false });
});

test("a list says of a second release what the page of its record says: it is new, also where only that one is shown", async () => {
  const now = [{ ...song("tuesday", "single", 7), id: "single" }, { ...song("tuesday", "album", 9), id: "album" }];
  const changes = (shown?: (item: { id: string }) => boolean) => changesSince(database({ track_rankings: [[song("monday", "single", 10)], []] }), "me", "track", "short_term", now, { id: "monday", created_at: lists[0].created_at }, shown);
  assert.deepEqual((await changes()).items.map(({ id, previousRank, movement }) => [id, previousRank, movement]), [["single", 10, "up"], ["album", null, "new"]]);
  assert.deepEqual((await changes(({ id }) => id === "album")).items.map(({ movement }) => movement), ["new"]);
});

test("another list gets the ids of this one only where it has no other place for them", () => {
  const row = (id: string, name: string, artistId: string) => ({ id, name, artistId }), ids = (other: Known[], these: Known[]) => withIdsOf("track", other, these).map(({ id }) => id);
  assert.deepEqual(ids([row("old", "Cry", "x"), row("other", "Cry", "y"), row("else", "Fly", "x")], [row("new", "Cry", "x")]), ["new", "other", "else"]);
  assert.deepEqual(ids([row("a", "Cry", "x"), row("b", "Cry", "x")], [row("a", "Cry", "x")]), ["a", "b"]); // it is still there itself
  assert.deepEqual(ids([row("b", "Cry", "x"), row("c", "Cry", "x")], [row("a", "Cry", "x")]), ["a", "c"]); // only one of them can be it
  assert.deepEqual(ids([row("c", "Cry", "x")], [row("a", "Cry", "x"), row("b", "Cry", "x")]), ["c"]); // nobody knows which
});

test("on many lists each song has the id it was first met under, and a second release beside it keeps its own", () => {
  const row = (id: string, name = "Cry") => ({ id, name, artistId: "x" }), ids = (...lists: Known[][]) => underOneId("track", lists).map((list) => list.map(({ id }) => id));
  assert.deepEqual(ids([row("a"), row("z", "Fly")], [row("b")], [row("c")]), [["a", "z"], ["a"], ["a"]]);
  assert.deepEqual(ids([row("a")], [row("b"), row("a")], [row("b")]), [["a"], ["b", "a"], ["a"]]);
  assert.deepEqual(ids([], [row("a"), row("b")], [row("b")], [row("c")]), [[], ["a", "b"], ["b"], ["c"]]);
});
