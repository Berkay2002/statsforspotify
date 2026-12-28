import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateRawSync } from "node:zlib";
import { DAY, isPast, pastLists, readPlays } from "./past";

const id = (n: number) => `TRK${String(n).padStart(3, "0")}StandIn000000000`, start = Date.UTC(2020, 0, 1, 12);
const row = (day: number, n: number, more = {}) => ({ ts: new Date(start + day * DAY + n * 1000).toISOString().replace(".000", ""), ms_played: 200_000, spotify_track_uri: `spotify:track:${id(n)}`, master_metadata_track_name: `Song ${n}`, master_metadata_album_artist_name: `Artist ${n % 12}`, incognito_mode: false, ...more });
const json = (rows: unknown) => new Blob([JSON.stringify(rows)]);
/** A zip as Spotify packs it, as far as reading it goes. */
function zip(files: Record<string, string>): Blob {
  const parts: Buffer[] = [], index: Buffer[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(text), head = Buffer.alloc(30), entry = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(8, 8); head.writeUInt16LE(name.length, 26);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(data.length, 20); entry.writeUInt16LE(name.length, 28); entry.writeUInt32LE(at, 42);
    parts.push(head, Buffer.from(name), data); index.push(entry, Buffer.from(name));
    at += 30 + name.length + data.length;
  }
  const size = index.reduce((sum, one) => sum + one.length, 0), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt32LE(size, 12); end.writeUInt32LE(at, 16);
  return new Blob([Buffer.concat([...parts, ...index, end])]);
}

test("reads Spotify's zip, and leaves out what is no song that was heard", async () => {
  const songs = [row(0, 1), row(1, 2)], wrong = [row(2, 3, { ms_played: 29_999 }), row(3, 4, { spotify_track_uri: null }), row(4, 5, { incognito_mode: true }), null];
  const plays = await readPlays([zip({ "My Data/Streaming_History_Audio_2020_1.json": JSON.stringify([...songs.toReversed(), ...wrong]), "My Data/Streaming_History_Video_2020.json": "[{}]", "My Data/ReadMe.pdf": "no" }), json(songs)]);
  assert.deepEqual(plays.map(({ track }) => track), [id(1), id(2)]); // in order, and once though it is in two files
});

test("says what is wrong with a file", async () => {
  await assert.rejects(readPlays([json([{ endTime: "2020-01-01 12:00", artistName: "A", trackName: "B", msPlayed: 200_000 }])]), /Extended streaming history/);
  await assert.rejects(readPlays([json({})]), /no songs/);
  await assert.rejects(readPlays([new Blob(["%PDF"])]), /can’t be read/);
  await assert.rejects(readPlays([new Blob(["PK\x03\x04 broken off"])]), /not whole/);
});

test("counts the lists as Spotify does: by how often, over the time before them", async () => {
  // Song n is heard n times a week in the first ten weeks, and after that the other way round
  const rows = Array.from({ length: 60 * 7 }, (_, day) => Array.from({ length: 14 }, (_, n) => ((day < 70 ? n : 13 - n) > (day * 5) % 14 ? [row(day, n + 1)] : [])).flat()).flat();
  const lists = pastLists(await readPlays([json(rows)])), of = (range: string) => lists.filter((list) => list.range === range);
  assert.equal(of("short_term").at(-1)!.tracks[0], id(14));
  assert.equal(of("short_term")[0].tracks[0], id(1));
  assert(lists.every((list, i) => !i || list.day <= lists[i - 1].day), "newest first");
  // No list before there is all the time behind it that it speaks of
  for (const [range, back] of [["short_term", 28], ["medium_term", 182], ["long_term", 365]] as const) assert((Date.parse(of(range).at(-1)!.day) - start) / DAY >= back - 0.5, range);
  const days = of("short_term").map(({ day }) => Date.parse(day));
  assert(days.every((day, i) => !i || days[i - 1] - day === 7 * DAY) && days.every((day) => (day / DAY) % 7 === 0));
  assert.deepEqual(of("short_term")[0].artists[0].length, 2);
});

test("makes no list of weeks in which nearly every song was heard once", async () => {
  const songs = Array.from({ length: 30 }, (_, n) => row(n, n + 1)), again = songs.slice(0, 12).map((_, n) => row(21, n + 1));
  assert.deepEqual(pastLists(await readPlays([json(songs)])), []);
  assert.equal(pastLists(await readPlays([json([...songs, ...again])])).length > 0, true);
});

test("a song on two releases is one song, under the id that was heard the most", async () => {
  const rows = Array.from({ length: 40 }, (_, day) => [...Array.from({ length: 11 }, (_, n) => row(day, n + 1)), row(day, 50, { master_metadata_track_name: "Song 3", master_metadata_album_artist_name: "Artist 3" }), row(day, 51, { master_metadata_track_name: "Song 3", master_metadata_album_artist_name: "Artist 3", ...(day % 2 && { ms_played: 1 }) })]).flat();
  const [list] = pastLists(await readPlays([json(rows)]));
  assert.equal(list.tracks[0], id(3));
  assert(!list.tracks.includes(id(50)) && !list.tracks.includes(id(51)));
});

test("tells the lists from the file from those that were saved", () => {
  assert(isPast("2020-01-02T00:00:00+00:00"));
  assert(!isPast("2020-01-02T00:00:00.120301+00:00") && !isPast("2020-01-02T06:00:04+00:00"));
});
