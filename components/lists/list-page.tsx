import "./lists.css";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { MoreRows, RankRow } from "@/components/bands/rank-row";
import { SpotifyCredit } from "@/components/spotify-logo";
import { EmptyBands } from "@/components/ui/empty-bands";
import { Notice } from "@/components/ui/notice";
import { getTopTracks } from "@/lib/spotify/api";
import { SPOTIFY_MESSAGES, SpotifyAPIError } from "@/lib/spotify/errors";
import { parseTimeRange } from "@/lib/spotify/time-range";
import { day } from "@/lib/stats/bands";
import { fetchChangedList, fetchSavedList, type ListItem } from "@/lib/stats/lists";
import { statsDetailHref, type StatsItemType } from "@/lib/stats/navigation";
import { dayWithYear, fetchNumberOnes, reignsOf } from "@/lib/stats/number-ones";
import { createClient } from "@/lib/supabase/server";
import { ListHeading, PeriodTabs } from "./list-heading";
import { NumberOne } from "./number-one";
import { NumberOnes } from "./number-ones";

const WORDS = { artist: "artists", track: "songs", album: "albums" };
/** How long a page waits for Spotify before it shows the latest saved list instead. */
const PATIENCE = 5000;

export type ListParams = Promise<{ time_range?: string }>;

/** What Spotify answers, or the sentence that says why it did not. */
export async function askSpotify<T>(question: Promise<T>): Promise<{ answer: T } | { problem: string }> {
  const tired = new Promise<never>((_, reject) => setTimeout(() => reject(new SpotifyAPIError("down", 0)), PATIENCE));
  return Promise.race([question, tired]).then((answer) => ({ answer }), (error: unknown) => {
    if (error instanceof SpotifyAPIError && error.problem === "reconnect") redirect("/?error=session_ended");
    console.error("[lists] Could not get the list:", error);
    return { problem: SPOTIFY_MESSAGES[error instanceof SpotifyAPIError ? error.problem : "other"] };
  });
}

/** The page of one kind: what has been number one through the last year, then the list with number one large. */
export async function ListPage({ kind, searchParams }: { kind: StatsItemType; searchParams: ListParams }) {
  const range = parseTimeRange((await searchParams).time_range, "short_term"), path = `/dashboard/${kind}s`, now = new Date();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");
  const [live, firsts] = await Promise.all([
    askSpotify(Promise.all([fetchChangedList(kind, range), kind === "artist" ? [] : getTopTracks(range)])),
    fetchNumberOnes(supabase, user.id, kind, range).catch((error: unknown) => { console.error("[lists] Could not get the number ones:", error); return []; }),
  ]);
  const href = (item: ListItem) => statsDetailHref(kind, item.id, range);
  // The strip needs two dates to have a length. Where it stands, the logo stands on its line.
  const strip = firsts.length > 1;
  const top = (
    <>
      <ListHeading title={`Your ${WORDS[kind]}`}><PeriodTabs path={path} range={range} />{!strip && <SpotifyCredit />}</ListHeading>
      {strip && <NumberOnes kind={kind} reigns={reignsOf(firsts)} range={range} now={now} />}
    </>
  );

  if ("problem" in live) {
    const saved = await fetchSavedList(kind, range).catch((error: unknown) => { console.error("[lists] Could not get the saved list:", error); return null; });
    const again = <a href={`${path}?time_range=${range}`} className="band-button band-button-start">Try again</a>;
    return (
      <div className="bleed list-page">
        {top}
        <Notice action={again}>{live.problem}{saved?.items.length ? ` This is your list from ${dayWithYear(saved.savedAt, now)}.` : ""}</Notice>
        {saved?.items.length ? <Places items={saved.items} href={href} /> : null}
      </div>
    );
  }

  const [{ items, comparedWith }, tracks] = live.answer, first = items[0];
  if (!first) return (
    <div className="bleed list-page">
      {top}
      <EmptyBands action={<a href="https://open.spotify.com" target="_blank" rel="noreferrer" className="band-button">Open Spotify</a>}>Spotify has no top {WORDS[kind]} for you yet</EmptyBands>
    </div>
  );
  const songs = new Map<string, number>();
  for (const track of tracks) songs.set(track.albumId, (songs.get(track.albumId) ?? 0) + 1);
  return (
    <div className="bleed list-page">
      {top}
      <Places
        items={items} href={href} since={comparedWith ? day(comparedWith) : undefined}
        imageUrl={tracks.find((track) => (kind === "album" ? track.albumId : track.id) === first.id)?.largeImageUrl}
        note={kind === "album" ? ({ id }) => (songs.get(id) === 1 ? "1\u00a0song" : `${songs.get(id)}\u00a0songs`) : undefined}
      />
    </div>
  );
}

/** Number one large, and the rest beside it on a computer or below it on a phone. */
function Places({ items, href, since, note, imageUrl }: { items: ListItem[]; href: (item: ListItem) => string; since?: string; note?: (item: ListItem) => ReactNode; imageUrl?: string | null }) {
  const [first, ...rows] = items.slice(0, 20), more = items.slice(20);
  const row = (item: ListItem) => <RankRow key={item.id} item={item} href={href(item)} since={since} note={note?.(item)} />;
  return (
    <section className="places" aria-label="The list">
      <NumberOne item={first} href={href(first)} since={since} note={note?.(first)} imageUrl={imageUrl} />
      <div>
        <ol className="rank-rows" start={2}>{rows.map(row)}</ol>
        {more.length > 0 && <MoreRows label={`Show 21 to ${items.length}`}><ol className="rank-rows" start={21}>{more.map(row)}</ol></MoreRows>}
      </div>
    </section>
  );
}
