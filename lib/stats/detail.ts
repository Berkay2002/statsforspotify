import type { SupabaseClient } from "@supabase/supabase-js";
import type { RankRowItem } from "@/components/bands/rank-row";
import { fetchComparisonSnapshots } from "@/lib/spotify/helpers";
import { PERIODS } from "@/lib/spotify/time-range";
import type { TimeRange } from "@/lib/spotify/types";
import type { Database } from "@/lib/supabase/types";
import { acceptedFriendIds, isSharedStatsProfile, type StatsProfile } from "./access";
import { movementOf } from "./changes";
import type { Point } from "./history";
import type { StatsItemType } from "./navigation";
import { createStatsAccessStore } from "./server";
import { fetchPlaces } from "./timeline";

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
  const { lists, rankOf } = await fetchPlaces(supabase, userId, type, range, [id]), ranks = rankOf.get(id)!;
  return { points: lists.map((list) => ({ at: list.created_at, rank: ranks.get(list.id) ?? null })), latest: lists.at(-1) ?? null, ever: ranks.size > 0 };
}

/** The same for each period, in the order of the tabs. */
export const fetchHistories = (supabase: Client, userId: string, type: StatsItemType, id: string) =>
  Promise.all(PERIODS.map(async ({ value }) => ({ range: value, ...(await fetchHistory(supabase, userId, type, id, value)) })));

/** Whether this artist and this album are on the list that the page is about, so that a link to them can stay in its period. */
export async function fetchOnList(supabase: Client, listId: string, artist?: string, album?: string) {
  const on = async (type: StatsItemType, id?: string) => {
    if (!id) return false;
    const { data, error } = await supabase.from(table(type)).select("rank").eq("snapshot_id", listId).eq(idOf(type), id).limit(1);
    if (error) throw error;
    return data.length > 0;
  };
  const [artistOn, albumOn] = await Promise.all([on("artist", artist), on("album", album)]);
  return { artist: artistOn, album: albumOn };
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
