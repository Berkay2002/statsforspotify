import "./detail.css";
import type { CSSProperties } from "react";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Cover } from "@/components/bands/cover";
import { RankHistory } from "@/components/bands/rank-history";
import { FollowArtist } from "./follow-artist";
import { RankRow } from "@/components/bands/rank-row";
import { PageHeading, TabLinks } from "@/components/page-heading";
import { PlayButton } from "@/components/play-button";
import { SpotifyLogo } from "@/components/spotify-logo";
import { Notice } from "@/components/ui/notice";
import { getAlbumDetails, getArtistDetails, getTrackDetails } from "@/lib/spotify/api";
import { SpotifyAPIError } from "@/lib/spotify/errors";
import { isSpotifyId } from "@/lib/spotify/ids";
import { parseTimeRange } from "@/lib/spotify/time-range";
import type { TimeRange } from "@/lib/spotify/types";
import { authorizeStatsOwner, StatsAccessError } from "@/lib/stats/access";
import { halfOf, widthOf } from "@/lib/stats/bands";
import { fetchFriendsWithIt, fetchHistory, fetchSavedItem, fetchSongs, type DetailItem } from "@/lib/stats/detail";
import { placeOf, when } from "@/lib/stats/facts";
import { statsDetailHref, type StatsItemType } from "@/lib/stats/navigation";
import { createStatsAccessStore } from "@/lib/stats/server";
import { createClient } from "@/lib/supabase/server";

const PERIODS: { value: TimeRange; short: string; long: string }[] = [
  { value: "short_term", short: "4 weeks", long: "About 4 weeks" },
  { value: "medium_term", short: "6 months", long: "About 6 months" },
  { value: "long_term", short: "Year", long: "About a year" },
];

export interface DetailProps { params: Promise<{ id: string }>; searchParams: Promise<{ time_range?: string; user_id?: string; view?: string }> }

/** What Spotify says about it: for something that was never on a list, and for the largest picture. */
async function askSpotify(type: StatsItemType, id: string): Promise<DetailItem> {
  if (type === "artist") { const { name, images } = await getArtistDetails(id); return { id, name, imageUrl: images[0]?.url ?? null }; }
  const by = (artists: { id: string; name: string }[]) => artists[0] && { artist: { id: artists[0].id, name: artists.map(({ name }) => name).join(", ") } };
  if (type === "album") { const { name, images, artists } = await getAlbumDetails(id); return { id, name, imageUrl: images[0]?.url ?? null, ...by(artists) }; }
  const { name, album, artists } = await getTrackDetails(id);
  return { id, name, imageUrl: album.images[0]?.url ?? null, ...by(artists), album: { id: album.id, name: album.name } };
}

/**
 * One artist, song or album: where it stands, its band through every saved list, and the songs that belong to it.
 * The lists we have saved answer first. Spotify is only waited for when it was never on any of them.
 */
