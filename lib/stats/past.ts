import type { TimeRange } from "@/lib/spotify/types";

/** One song that was heard, from Spotify's file. `artist` is whose album it is on. */
export interface Play { at: number; ms: number; track: string; name: string; artist: string }
/** What a top list would have been on a day in the past. An artist is known by name and by a song of theirs, because the file has no ids of artists. */
export interface PastList { range: TimeRange; day: string; tracks: string[]; artists: [name: string, track: string][] }

export const DAY = 86_400_000;
/** So near a saved list no other one is added. */
export const APART = 7 * DAY;
/** How many days a list looks back, how many of them the file must hold, and how many lie between two lists. The slow ones need fewer.
 * Spotify says "about a year", but against a year of its own lists two years fit far better (the same number one artist in all weeks instead of 18 %). */
const RANGES: Record<TimeRange, { back: number; least: number; step: number }> = { short_term: { back: 28, least: 28, step: 7 }, medium_term: { back: 182, least: 182, step: 14 }, long_term: { back: 730, least: 365, step: 14 } };
/** So many lists go to the server at once. */
export const PER_REQUEST = 40;
const HEARD = 30_000; // Spotify counts a song from here
const TOP = 50, FEW = 10, ONCE = 1e9; // what one time counts, so that how long it was only decides between equals

export class PastFileError extends Error {}

/** The files in a zip whose name fits, one at a time. Read here, because the file must not leave the device. */
async function* unzipped(zip: Blob, name: RegExp): AsyncGenerator<string> {
  const view = async (from: number, to: number) => new DataView(await zip.slice(from, to).arrayBuffer());
  const tailAt = Math.max(0, zip.size - 65_557), tail = await view(tailAt, zip.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new PastFileError("This file is not whole. Download it again from Spotify.");
  // shortcut: no zip64, which only files over 4 GB or with more than 65,535 parts need. Spotify's hold some tens of megabytes.
  const from = tail.getUint32(end + 16, true), index = await view(from, from + tail.getUint32(end + 12, true));
  for (let at = 0; at + 46 <= index.byteLength && index.getUint32(at, true) === 0x02014b50;) {
    const method = index.getUint16(at + 10, true), size = index.getUint32(at + 20, true), long = index.getUint16(at + 28, true), start = index.getUint32(at + 42, true);
    const path = new TextDecoder().decode(new Uint8Array(index.buffer, at + 46, long));
    at += 46 + long + index.getUint16(at + 30, true) + index.getUint16(at + 32, true);
    if (!name.test(path)) continue;
    const head = await view(start, start + 30), data = zip.slice(start + 30 + head.getUint16(26, true) + head.getUint16(28, true)).slice(0, size);
    yield new Response(method === 0 ? data : data.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
  }
}

/** Every song in the files that was heard long enough, oldest first. Takes Spotify's zip as it comes, or the JSON files in it. */
export async function readPlays(files: Blob[]): Promise<Play[]> {
  const plays = new Map<string, Play>();
  let short = false;
  const read = (text: string) => {
    let rows: unknown;
    try { rows = JSON.parse(text); } catch { throw new PastFileError("This file can’t be read. Choose the zip file from Spotify."); }
    for (const row of Array.isArray(rows) ? rows as Record<string, unknown>[] : []) {
      if (row && "endTime" in row) short = true;
      const { ts, ms_played: ms, spotify_track_uri: uri, master_metadata_track_name: name, master_metadata_album_artist_name: artist, incognito_mode: hidden } = row ?? {};
      const at = Date.parse(String(ts)), track = /^spotify:track:([A-Za-z0-9]{22})$/.exec(String(uri))?.[1];
      // What was heard in a private session counts for nothing at Spotify either
      if (track && at && typeof ms === "number" && ms >= HEARD && typeof name === "string" && typeof artist === "string" && !hidden) plays.set(`${ts} ${track}`, { at, ms, track, name, artist });
    }
  };
  for (const file of files) {
    if (await file.slice(0, 2).text() === "PK") for await (const text of unzipped(file, /(Streaming_History_Audio|endsong|StreamingHistory_music)[^/]*\.json$/i)) read(text);
    else read(await file.text());
  }
  if (!plays.size) throw new PastFileError(short ? "This file only holds the last year, without the songs’ ids. Ask Spotify for “Extended streaming history”." : "There are no songs in this file. Choose the zip file with “Extended streaming history”.");
  return [...plays.values()].sort((a, b) => a.at - b.at);
}

/** The top lists of every week or two, counted as Spotify's are: by how often something was heard in the weeks, months or year before. Newest first. No list where hardly anything was heard twice: its order would say nothing. */
export function pastLists(plays: Play[]): PastList[] {
  const lists: PastList[] = [], first = plays[0].at, last = plays.at(-1)!.at;
  // One song on two releases is one song, under the id that was heard the most
  const songOf = (play: Play) => `${play.name}\n${play.artist}`, times = new Map<string, Map<string, number>>();
  for (const play of plays) for (const key of [songOf(play), play.artist]) {
    const ids = times.get(key) ?? times.set(key, new Map()).get(key)!;
    ids.set(play.track, (ids.get(play.track) ?? 0) + 1);
  }
  const idOf = new Map([...times].map(([key, ids]) => [key, [...ids].reduce((a, b) => (b[1] > a[1] ? b : a))[0]]));

  for (const [range, { back, least, step }] of Object.entries(RANGES) as [TimeRange, (typeof RANGES)[TimeRange]][]) {
    const songs = new Map<string, number>(), artists = new Map<string, number>();
    let from = 0, to = 0;
    const count = (play: Play, sign: 1 | -1) => {
      for (const [sums, key] of [[songs, songOf(play)], [artists, play.artist]] as const) {
        const sum = (sums.get(key) ?? 0) + sign * (ONCE + play.ms);
        if (sum) sums.set(key, sum); else sums.delete(key);
      }
    };
    const top = (sums: Map<string, number>) => [...sums].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, TOP).map(([key]) => key);
    // On the same days whichever file it is, so that a later file goes on where an earlier one stopped
    for (let day = Math.ceil((first + least * DAY) / (step * DAY)) * step * DAY; day <= last + DAY; day += step * DAY) {
      while (to < plays.length && plays[to].at < day) count(plays[to++], 1);
      while (from < to && plays[from].at < day - back * DAY) count(plays[from++], -1);
      const best = top(songs);
      if (best.length >= FEW && songs.get(best[FEW - 1])! >= 2 * ONCE) lists.push({ range, day: new Date(day).toISOString().slice(0, 10), tracks: [...new Set(best.map((key) => idOf.get(key)!))], artists: top(artists).map((name) => [name, idOf.get(name)!]) });
    }
  }
  return lists.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
}

/** Lists from the file stand at midnight to the microsecond, which no list that Spotify ranked ever does. */
export const isPast = (createdAt: string) => /T00:00:00(\.0+)?(Z|\+00:00)$/.test(createdAt);
