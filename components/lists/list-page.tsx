import "./lists.css";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { MoreRows, RankRow } from "@/components/bands/rank-row";
import { PageHeading, TabLinks } from "@/components/page-heading";
import { SpotifyCredit } from "@/components/spotify-logo";
import { EmptyBands } from "@/components/ui/empty-bands";
import { Notice } from "@/components/ui/notice";
import { getTopTracks } from "@/lib/spotify/api";
import { SPOTIFY_MESSAGES, SpotifyAPIError } from "@/lib/spotify/errors";
import { parseTimeRange, PERIODS } from "@/lib/spotify/time-range";
import type { RankedTrack, TimeRange } from "@/lib/spotify/types";
import { fetchChangedList, fetchSavedList, type ListItem } from "@/lib/stats/lists";
import { inkMoves } from "@/lib/stats/moves";
import { statsDetailHref, type StatsItemType } from "@/lib/stats/navigation";
import { dayWithYear, fetchNumberOnes, numberOneText, reignsOf } from "@/lib/stats/number-ones";
import { createClient } from "@/lib/supabase/server";
import { NumberOne } from "./number-one";
import { inkReigns, NumberOnes } from "./number-ones";

const WORDS = { artist: "artists", track: "songs", album: "albums" };
/** How long a page waits for Spotify before it shows the latest saved list instead. */
const PATIENCE = 5000;

export type ListParams = Promise<{ time_range?: string }>;

/** The period on the left, and whose ranks these are on the right. For a page whose address only has the period. */
export function PeriodTabs({ path, range }: { path: string; range: TimeRange }) {
  return (
    <>
      <TabLinks label="Period" tabs={PERIODS.map(({ value, short, long }) => ({ href: `${path}?time_range=${value}`, title: short, spoken: long, current: value === range }))} />
      <SpotifyCredit />
    </>
  );
}

/** What Spotify answers, or the sentence that says why it did not. */
export async function askSpotify<T>(question: Promise<T>): Promise<{ answer: T } | { problem: string }> {
  const tired = new Promise<never>((_, reject) => setTimeout(() => reject(new SpotifyAPIError("down", 0)), PATIENCE));
  return Promise.race([question, tired]).then((answer) => ({ answer }), (error: unknown) => {
    if (error instanceof SpotifyAPIError && error.problem === "reconnect") redirect("/?error=session_ended");
    console.error("[lists] Could not get the list:", error);
    return { problem: SPOTIFY_MESSAGES[error instanceof SpotifyAPIError ? error.problem : "other"] };
  });
}

/** The page of one kind: its news, on the artists page everyone who has been number one, then the list as large figures. */
export async function ListPage({ kind, searchParams }: { kind: StatsItemType; searchParams: ListParams }) {
  const range = parseTimeRange((await searchParams).time_range, "short_term"), path = `/dashboard/${kind}s`, now = new Date();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");
  const [live, firsts] = await Promise.all([
    askSpotify(Promise.all([fetchChangedList(kind, range), kind === "artist" ? [] : getTopTracks(range)])),
    kind === "artist" ? fetchNumberOnes(supabase, user.id, range).catch((error: unknown) => { console.error("[lists] Could not get the number ones:", error); return []; }) : [],
  ]);
  const tabs = <PeriodTabs path={path} range={range} />, reigns = reignsOf(firsts), href = (item: ListItem) => statsDetailHref(kind, item.id, range);

  if ("problem" in live) {
    const saved = await fetchSavedList(kind, range).catch((error: unknown) => { console.error("[lists] Could not get the saved list:", error); return null; });
    const again = <a href={`${path}?time_range=${range}`} className="band-button band-button-start">Try again</a>;
    if (!saved?.items.length) return <div className="bleed"><PageHeading title="Today’s list is missing" tabs={tabs} /><Notice action={again}>{live.problem}</Notice></div>;
    const date = dayWithYear(saved.savedAt, now);
    return (
      <div className="bleed">
        <PageHeading title={`${saved.items[0].name} was number\u00a01 on ${date.replaceAll(" ", "\u00a0")}`} tabs={tabs} />
        <Notice action={again}>{live.problem}</Notice>
        <Places items={saved.items} href={href} />
      </div>
    );
  }

  const [{ items }, tracks] = live.answer, first = items[0];
  if (!first) return (
    <div className="bleed">
      <PageHeading title={`Spotify has no top ${WORDS[kind]} for you yet`} tabs={tabs} />
      <EmptyBands action={<a href="https://open.spotify.com" target="_blank" rel="noreferrer" className="band-button">Open Spotify</a>}>Your number 1 goes here</EmptyBands>
    </div>
  );
  // The strip needs two dates to have a length
  const strip = firsts.length > 1 ? inkReigns(reigns, now) : undefined;
  const songs = new Map<string, number>();
  for (const track of tracks) songs.set(track.albumId, (songs.get(track.albumId) ?? 0) + 1);
  return (
    <div className="bleed">
      <PageHeading title={kind === "artist" ? numberOneText(first.name, first.id, reigns, now) : headline(kind, first, tracks, songs)} tabs={tabs} />
      {strip && <NumberOnes reigns={reigns} inks={strip} range={range} now={now} />}
      <Places
        items={items} href={href} taken={strip}
        imageUrl={tracks.find((track) => (kind === "album" ? track.albumId : track.id) === first.id)?.largeImageUrl}
        note={kind === "album" ? ({ id }) => (songs.get(id) === 1 ? "1\u00a0song" : `${songs.get(id)}\u00a0songs`) : undefined}
      />
    </div>
  );
}

/** A name and a number: whose songs, or which album, there are most of. */
function headline(kind: "track" | "album", first: ListItem, tracks: RankedTrack[], songs: Map<string, number>): string {
  if (kind === "album") return songs.get(first.id)! > 1 ? `${songs.get(first.id)} of your top ${tracks.length} songs are on ${first.name}` : `${first.name} is your number\u00a01 album`;
  const by = new Map<string, number>();
  for (const name of tracks.flatMap(({ artistNames }) => artistNames)) by.set(name, (by.get(name) ?? 0) + 1);
  const [name, count] = [...by].reduce((most, one) => (one[1] > most[1] ? one : most));
  return count > 1 ? `${name} is on ${count} of your top ${tracks.length} songs` : `${first.name} is your number\u00a01 song`;
}

/** Number one large, and the rest beside it on a computer or below it on a phone. */
function Places({ items, href, taken, note, imageUrl }: { items: ListItem[]; href: (item: ListItem) => string; taken?: ReadonlyMap<string, number>; note?: (item: ListItem) => ReactNode; imageUrl?: string | null }) {
  const [first, ...rows] = items.slice(0, 20), more = items.slice(20), inks = inkMoves(rows, taken);
  const row = (item: ListItem) => <RankRow key={item.id} item={item} href={href(item)} ink={inks.get(item.id)} note={note?.(item)} />;
  return (
    <section className="places" aria-label="The list">
      <NumberOne item={first} href={href(first)} note={note?.(first)} imageUrl={imageUrl} />
      <div>
        <ol className="rank-rows" start={2}>{rows.map(row)}</ol>
        {more.length > 0 && <MoreRows label={`Show 21 to ${items.length}`}><ol className="rank-rows" start={21}>{more.map(row)}</ol></MoreRows>}
      </div>
    </section>
  );
}
