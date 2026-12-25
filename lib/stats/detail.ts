import type { SupabaseClient } from "@supabase/supabase-js";
import type { RankRowItem } from "@/components/bands/rank-row";
import { PERIODS } from "@/lib/spotify/time-range";
import type { TimeRange } from "@/lib/spotify/types";
import type { Database } from "@/lib/supabase/types";
import { acceptedFriendIds, isSharedStatsProfile, type StatsProfile } from "./access";
import type { Point } from "./history";
import type { StatsItemType } from "./navigation";
import { createStatsAccessStore } from "./server";
import { changesSince, either, fetchPlaces, isRelease, listBefore, onOlderList, otherReleases, type Known, type Row } from "./timeline";

type Client = SupabaseClient<Database>;

/** What the lists themselves know about an artist, song or album, so that its page does not have to wait for Spotify. */
export interface DetailItem {
  id: string;
  name: string;
  imageUrl: string | null;
  artist?: { id: string; name: string };
  album?: { id: string; name: string };
  /** The saved lists where it stood last. */
  on?: Known["on"];
}
/** What says that it is this one. */
export const knownOf = ({ id, name, artist, on }: DetailItem): Known => ({ id, name, artistId: artist?.id, on });

export interface History {
  /** Every saved list of the period, oldest first. */
  points: Point[];
  /** On any of them, at any time. */
  on: boolean;
  latest: { id: string; created_at: string } | null;
  /** Another release of it stands beside it on the newest list with it, so only the id says which it is. */
  apart: boolean;
}

const table = (type: StatsItemType) => `${type}_rankings` as "artist_rankings"; // the three views differ only in the prefix of their columns
const idOf = (type: StatsItemType) => `${type}_id` as "artist_id";

async function latestList(supabase: Client, userId: string, range: TimeRange) {
  const { data, error } = await supabase.from("snapshots").select("id, created_at").eq("user_id", userId).eq("time_range", range)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return data;
}

/** The newest that any list of these people says about it, or null when it was never on one. */
export async function fetchSavedItem(supabase: Client, type: StatsItemType, id: string, userIds: string[]): Promise<DetailItem | null> {
  // Two people have six lists a day
  const { data, error } = await supabase.from(table(type)).select("*, of:snapshots!inner(time_range)" as "*").eq(idOf(type), id).in("user_id", userIds)
    .order("created_at", { ascending: false }).limit(6);
  if (error) throw error;
  if (!data.length) return null;
  const rows = data as unknown as (Record<string, string | null> & { of: { time_range: string } })[], row = rows[0];
  return {
    id, name: row[`${type}_name`]!, imageUrl: row[`${type}_image_url`],
    ...(type !== "artist" && row.artist_id && { artist: { id: row.artist_id, name: row.artist_name! } }),
    ...(type === "track" && row.album_id && { album: { id: row.album_id, name: row.album_name! } }),
    on: rows.map((one) => ({ list: one.snapshot_id!, range: one.of.time_range, user: one.user_id! })),
  };
}

export async function fetchHistory(supabase: Client, userId: string, type: StatsItemType, id: string, range: TimeRange, known: Promise<Known | null>, releases?: Promise<Row[]>): Promise<History> {
  const { lists, places } = await fetchPlaces(supabase, userId, type, range, [id], known.then((item) => (item ? [item] : [])), releases), { ranks, apart } = places.get(id)!;
  const points = lists.map((list) => ({ at: list.created_at, rank: ranks.get(list.id) ?? null }));
  return { points, latest: lists.at(-1) ?? null, on: points.some(({ rank }) => rank), apart };
}

/** The same for each period, in the order of the tabs. When one is `chosen`, the others only say whether it was ever `on` their lists. */
export function fetchHistories(supabase: Client, userId: string, type: StatsItemType, id: string, item: Promise<Known>, known: (range: TimeRange) => Promise<Known>, chosen: TimeRange | null) {
  const releases = item.then((one) => otherReleases(supabase, [...new Set([userId, ...(one.on ?? []).map(({ user }) => user)])], type, [one]));
  return Promise.all(PERIODS.map(async ({ value }): Promise<History & { range: TimeRange }> => {
    if (chosen && value !== chosen) {
      const [seen, others] = await Promise.all([onOlderList(supabase, userId, type, [{ id }], { range: value }), releases]), on = seen.has(id);
      // Only another release was on them: then all of it says whether that counts
      if (on || !others.some((row) => row.user === userId && row.of!.time_range === value)) return { range: value, points: [], latest: null, on, apart: false };
    }
    return { range: value, ...(await fetchHistory(supabase, userId, type, id, value, known(value), releases)) };
  }));
}

