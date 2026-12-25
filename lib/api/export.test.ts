import assert from "node:assert/strict";
import { test } from "node:test";
import { exportParts, type Kind, type Row } from "./export";

const about = { user_id: "maja", exported_at: "2026-12-25T10:00:00.000+00:00" };
const saved: Record<Kind, Row[][]> = {
  snapshots: [[{ id: "l1", user_id: "maja", created_at: "2026-12-24", time_range: "short_term" }]],
  artist_rankings: [[{ id: "r1", rank: 1, artist_id: "a1", artist_name: 'The "Quoted", one', created_at: "2026-12-24", snapshot_id: "l1", previous_rank: null }], [], [{ id: "r2", rank: 2, artist_id: "a2", artist_name: "Line\nbreak", created_at: "2026-12-24", snapshot_id: "l1", previous_rank: 1 }]],
  track_rankings: [[]],
  album_rankings: [[{ id: "r3", rank: 1, album_id: "b1", album_name: "Album", artist_name: "Artist", track_count: 3, created_at: "2026-12-24", snapshot_id: "l1" }]],
};
const from = (rows: Record<Kind, Row[][]>) => async function* (kind: Kind) { yield* rows[kind]; };
const whole = async (format: "json" | "csv", rows = saved) => { let file = ""; for await (const part of exportParts(format, about, from(rows))) file += part; return file; };

test("the pieces make the same file as one answer did", async () => {
  const of = (rows: Record<Kind, Row[][]>) => JSON.stringify({ user_id: about.user_id, snapshots: rows.snapshots.flat(), exported_at: about.exported_at, album_rankings: rows.album_rankings.flat(), track_rankings: rows.track_rankings.flat(), artist_rankings: rows.artist_rankings.flat() }, null, 2);
  assert.equal(await whole("json"), of(saved));
  const none = { snapshots: [[]], artist_rankings: [], track_rankings: [], album_rankings: [] };
  assert.equal(await whole("json", none), of(none));
  const head = "# Upstage\n# Exported at: 2026-12-25T10:00:00.000+00:00\n# User ID: maja\n";
  assert.equal(await whole("csv", none), head);
  assert.equal(await whole("csv"), `${head}
## SNAPSHOTS
id,user_id,time_range,created_at
l1,maja,short_term,2026-12-24

## ARTIST RANKINGS
id,snapshot_id,artist_id,artist_name,rank,created_at
r1,l1,a1,"The ""Quoted"", one",1,2026-12-24
r2,l1,a2,"Line
break",2,2026-12-24

## ALBUM RANKINGS
id,snapshot_id,album_id,album_name,artist_name,rank,track_count,created_at
r3,l1,b1,"Album","Artist",1,3,2026-12-24`);
});

test("a file that breaks off never ends as a whole one", async () => {
  for (const format of ["json", "csv"] as const) {
    const breaks = async function* (kind: Kind) { yield saved[kind][0] ?? []; if (kind === "album_rankings") throw new Error("57014"); };
    await assert.rejects(async () => { for await (const part of exportParts(format, about, breaks)) assert.ok(!part.endsWith("}\n}")); }, /57014/);
  }
});
