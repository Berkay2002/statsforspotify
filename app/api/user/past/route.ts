import { NextResponse } from "next/server";
import { rankingRows } from "@/lib/api/ranking-rows";
import { authenticateUser, badRequestResponse, handleAPIError, unauthorizedResponse } from "@/lib/api/utils";
import { extractAlbumsFromTracks, getArtists, getTracks, rankedArtist, rankedTrack } from "@/lib/spotify/api";
import { deleteSavedLists, isDisconnected } from "@/lib/spotify/connection";
import { isSpotifyId } from "@/lib/spotify/ids";
import { isTimeRange } from "@/lib/spotify/time-range";
import { APART, PER_REQUEST, type PastList } from "@/lib/stats/past";
import { everyPage } from "@/lib/stats/timeline";

export const maxDuration = 60;

const ROWS = 500; // the database stops a command after 8 seconds
const midnight = (day: string) => `${day}T00:00:00.000Z`;

function isPastList(list: PastList): boolean {
  return isTimeRange(list?.range) && /^20\d\d-\d\d-\d\d$/.test(list.day) && Date.parse(midnight(list.day)) <= Date.now()
    && Array.isArray(list.tracks) && list.tracks.length > 0 && list.tracks.length <= 50 && list.tracks.every(isSpotifyId)
    && Array.isArray(list.artists) && list.artists.length <= 50 && list.artists.every((one) => Array.isArray(one) && typeof one[0] === "string" && isSpotifyId(one[1]));
}

/**
 * POST /api/user/past - Save top lists that the browser has counted from the person's own listening history (lib/stats/past.ts). Names and pictures come from Spotify,
 * never from the browser. A list within a week of a saved one is left out, so the same file twice adds nothing, and what broke off goes on.
 */
export async function POST(request: Request) {
  try {
    const authResult = await authenticateUser();
    if (!authResult) return unauthorizedResponse();
    const { user, supabase } = authResult;

    const body: { lists?: PastList[] } | null = await request.json().catch(() => null), lists = body?.lists;
    if (!Array.isArray(lists) || !lists.length || lists.length > PER_REQUEST || !lists.every(isPastList)) return badRequestResponse("These are not lists from the past");
    if (await isDisconnected(supabase, user.id)) return NextResponse.json({ error: "Spotify is not connected, so nothing is saved." }, { status: 409 });

    const days = lists.map(({ day }) => Date.parse(midnight(day)));
    const near = await everyPage((from, to) => supabase.from("snapshots").select("time_range, created_at").eq("user_id", user.id)
      .gt("created_at", new Date(Math.min(...days) - APART).toISOString()).lt("created_at", new Date(Math.max(...days) + APART).toISOString()).order("created_at").order("id").range(from, to));
    const fresh = lists.filter(({ range, day }) => !near.some((one) => one.time_range === range && Math.abs(Date.parse(one.created_at) - Date.parse(midnight(day))) < APART));
    if (!fresh.length) return NextResponse.json({ saved: 0 });

    const tracks = await getTracks(fresh.flatMap((list) => [...list.tracks, ...list.artists.map(([, track]) => track)]));
    /** The file says whose album a song is on. Where nobody of that name plays on it, the name is another one now, or no artist at all. */
    const artistId = ([name, id]: [string, string]) => {
      const track = tracks.get(id), all = track ? [...track.artists, ...track.album.artists] : [];
      return all.find((artist) => artist.name.toLowerCase() === name.toLowerCase())?.id ?? (name === "Various Artists" ? undefined : all[0]?.id);
    };
    const known = fresh.filter((list) => list.tracks.some((id) => tracks.has(id))); // none without a single song
    if (!known.length) return NextResponse.json({ saved: 0 });
    const artists = await getArtists(known.flatMap((list) => list.artists.map(artistId)).filter(isSpotifyId));

    const { data: snapshots, error } = await supabase.from("snapshots").insert(known.map(({ range, day }) => ({ user_id: user.id, time_range: range, created_at: midnight(day) }))).select("id, time_range, created_at");
    if (error) throw error;
    try {
      const rows = known.map(({ range, day, ...list }) => {
        const snapshot = snapshots.find((one) => one.time_range === range && Date.parse(one.created_at) === Date.parse(midnight(day)))!;
        const songs = list.tracks.flatMap((id) => tracks.get(id) ?? []).map(rankedTrack), names = [...new Set(list.artists.map(artistId))].flatMap((id) => artists.get(id ?? "") ?? []).map(rankedArtist);
        return rankingRows({ snapshot_id: snapshot.id, user_id: user.id, created_at: midnight(day) }, { artists: names, tracks: songs, albums: extractAlbumsFromTracks(songs) });
      });
      for (const kind of ["artist", "track", "album"] as const) {
        const all = rows.flatMap((one) => one[`${kind}s`] as (typeof rows)[number]["artists"]);
        for (let at = 0; at < all.length; at += ROWS) {
          const { error } = await supabase.from(`${kind}_rankings` as "artist_rankings").insert(all.slice(at, at + ROWS));
          if (error) throw error;
        }
      }
    } catch (error) {
      // No list without its ranks: they go with their list
      const undone = await supabase.from("snapshots").delete().in("id", snapshots.map(({ id }) => id));
      if (undone.error) console.error("[Past] Lists without ranks are left:", undone.error.code);
      throw error;
    }

    // As in the daily saving: disconnecting removes the connection first, so what was saved too late for it is noticed here
    if (await isDisconnected(supabase, user.id)) {
      const { error } = await deleteSavedLists(supabase, user.id);
      if (error) console.error("[Past] Deleting lists saved during a disconnect failed:", error.code);
      return NextResponse.json({ error: "Spotify was disconnected, so nothing is saved." }, { status: 409 });
    }
    return NextResponse.json({ saved: known.length });
  } catch (error) {
    return handleAPIError(error);
  }
}
