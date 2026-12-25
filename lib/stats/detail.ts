import type { SupabaseClient } from "@supabase/supabase-js";
import type { RankRowItem } from "@/components/bands/rank-row";
import { fetchComparisonSnapshots } from "@/lib/spotify/helpers";
import type { TimeRange } from "@/lib/spotify/types";
import type { Database } from "@/lib/supabase/types";
import { acceptedFriendIds, isSharedStatsProfile, type StatsProfile } from "./access";
import { movementOf } from "./changes";
import type { Point } from "./history";
import type { StatsItemType } from "./navigation";
import { createStatsAccessStore } from "./server";

type Client = SupabaseClient<Database>;

/** What the lists themselves know about an artist, song or album, so that its page does not have to wait for Spotify. */
export interface DetailItem {
  id: string;
  name: string;
  imageUrl: string | null;
  artist?: { id: string; name: string };
  album?: { id: string; name: string };
}

export interface History {
  /** Every saved list of the period, oldest first. */
  points: Point[];
  /** On any saved list, of any period, at any time. */
  ever: boolean;
  latest: { id: string; created_at: string } | null;
}

const PAGE = 1000; // the most rows one answer holds
const table = (type: StatsItemType) => `${type}_rankings` as "artist_rankings"; // the three views differ only in the prefix of their columns
const idOf = (type: StatsItemType) => `${type}_id` as "artist_id";

async function everyPage<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return rows;
  }
}

async function latestList(supabase: Client, userId: string, range: TimeRange) {
  const { data, error } = await supabase.from("snapshots").select("id, created_at").eq("user_id", userId).eq("time_range", range)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return data;
}

/** The newest that any list of these people says about it, or null when it was never on one. */
export async function fetchSavedItem(supabase: Client, type: StatsItemType, id: string, userIds: string[]): Promise<DetailItem | null> {
  const { data, error } = await supabase.from(table(type)).select("*").eq(idOf(type), id).in("user_id", userIds)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as unknown as Record<string, string | null>;
  return {
    id, name: row[`${type}_name`]!, imageUrl: row[`${type}_image_url`],
    ...(type !== "artist" && row.artist_id && { artist: { id: row.artist_id, name: row.artist_name! } }),
    ...(type === "track" && row.album_id && { album: { id: row.album_id, name: row.album_name! } }),
  };
}

export async function fetchHistory(supabase: Client, userId: string, type: StatsItemType, id: string, range: TimeRange): Promise<History> {
  const [lists, places] = await Promise.all([
    everyPage((from, to) => supabase.from("snapshots").select("id, created_at").eq("user_id", userId).eq("time_range", range).order("created_at").range(from, to)),
    everyPage((from, to) => supabase.from(table(type)).select("snapshot_id, rank").eq("user_id", userId).eq(idOf(type), id).order("created_at").order("id").range(from, to)),
  ]);
  const rankOn = new Map(places.map((row) => [row.snapshot_id, row.rank]));
  // A list is saved just before its places are, and both are read at once here. So the newest list is asked again: it is on it after all, it is not, or nothing is there yet
  const newest = lists.at(-1);
  if (newest && !rankOn.has(newest.id)) {
    const { data, error } = await supabase.from(table(type)).select(`rank, id:${idOf(type)}` as "rank, id").eq("snapshot_id", newest.id);
    if (error) throw error;
    const place = data.find((row) => row.id === id);
    if (place) { rankOn.set(newest.id, place.rank); places.push({ snapshot_id: newest.id, rank: place.rank }); }
    if (!data.length) lists.pop();
  }
  const points = lists.map((list) => ({ at: list.created_at, rank: rankOn.get(list.id) ?? null }));
  return { points, latest: lists.at(-1) ?? null, ever: places.length > 0 };
}

/** The songs of one artist or album on a saved song list, best first, with what moved since the last visit. */
export async function fetchSongs(supabase: Client, userId: string, range: TimeRange, listId: string, of: { artist: string } | { album: string }): Promise<RankRowItem[]> {
  const [column, value] = "artist" in of ? ["artist_id" as const, of.artist] : ["album_id" as const, of.album];
  const since = (await fetchComparisonSnapshots(supabase, userId))[range], compared = since && since.id !== listId ? since : null;
  const songsOn = async (list: string) => {
    const { data, error } = await supabase.from("track_rankings").select("rank, track_id, track_name, track_image_url").eq("snapshot_id", list).eq(column, value).order("rank");
    if (error) throw error;
    return data;
  };
  const [now, before] = await Promise.all([songsOn(listId), compared ? songsOn(compared.id) : []]);
  const previousRank = new Map(before.map((row) => [row.track_id, row.rank]));
  const unseen = compared ? now.filter((row) => !previousRank.has(row.track_id)).map((row) => row.track_id) : [];
  // "New" is a big word: a song that was on an older list is back, not new
  const { data: older } = unseen.length
    ? await supabase.from("track_rankings").select("track_id").eq("user_id", userId).in("track_id", unseen).lt("created_at", compared!.created_at).limit(PAGE)
    : { data: [] };
  const earlier = new Set((older ?? []).map((row) => row.track_id));
  return now.map((row) => {
    const previous = previousRank.get(row.track_id) ?? null;
    return {
      id: row.track_id, name: row.track_name, imageUrl: row.track_image_url, spotifyUrl: `https://open.spotify.com/track/${row.track_id}`,
      rank: row.rank, previousRank: previous, movement: movementOf({ id: row.track_id, rank: row.rank, previous_rank: previous }, { compared: !!compared, earlier }),
    };
  });
}

/** The viewer's friends who share their lists and have it on their latest one, best place first. */
export async function fetchFriendsWithIt(supabase: Client, viewerId: string, type: StatsItemType, id: string, range: TimeRange): Promise<(StatsProfile & { rank: number; imageUrl: string | null })[]> {
  const store = createStatsAccessStore(supabase);
  const friends = await Promise.all(acceptedFriendIds(viewerId, await store.getFriendships(viewerId)).map(async (friendId) => {
    const [profile, list] = await Promise.all([store.getProfile(friendId), latestList(supabase, friendId, range)]);
    return profile && list && isSharedStatsProfile(profile) ? { profile, list } : null;
  }));
  const shared = friends.filter((friend) => friend !== null);
  if (!shared.length) return [];
  const [{ data, error }, { data: pictures }] = await Promise.all([
    supabase.from(table(type)).select("snapshot_id, rank").eq(idOf(type), id).in("snapshot_id", shared.map(({ list }) => list.id)).order("rank"),
    supabase.from("user_profiles").select("user_id, avatar_url").in("user_id", shared.map(({ profile }) => profile.userId)),
  ]);
  if (error) throw error;
  return data.map((row) => {
    const { userId, displayName, discriminator } = shared.find(({ list }) => list.id === row.snapshot_id)!.profile;
    return { userId, displayName, discriminator, rank: row.rank, imageUrl: pictures?.find((one) => one.user_id === userId)?.avatar_url ?? null };
  });
}
