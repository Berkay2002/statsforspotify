import "./detail.css";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { cache, Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { historyOf, SCREENS } from "@/components/bands/history-shapes";
import { Cover } from "@/components/bands/cover";
import { RankHistory } from "@/components/bands/rank-history";
import { FollowArtist } from "./follow-artist";
import { PageHeading, TabLinks } from "@/components/page-heading";
import { PlayButton } from "@/components/play-button";
import { SpotifyLogo } from "@/components/spotify-logo";
import { Notice } from "@/components/ui/notice";
import { APP_NAME } from "@/lib/constants";
import { getAlbumDetails, getArtistDetails, getTopAlbums, getTopTracks, getTrackDetails } from "@/lib/spotify/api";
import { SpotifyAPIError } from "@/lib/spotify/errors";
import { isSpotifyId } from "@/lib/spotify/ids";
import { isTimeRange, PERIODS } from "@/lib/spotify/time-range";
import type { TimeRange } from "@/lib/spotify/types";
import { authorizeStatsOwner, StatsAccessError } from "@/lib/stats/access";
import { halfOf, widthOf, wordOf } from "@/lib/stats/bands";
import { movementText, moveWord } from "@/lib/stats/changes";
import { fetchFriendsWithIt, fetchHistories, fetchOnList, fetchSavedItem, fetchSongs, knownOf, type DetailItem } from "@/lib/stats/detail";
import { briefBest, openingOf, placeOf, when } from "@/lib/stats/facts";
import { THICK } from "@/lib/stats/history";
import { statsDetailHref, type StatsItemType } from "@/lib/stats/navigation";
import { createStatsAccessStore } from "@/lib/stats/server";
import { isRelease, listBefore, type Known } from "@/lib/stats/timeline";
import { createClient } from "@/lib/supabase/server";

/** A date that never breaks between the day and the month. */
const whole = (iso: string) => when(iso).replaceAll(" ", "\u00a0");
const ROW_PICTURE = "(min-width: 960px) 30vw, 80px";

export interface DetailProps { params: Promise<{ id: string }>; searchParams: Promise<{ time_range?: string; user_id?: string; view?: string }> }

/** What Spotify says about it: for something that was never on a list, and for the largest picture. */
async function askSpotify(type: StatsItemType, id: string): Promise<DetailItem> {
  if (type === "artist") { const { name, images } = await getArtistDetails(id); return { id, name, imageUrl: images[0]?.url ?? null }; }
  const by = (artists: { id: string; name: string }[]) => artists[0] && { artist: { id: artists[0].id, name: artists.map(({ name }) => name).join(", ") } };
  if (type === "album") { const { name, images, artists } = await getAlbumDetails(id); return { id, name, imageUrl: images[0]?.url ?? null, ...by(artists) }; }
  const { name, album, artists } = await getTrackDetails(id);
  return { id, name, imageUrl: album.images[0]?.url ?? null, ...by(artists), album: { id: album.id, name: album.name } };
}

// The page and its title ask the same, and each of these is answered once for both
const viewer = cache(async () => (await (await createClient()).auth.getUser()).data.user);
/** Null when these lists are not shared with the viewer. */
const ownerOf = cache(async (viewerId: string, userId: string) => authorizeStatsOwner(viewerId, userId, createStatsAccessStore(await createClient())).catch((error: unknown) => {
  if (error instanceof StatsAccessError) return null;
  throw error;
}));
const savedItem = cache(async (type: StatsItemType, id: string, userId: string, friendId?: string) => fetchSavedItem(await createClient(), type, id, friendId ? [userId, friendId] : [userId]));

/** The name of what the page is about, or only what it is when nobody can say. */
export async function detailTitle(type: StatsItemType, { params, searchParams }: DetailProps): Promise<Metadata> {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const find = async () => {
    const user = await viewer(), friend = user && search.user_id && search.user_id !== user.id ? await ownerOf(user.id, search.user_id) : undefined;
    return user && friend !== null && isSpotifyId(id) ? await savedItem(type, id, user.id, friend?.userId) ?? await askSpotify(type, id) : null;
  };
  const item = await find().catch(() => null); // the page itself says what is wrong
  return { title: `${item?.name ?? { artist: "Artist", track: "Song", album: "Album" }[type]}, ${APP_NAME}` };
}

/**
 * One artist, song or album: where it stands, its band through every saved list, and the songs that belong to it.
 * The lists we have saved answer first. Spotify is only waited for when it was never on any of them.
 */
export async function DetailPage({ type, params, searchParams }: DetailProps & { type: StatsItemType }) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  if (!isSpotifyId(id)) notFound();
  const supabase = await createClient();
  const user = await viewer();
  if (!user) redirect("/");

  // A friend's lists open with `user_id`; `view=me` looks at the same thing on the viewer's own
  const friend = search.user_id && search.user_id !== user.id
    ? await ownerOf(user.id, search.user_id)
    : undefined;
  if (friend === null) return (
    <div className="bleed">
      <PageHeading title="These lists are not shared with you" />
      <Notice action={<Link href="/dashboard/friends" className="band-button band-button-start">Go to your friends</Link>}>You are no longer friends here, or the lists are private.</Notice>
    </div>
  );
  const own = !friend || search.view === "me", ownerId = own ? user.id : friend.userId;

  const saved = savedItem(type, id, user.id, friend?.userId);
  const found = saved.then((item) => item ?? askSpotify(type, id)).catch((error: unknown) => {
    if (!(error instanceof SpotifyAPIError)) throw error;
    return error;
  });
  const itself = found.then((item) => (item instanceof SpotifyAPIError ? { id } : knownOf(item)));
  const known = async (range: TimeRange): Promise<Known> => {
    const one = await itself;
    if (type === "artist" || !own || one.on || await found instanceof SpotifyAPIError) return one; // a Spotify that has just failed is not asked again
    // On none of our lists yet. It is what we know under another id, unless Spotify has that one on today's list as well
    const today = await (type === "track" ? getTopTracks(range) : getTopAlbums(range)).catch(() => []);
    return today.some((other) => isRelease(one, other)) ? { id } : one;
  };
  const chosen = isTimeRange(search.time_range) ? search.time_range : null, read = fetchHistories(supabase, ownerId, type, id, itself, known, chosen);
  // Everything starts as soon as it can: most of the time a page takes goes into waiting for one answer after another
  const opening = Promise.resolve(chosen ?? read.then(openingOf)), before = opening.then((range) => listBefore(supabase, ownerId, range));
  const knownIn = async (range: TimeRange) => ((await read).find((one) => one.range === range)!.apart ? { id } : known(range));
  const belongs = async () => {
    const [item, histories, range] = await Promise.all([found, read, opening]), { latest, points } = histories.find((one) => one.range === range)!;
    if (!latest || item instanceof SpotifyAPIError) return { songs: [], theirs: [], on: { artist: false, album: false } };
    const songsOf = (of: Parameters<typeof fetchSongs>[5]) => fetchSongs(supabase, ownerId, range, latest.id, before, of), drawn = placeOf(points) && briefBest(points) === null;
    const album = item.album && { ...item.album, artistId: item.artist?.id };
    const [songs, theirs, on] = await Promise.all([
      songsOf(type === "artist" ? { artist: id } : { album: type === "album" ? await knownIn(range) : album ?? { id: "" } }),
      type === "track" && !drawn && item.artist ? songsOf({ artist: item.artist.id }) : [],
      // The links to its artist and album stay in this period where those are on its list, and else open the period where they are
      fetchOnList(supabase, latest.id, item.artist, album),
    ]);
    return { songs, theirs, on };
  };
  const [answer, histories, range, { songs, theirs, on }, friends] = await Promise.all([
    found,
    read,
    opening,
    belongs(),
    opening.then((range) => fetchFriendsWithIt(supabase, user.id, type, id, () => knownIn(range), range)).then((all) => (own ? all : all.filter(({ userId }) => userId !== ownerId))),
    before,
  ]);
  if (answer instanceof SpotifyAPIError) {
    if (answer.status === 404 || answer.status === 400) notFound();
    if (answer.problem === "reconnect") redirect("/?error=session_ended");
  }

  const href = (to: StatsItemType, toId: string, next: { range?: TimeRange | null; own?: boolean } = {}) => statsDetailHref(to, toId, next.range === null ? undefined : next.range ?? range, friend?.userId, next.own ?? own);
  const here = href(type, id), { points } = histories.find((one) => one.range === range)!, ever = histories.some(({ on }) => on);
  // A period is only worth a tab when one of them has something, on these lists or on a friend's
  const withFriends = async (of: TimeRange) => (await fetchFriendsWithIt(supabase, user.id, type, id, () => knownIn(of), of)).some(({ userId }) => own || userId !== ownerId);
  const periods = ever || songs.length > 0 || theirs.length > 0 || friends.length > 0 || (await Promise.all(PERIODS.map(({ value }) => value !== range && withFriends(value)))).some(Boolean);
  const tabs = (
    <>
      {friend && <TabLinks label="Whose list" tabs={[{ href: href(type, id, { own: false }), title: friend.displayName, current: !own }, { href: href(type, id, { own: true }), title: "You", current: own }]} />}
      {periods && <TabLinks label="Period" tabs={PERIODS.map((period) => ({ href: href(type, id, { range: period.value }), title: period.short, spoken: period.long, current: period.value === range,
        none: ever && !histories.find((one) => one.range === period.value)!.on ? `never on ${own ? "your" : "this"} list` : undefined }))} />}
    </>
  );
  if (answer instanceof SpotifyAPIError) return (
    <div className="bleed">
      <PageHeading title={`This ${type === "track" ? "song" : type} didn’t open`} tabs={tabs} />
      <Notice action={<a href={here} className="band-button band-button-start">Try again</a>}>{answer.message}</Notice>
    </div>
  );

  const item = answer, place = placeOf(points), rank = place && "rank" in place ? place.rank : null, best = briefBest(points), drawn = place && best === null;
  const another = (song: { id: string; name: string }) => song.id !== id && song.name !== item.name; // not the same song under the id of another release
  const mates = type === "track" ? songs.filter(another) : songs;
  // Under a song without a drawing, and without others of its album, stand those of its artist
  const others = mates.length ? [] : theirs.filter(another);
  const more = mates.length ? mates : others;
  const artistHref = item.artist && href("artist", item.artist.id, { range: on.artist ? range : null }), albumHref = item.album && href("album", item.album.id, { range: on.album ? range : null });
  const whose = own ? "your" : `${friend.displayName}’s`, spotifyUrl = `https://open.spotify.com/${type}/${id}`;
  const below = more.length + friends.length; // with one row or none the picture grows, or the page would end above the fold
  const moved = points.some((point) => point.rank !== points[0].rank);

  // Side by side on a computer the shorter group grows as tall as the longer one, unless that would be more than four times
  const both = more.length > 0 && friends.length > 0, longer = Math.max(more.length, friends.length), beside = both && longer <= 4 * Math.min(more.length, friends.length);
  /** One size for a whole group: --all is its longest line, the name and its move, and --fit one that about two names of three keep to. A name that takes more than two lines then is smaller by itself (--half). */
  const lineOf = ({ name, rank, previousRank, movement }: (typeof more)[number]) => [name, moveWord(rank, previousRank, movement)].filter(Boolean).join(" ");
  const group = (lines: string[]) => {
    const own = lines.length, widths = lines.map(widthOf).sort((a, b) => a - b);
    const rows = beside ? longer : both ? own : Math.max(3, own);
    return { className: "detail-rows", style: { "--own": own, "--rows": rows, "--all": widths[own - 1], "--fit": widths[Math.max(0, Math.floor((own * 2) / 3) - 1)] } as CSSProperties, "data-tall": rows >= 3 * own || undefined, "data-pairs": (!beside && own > 3) || undefined };
  };

  return (
    <article className="bleed detail" data-bare={below > 1 ? undefined : !drawn ? (below ? "level" : "all") : historyOf(points, SCREENS[0]).pictures[0].high === THICK ? "level" : undefined}>
      <header className="detail-head">
        <div className="detail-name" data-long={halfOf(item.name) > 10.5 || undefined} style={{ "--len": widthOf(item.name), "--half": halfOf(item.name), "--word": wordOf(item.name) } as CSSProperties}>
          <h1 dir="auto" translate="no">{item.name}</h1>
          {item.artist && <Link href={artistHref!} className="detail-artist" dir="auto" translate="no">{item.artist.name}</Link>}
        </div>
        <p className={`detail-rank ${rank ? "" : "detail-why "}${moved && rank ? "ink-1" : "detail-still"}`}>
          {rank && place && "rank" in place
            ? <>Number <b>{rank}</b> {place.on ? `on ${whole(place.on)}` : own ? "now" : `for ${friend.displayName}`}</>
            : place && "left" in place ? <>Off {whose} list since {whole(place.left)}{best && <span>Best number <b>{best}</b></span>}</> : ever ? "Not on this list" : points.length ? `Never on ${whose} lists` : "No list saved yet"}
        </p>
        <div className="detail-picture">
          <Cover src={item.imageUrl} eager sizes="(min-width: 768px) 640px, 52vw" />
          {/* Lists keep a smaller picture of a record. The large one is laid over it when Spotify has answered. */}
          {item.on && type !== "artist" && <Suspense><LargePicture type={type} id={id} /></Suspense>}
          {item.album && <Link href={albumHref!} aria-label={`Album: ${item.album.name}`} />}
        </div>
        {own && points.length === 0 && <Link href="/dashboard" className="detail-first">Save the first on your overview</Link>}
        <div className="detail-actions">
          <PlayButton what={`spotify:${type}:${id}`} name={item.name} url={spotifyUrl} />
          {type === "artist" && <FollowArtist id={id} />}
          <a href={spotifyUrl} target="_blank" rel="noreferrer" className="detail-spotify" aria-label={`${item.name} on Spotify`}><SpotifyLogo aria-hidden /></a>
        </div>
        {(friend || periods) && <div className="page-tabs detail-tabs">{tabs}</div>}
      </header>

      {drawn && <section aria-label="Every saved list" className="detail-band"><RankHistory key={`${ownerId}${range}`} name={item.name} points={points} /></section>}

      <div className={`detail-groups ${moved ? "ink-1" : "detail-still"}`} data-beside={beside || undefined}>
        {more.length > 0 && (
          <section className="detail-songs" aria-labelledby="songs-title">
            <h2 id="songs-title">
              {others.length ? <Link href={artistHref!} className="text-link" dir="auto" translate="no">{item.artist!.name}</Link>
                : item.album ? <Link href={albumHref!} className="text-link" dir="auto" translate="no">{item.album.name}</Link> : `${more.length} ${more.length === 1 ? "song" : "songs"} in ${whose} top 50`}
            </h2>
            <ol {...group(more.map(lineOf))}>
              {more.map((song) => {
                const move = moveWord(song.rank, song.previousRank, song.movement);
                return (
                  <li key={song.id} value={song.rank} style={{ "--half": halfOf(song.name) } as CSSProperties}>
                    <Link href={href("track", song.id)}>
                      <b aria-hidden>{song.rank}</b>
                      <span className="detail-title"><bdi translate="no">{song.name}</bdi>{move && <i aria-hidden>{move}</i>}</span>
                      {song.movement && <span className="sr-only">{movementText(song.rank, song.previousRank, song.movement)}</span>}
                    </Link>
                    <Link href={href("track", song.id)} prefetch={false} tabIndex={-1} aria-hidden><Cover src={song.imageUrl} sizes={ROW_PICTURE} /></Link>
                  </li>
                );
              })}
            </ol>
          </section>
        )}
        {friends.length > 0 && (
          <section className="detail-friends" aria-labelledby="friends-title">
            <h2 id="friends-title">On your friends’ lists</h2>
            <ul {...group(friends.map(({ displayName }) => displayName))}>
              {friends.map((one) => (
                <li key={one.userId} style={{ "--half": halfOf(one.displayName.replaceAll("-", "- ")) } as CSSProperties}>
                  <Link href={statsDetailHref(type, id, range, one.userId)}><b>{one.rank}</b><bdi translate="no">{one.displayName}</bdi>{one.imageUrl && <Cover src={one.imageUrl} sizes={ROW_PICTURE} />}</Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </article>
  );
}

async function LargePicture({ type, id }: { type: StatsItemType; id: string }) {
  const large = await askSpotify(type, id).catch(() => null);
  return large?.imageUrl ? <Image className="cover" src={large.imageUrl} alt="" width={640} height={640} sizes="(min-width: 768px) 640px, 52vw" /> : null;
}