export async function DetailPage({ type, params, searchParams }: DetailProps & { type: StatsItemType }) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  if (!isSpotifyId(id)) notFound();
  const range = parseTimeRange(search.time_range, "short_term");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  // A friend's lists open with `user_id`; `view=me` looks at the same thing on the viewer's own
  const friend = search.user_id && search.user_id !== user.id
    ? await authorizeStatsOwner(user.id, search.user_id, createStatsAccessStore(supabase)).catch((error: unknown) => {
      if (error instanceof StatsAccessError) return null;
      throw error;
    })
    : undefined;
  if (friend === null) return (
    <div className="bleed">
      <PageHeading title="These lists are not shared with you" />
      <Notice action={<Link href="/dashboard/friends" className="band-button band-button-start">Go to your friends</Link>}>You are no longer friends here, or the lists are private.</Notice>
    </div>
  );
  const own = !friend || search.view === "me", ownerId = own ? user.id : friend.userId;

  const [saved, history, friends] = await Promise.all([
    fetchSavedItem(supabase, type, id, friend ? [user.id, friend.userId] : [user.id]),
    fetchHistory(supabase, ownerId, type, id, range),
    fetchFriendsWithIt(supabase, user.id, type, id, range).then((all) => (own ? all : all.filter(({ userId }) => userId !== ownerId))),
  ]);
  const answer = saved ?? await askSpotify(type, id).catch((error: unknown) => {
    if (!(error instanceof SpotifyAPIError)) throw error;
    if (error.status === 404 || error.status === 400) notFound();
    if (error.problem === "reconnect") redirect("/?error=session_ended");
    return error;
  });

  const href = (to: StatsItemType, toId: string, next: { range?: TimeRange; own?: boolean } = {}) => statsDetailHref(to, toId, next.range ?? range, friend?.userId, next.own ?? own);
  const here = href(type, id);
  const tabs = (
    <>
      {friend && <TabLinks label="Whose list" tabs={[{ href: href(type, id, { own: false }), title: friend.displayName, current: !own }, { href: href(type, id, { own: true }), title: "You", current: own }]} />}
      <TabLinks label="Period" tabs={PERIODS.map((period) => ({ href: href(type, id, { range: period.value }), title: period.short, spoken: period.long, current: period.value === range }))} />
    </>
  );
  if (answer instanceof SpotifyAPIError) return (
    <div className="bleed">
      <PageHeading title={`This ${type === "track" ? "song" : type} didn’t open`} tabs={tabs} />
      <Notice action={<a href={here} className="band-button band-button-start">Try again</a>}>{answer.message}</Notice>
    </div>
  );

  const item = answer, { points, latest, move, elsewhere, ever } = history;
  const songs = latest ? await fetchSongs(supabase, ownerId, range, latest.id, type === "artist" ? { artist: id } : { album: type === "album" ? id : item.album?.id ?? "" }) : [];
  const more = type === "track" ? songs.filter((song) => song.id !== id) : songs;
  const whose = own ? "your" : `${friend.displayName}’s`, spotifyUrl = `https://open.spotify.com/${type}/${id}`;
  const place = placeOf(points), rank = place && "rank" in place ? place.rank : null, best = Math.min(...points.map((point) => point.rank ?? Infinity));
  const moved = points.some((point) => point.rank !== points[0].rank);

  // Where it stands is the first fact. Two more at the most.
  const facts = (rank
    ? [
      best < rank && `Best: number ${best}`,
      move && move.movement !== "same" && `${{ up: `Up ${move.by}`, down: `Down ${move.by}`, new: "New", back: "Back" }[move.movement]} since ${when(move.since)}`,
    ]
    : points.length
      ? elsewhere.map((there) => <Link key={there.range} href={href(type, id, { range: there.range })} className="text-link">Number {there.rank} in {there.range === "long_term" ? "a year" : PERIODS.find(({ value }) => value === there.range)!.short}</Link>)
      : [own && <Link key="overview" href="/dashboard" className="text-link">Save the first on your overview</Link>]
  ).filter(Boolean);

  return (
    <article className="bleed detail">
      <header className="detail-head">
        <div className="page-tabs detail-tabs">{tabs}</div>
        <div className="detail-name" style={{ "--len": widthOf(item.name), "--half": halfOf(item.name) } as CSSProperties}>
          <h1 dir="auto" translate="no">{item.name}</h1>
          {item.artist && <Link href={href("artist", item.artist.id)} className="detail-artist" dir="auto" translate="no">{item.artist.name}</Link>}
        </div>
        <p className={`detail-rank ${moved && rank ? "ink-1" : "detail-still"}`}>
          {rank && place && "rank" in place
            ? <>Number <b>{rank}</b> {place.on ? `on ${when(place.on)}` : own ? "now" : `for ${friend.displayName}`}</>
            : place && "left" in place ? `Off ${whose} list since ${when(place.left)}` : ever ? "Not on this list" : points.length ? `Never on ${whose} lists` : "No list saved yet"}
        </p>
        <div className="detail-picture">
          <Cover src={item.imageUrl} eager sizes="(min-width: 768px) 640px, 62vw" />
          {/* Lists keep a smaller picture of a record. The large one is laid over it when Spotify has answered. */}
          {saved && type !== "artist" && <Suspense><LargePicture type={type} id={id} /></Suspense>}
          {item.album && <Link href={href("album", item.album.id)} aria-label={`Album: ${item.album.name}`} />}
        </div>
        {facts.length > 0 && <ul className="detail-facts">{facts.map((fact, i) => <li key={i}>{fact}</li>)}</ul>}
        <div className="detail-actions">
          <PlayButton what={type === "artist" ? (songs.length ? songs.slice(0, 5).map((song) => `spotify:track:${song.id}`) : `spotify:artist:${id}`) : `spotify:${type}:${id}`} name={type === "artist" ? `the top songs of ${item.name}` : item.name} url={spotifyUrl} />
          {type === "artist" && <FollowArtist id={id} />}
          <a href={spotifyUrl} target="_blank" rel="noreferrer" className="detail-spotify" aria-label={`Open Spotify: ${item.name}`}><SpotifyLogo aria-hidden /></a>
        </div>
      </header>

      {place && <section aria-label="Every saved list" className="detail-band"><RankHistory key={`${ownerId}${range}`} name={item.name} points={points.slice(points.findIndex((point) => point.rank !== null))} rest="" /></section>}

      {more.length > 0 && (
        <section className="page-part" aria-labelledby="songs-title">
          <h2 id="songs-title" className="page-subtitle">
            {item.album ? <Link href={href("album", item.album.id)} className="text-link" dir="auto" translate="no">{item.album.name}</Link> : `${more.length} ${more.length === 1 ? "song" : "songs"} in ${whose} top 50`}
          </h2>
          <ol className="rank-rows">{more.map((song) => <RankRow key={song.id} item={song} href={href("track", song.id)} />)}</ol>
        </section>
      )}

      {friends.length > 0 && (
        <section className="page-part" aria-labelledby="friends-title">
          <h2 id="friends-title" className="page-subtitle">On your friends’ lists</h2>
          <ul className="friend-ranks">
            {friends.map((one) => <li key={one.userId}><Link href={statsDetailHref(type, id, range, one.userId)}><b>{one.rank}</b><span dir="auto" translate="no">{one.displayName}</span></Link></li>)}
          </ul>
        </section>
      )}
    </article>
  );
}

async function LargePicture({ type, id }: { type: StatsItemType; id: string }) {
  const large = await askSpotify(type, id).catch(() => null);
  return large?.imageUrl ? <Image className="cover" src={large.imageUrl} alt="" width={640} height={640} sizes="(min-width: 768px) 640px, 62vw" /> : null;
}