/** Whether this artist and this album are on the list that the page is about, so that a link to them can stay in its period. */
export async function fetchOnList(supabase: Client, listId: string, artist?: Known, album?: Known) {
  const on = async (type: StatsItemType, item?: Known) => {
    if (!item) return false;
    const { data, error } = await supabase.from(table(type)).select("rank").eq("snapshot_id", listId).or(either(type, item)).limit(1);
    if (error) throw error;
    return data.length > 0;
  };
  const [artistOn, albumOn] = await Promise.all([on("artist", artist), on("album", album)]);
  return { artist: artistOn, album: albumOn };
}

/** The songs of one artist or album on a saved song list, best first, with what moved since the list a period back (`before`, from `listBefore`). */
export async function fetchSongs(supabase: Client, userId: string, range: TimeRange, listId: string, before: ReturnType<typeof listBefore>, of: { artist: string } | { album: Known }): Promise<RankRowItem[]> {
  const songs = async () => {
    const { data, error } = await supabase.from("track_rankings").select("rank, id:track_id, name:track_name, artistId:artist_id, albumId:album_id, album:album_name, imageUrl:track_image_url").eq("snapshot_id", listId).order("rank");
    if (error) throw error;
    return data;
  };
  // The whole list, because another release of a song may stand further down on it
  const since = await before;
  const { items } = await changesSince(supabase, userId, "track", range, songs(), since?.id !== listId ? since : null, (row, now) => {
    if ("artist" in of) return row.artistId === of.artist;
    const record = now.find((one) => one.albumId === of.album.id) ?? now.find((one) => isRelease(of.album, { id: one.albumId!, name: one.album!, artistId: one.artistId }));
    return !!record && row.albumId === record.albumId;
  });
  return items.map((row) => ({ ...row, spotifyUrl: `https://open.spotify.com/track/${row.id}` }));
}

/** The viewer's friends who share their lists and have it on their latest one, best place first. `known` has no name when only the id counts. */
export async function fetchFriendsWithIt(supabase: Client, viewerId: string, type: StatsItemType, id: string, known: () => Promise<Known>, range: TimeRange): Promise<(StatsProfile & { rank: number; imageUrl: string | null })[]> {
  const store = createStatsAccessStore(supabase);
  const friends = await Promise.all(acceptedFriendIds(viewerId, await store.getFriendships(viewerId)).map(async (friendId) => {
    const [profile, list] = await Promise.all([store.getProfile(friendId), latestList(supabase, friendId, range)]);
    return profile && list && isSharedStatsProfile(profile) ? { profile, list } : null;
  }));
  const shared = friends.filter((friend) => friend !== null);
  if (!shared.length) return [];
  const item = await known(), on = () => supabase.from(table(type)).select("snapshot_id, rank").in("snapshot_id", shared.map(({ list }) => list.id)).order("rank");
  const [{ data: own, error }, { data: others, error: othersError }, { data: pictures }] = await Promise.all([
    on().eq(idOf(type), id),
    // Another release of the same counts too
    type !== "artist" && item.name && item.artistId ? on().eq(`${type}_name` as "artist_name", item.name).eq("artist_id", item.artistId).neq(idOf(type), id) : { data: [], error: null },
    supabase.from("user_profiles").select("user_id, avatar_url").in("user_id", shared.map(({ profile }) => profile.userId)),
  ]);
  if (error || othersError) throw error ?? othersError;
  const rows = new Map([...others.toReversed(), ...own].map((row) => [row.snapshot_id, row]));
  return [...rows.values()].sort((a, b) => a.rank - b.rank).map((row) => {
    const { userId, displayName, discriminator } = shared.find(({ list }) => list.id === row.snapshot_id)!.profile;
    return { userId, displayName, discriminator, rank: row.rank, imageUrl: pictures?.find((one) => one.user_id === userId)?.avatar_url ?? null };
  });
}
