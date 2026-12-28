import "./lists.css";
import { redirect } from "next/navigation";
import type { CSSProperties } from "react";
import { MoreRows, RankRow } from "@/components/bands/rank-row";
import { PageHeading } from "@/components/page-heading";
import { SpotifyCredit } from "@/components/spotify-logo";
import { EmptyBands } from "@/components/ui/empty-bands";
import { CalmNotice, Notice } from "@/components/ui/notice";
import { getTopTracks } from "@/lib/spotify/api";
import { SpotifyAPIError, whyMissing } from "@/lib/spotify/errors";
import { parseTimeRange } from "@/lib/spotify/time-range";
import { dayThen } from "@/lib/stats/bands";
import { fetchChangedList, fetchLastSaved, type ListItem } from "@/lib/stats/lists";
import { statsDetailHref, type StatsItemType } from "@/lib/stats/navigation";
import { beforeToday } from "@/lib/stats/history";
import { dayWithYear, fetchNumberOnes, fetchSavedNames, reignsOf, showsAYear, stripOf, underNewestIds, withNewestNames, yearsOf } from "@/lib/stats/number-ones";
import { alone } from "@/lib/stats/timeline";
import { createClient } from "@/lib/supabase/server";
import { NumberOne } from "./number-one";
import { NumberOnes } from "./number-ones";
import { PeriodTabs } from "./period-tabs";

const WORDS = { artist: "artists", track: "songs", album: "albums" };
/** How long a page waits for Spotify before it shows the latest saved list instead. */
const PATIENCE = 5000;

export type ListParams = Promise<{ time_range?: string }>;

/** What Spotify answers, with what our own lists add to it, or the sentence that says why not. */
export async function askSpotify<T>(question: Promise<T>): Promise<{ answer: T } | { problem: string }> {
  const tired = new Promise<never>((_, reject) => setTimeout(() => reject(new SpotifyAPIError("down", 0)), PATIENCE));
  return Promise.race([question, tired]).then((answer) => ({ answer }), (error: unknown) => {
    if (error instanceof SpotifyAPIError && error.problem === "reconnect") redirect("/?error=session_ended");
    console.error("[lists] Could not get the list:", error);
    return { problem: whyMissing(error) };
  });
}

/** The page of one kind: what has been number one through the last year, then the list with number one large. */
export async function ListPage({ kind, searchParams }: { kind: StatsItemType; searchParams: ListParams }) {
  const range = parseTimeRange((await searchParams).time_range, "short_term"), path = `/dashboard/${kind}s`, now = new Date();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");
  const [live, saved] = await Promise.all([
    askSpotify(Promise.all([fetchChangedList(kind, range), kind === "artist" ? [] : getTopTracks(range)])),
    fetchNumberOnes(supabase, user.id, kind, range).catch((error: unknown) => { console.error("[lists] Could not get the number ones:", error); return []; }),
  ]);
  const href = (item: ListItem) => statsDetailHref(kind, item.id, range);
  // Today's list is on Spotify before we have saved it, so the strip ends with the same number one as the page
  const today = "answer" in live ? live.answer[0].items : [];
  const firsts = await underNewestIds(supabase, user.id, kind, range, today.length ? [...beforeToday(saved, now.toISOString()), { name: today[0].name, ...alone(kind, today)[0], at: now.toISOString() }] : saved);
  // The strip needs two dates to have a length
  const reigns = reignsOf(firsts, now), parts = firsts.length > 1 ? stripOf(reigns, now) : [], strip = showsAYear(parts);
  const last = "problem" in live ? await fetchLastSaved(supabase, user.id, kind, range) : null;
  // Whoever is on the list has its name there, and only the others are looked up
  const known = "answer" in live ? live.answer[0].items : last?.items ?? [], listed = new Set(known.map(({ id }) => id));
  const names = strip ? [...known, ...await fetchSavedNames(supabase, user.id, kind, [...new Set(parts.map(({ id }) => id))].filter((id) => !listed.has(id)))] : [];
  const past = range === "long_term" ? yearsOf(firsts, now) : [];
  const years = past.length > 1 && (
    <section className="page-part" aria-labelledby="years-title">
      <h2 id="years-title" className="page-subtitle">Number one each December</h2>
      <ol className="rank-rows years">
        {past.map(({ year, id, name, by, imageUrl }) => <RankRow key={year} item={{ id, name, by, imageUrl: imageUrl ?? null, rank: year, previousRank: null, movement: null }} href={statsDetailHref(kind, id, range)} />)}
      </ol>
    </section>
  );
  const again = `${path}?time_range=${range}`;
  const top = (
    <>
      <PageHeading title={`Your ${WORDS[kind]}`} tabs={<><PeriodTabs path={path} range={range} /><SpotifyCredit /></>} />
      {"problem" in live && last && <CalmNotice problem={live.problem} href={again}>This is your list from {dayWithYear(last.at, now)}.</CalmNotice>}
      {strip && <NumberOnes kind={kind} reigns={withNewestNames(reigns, names)} range={range} now={now} />}
    </>
  );

  if ("problem" in live) return (
    <div className="bleed list-page">
      {top}
      {last ? <Places items={last.items} href={href} /> : <Notice action={<a href={again} className="band-button band-button-start">Try again</a>}>{live.problem}</Notice>}
      {years}
    </div>
  );

  const [{ items, comparedWith }, tracks] = live.answer, first = items[0];
  if (!first) return (
    <div className="bleed list-page">
      {top}
      <EmptyBands action={<a href="https://open.spotify.com" target="_blank" rel="noreferrer" className="band-button">Open Spotify</a>}>Spotify has no top {WORDS[kind]} for you yet</EmptyBands>
    </div>
  );
  return (
    <div className="bleed list-page">
      {top}
      <Places
        items={items} href={href} since={comparedWith ? dayThen(comparedWith) : undefined}
        imageUrl={tracks.find((track) => (kind === "album" ? track.albumId : track.id) === first.id)?.largeImageUrl}
      />
      {years}
    </div>
  );
}

/** Number one large, and the rest beside it on a computer or below it on a phone. A short list has larger rows, which share the height of number one. */
function Places({ items, href, since, imageUrl }: { items: ListItem[]; href: (item: ListItem) => string; since?: string; imageUrl?: string | null }) {
  const [first, ...rows] = items.slice(0, 20), more = items.slice(20), few = rows.length < 7;
  const row = (item: ListItem) => <RankRow key={item.id} item={item} href={href(item)} since={since} large={few} />;
  return (
    <section className="places" aria-label="The list" data-few={few || undefined} style={{ "--rows": rows.length } as CSSProperties}>
      <NumberOne item={first} href={href(first)} since={since} alone={!rows.length} imageUrl={imageUrl} />
      {rows.length > 0 && (
        <div>
          <ol className="rank-rows" start={2}>{rows.map(row)}</ol>
          {more.length > 0 && <MoreRows label={`Show 21 to ${items.length}`}><ol className="rank-rows" start={21}>{more.map(row)}</ol></MoreRows>}
        </div>
      )}
    </section>
  );
}
