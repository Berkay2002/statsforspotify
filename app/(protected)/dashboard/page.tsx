import { redirect } from "next/navigation";
import { AutoSnapshotTrigger } from "@/components/auto-snapshot-trigger";
import { BandPicture } from "@/components/bands/band-picture";
import { RankRow } from "@/components/bands/rank-row";
import { SinceView } from "@/components/bands/since-view";
import { FollowOne } from "@/components/dashboard/follow-one";
import { PageHeading, TabLinks } from "@/components/page-heading";
import { SpotifyCredit } from "@/components/spotify-logo";
import { EmptyBands } from "@/components/ui/empty-bands";
import { Notice } from "@/components/ui/notice";
import { SPOTIFY_MESSAGES, SpotifyAPIError } from "@/lib/spotify/errors";
import { parseTimeRange } from "@/lib/spotify/time-range";
import type { TimeRange } from "@/lib/spotify/types";
import { day, headlineOf } from "@/lib/stats/bands";
import { movementParts } from "@/lib/stats/changes";
import { fetchChangedList, type ChangedList, type ListItem } from "@/lib/stats/lists";
import { statsDetailHref } from "@/lib/stats/navigation";
import { fetchTimeline, type Timeline } from "@/lib/stats/timeline";
import { createClient } from "@/lib/supabase/server";

type Kind = "artist" | "track";
const PERIODS: { value: TimeRange; short: string; long: string }[] = [
  { value: "short_term", short: "4 weeks", long: "About 4 weeks" },
  { value: "medium_term", short: "6 months", long: "About 6 months" },
  { value: "long_term", short: "Year", long: "About a year" },
];
const WORDS = { artist: "artists", track: "songs" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ type?: string; time_range?: string }> }) {
  const params = await searchParams;
  const kind: Kind = params.type === "track" ? "track" : "artist";
  const range = parseTimeRange(params.time_range, "short_term");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const answer = await fetchChangedList(kind, range).catch((error: unknown) => {
    if (error instanceof SpotifyAPIError && error.problem === "reconnect") redirect("/?error=session_ended");
    console.error("[dashboard] Could not get the list:", error);
    return SPOTIFY_MESSAGES[error instanceof SpotifyAPIError ? error.problem : "other"];
  });
  const list = typeof answer === "string" ? null : answer;
  const top = list?.items.slice(0, 10) ?? [], main = list && (headlineOf(list).id ?? top[0]?.id);
  const timeline = await fetchTimeline(supabase, user.id, kind, range, top.map(({ id }) => id)).catch((error: unknown) => {
    console.error("[dashboard] Could not get the saved lists:", error);
    return { dates: [], items: [] } satisfies Timeline;
  });

  const url = (next: { type?: Kind; time_range?: TimeRange }) => `/dashboard?${new URLSearchParams({ type: kind, time_range: range, ...next })}`;
  const tabs = (
    <>
      <TabLinks label="List" tabs={(["artist", "track"] as const).map((type) => ({ href: url({ type }), title: type === "artist" ? "Artists" : "Songs", current: type === kind }))} />
      <TabLinks label="Period" tabs={PERIODS.map((period) => ({ href: url({ time_range: period.value }), title: period.short, spoken: period.long, current: period.value === range }))} />
    </>
  );
  const href = (item: { id: string }) => statsDetailHref(kind, item.id, range);
  // The headline's own band first, then by rank
  const follow = timeline.dates.length < 2 ? [] : top.toSorted((a, b) => +(b.id === main) - +(a.id === main)).flatMap((item) => {
    const saved = timeline.items.find(({ id }) => id === item.id);
    return saved ? [{ id: item.id, name: item.name, imageUrl: item.imageUrl, href: href(item), points: timeline.dates.map((at, i) => ({ at, rank: saved.ranks[i] })) }] : [];
  });

  return (
    <div className="bleed">
      <AutoSnapshotTrigger />
      {!list ? (
        <>
          <PageHeading title="Today’s list is missing" tabs={tabs} />
          <Notice action={<a href={url({})} className="band-button band-button-start">Try again</a>}>{answer as string} Everything saved before today is still here.</Notice>
        </>
      ) : !list.items.length ? (
        <>
          <PageHeading title={`Spotify has no top ${WORDS[kind]} for you yet`} tabs={tabs}><p>Try another period, or play some music there and come back. Your first list is saved the first morning there is one.</p></PageHeading>
          <EmptyBands action={<a href="https://open.spotify.com" target="_blank" rel="noreferrer" className="band-button">Open Spotify</a>}>Your number 1 goes here</EmptyBands>
        </>
      ) : (
        <>
          <TopTen list={list} href={href} tabs={tabs} main={main!} />
          {follow.length > 0 && (
            <section className="page-part" aria-labelledby="follow-title">
              <h2 id="follow-title" className="page-subtitle">One {kind === "artist" ? "artist" : "song"}, every saved list</h2>
              <FollowOne key={url({})} items={follow} more={kind === "artist" ? "All about this artist" : "All about this song"} />
            </section>
          )}
          <Rest items={list.items.slice(10)} href={href} />
        </>
      )}
    </div>
  );
}

const names = (items: { name: string }[]) => new Intl.ListFormat("en-GB").format(items.map(({ name }) => name));

/** "12 up, 9 down, 3 new", without those that are none. */
function tally({ items, left }: ChangedList) {
  const count = (movement: ListItem["movement"]) => items.filter((item) => item.movement === movement).length;
  const parts = ([[count("up"), "up"], [count("down"), "down"], [count("new"), "new"], [count("back"), "back"], [left.length, "left"]] as const).filter(([number]) => number).map(([number, word]) => `${number} ${word}`);
  return parts.length ? parts.join(", ") : "nobody has moved";
}

function TopTen({ list, href, tabs, main }: { list: ChangedList; href: (item: { id: string }) => string; tabs: React.ReactNode; main: string }) {
  const { items, left, comparedWith } = list;
  const bands = items.slice(0, 10).map((item) => ({
    id: item.id, name: item.name, by: item.by, imageUrl: item.imageUrl, explicit: item.explicit, spotifyUrl: item.spotifyUrl, href: href(item),
    places: comparedWith ? [item.previousRank ?? undefined, item.rank] : [item.rank],
    move: item.movement && item.movement !== "same" ? movementParts(item.rank, item.previousRank, item.movement) : undefined,
  }));
  if (!comparedWith) return (
    <>
      <PageHeading title="This is where your history starts" tabs={tabs}><p>Your first lists were saved today. A new one is saved every morning by itself. Come back tomorrow, and you see what moved.</p></PageHeading>
      <div className="since"><SpotifyCredit /><BandPicture eager items={bands} followed={main} dates={[{ key: "now", label: `Today, ${day(new Date())}` }]} /></div>
    </>
  );
  // Those that were in the top ten last time still leave the picture at its left edge.
  const down = items.slice(10).filter(({ previousRank }) => previousRank && previousRank <= 10), out = left.filter(({ previousRank }) => previousRank <= 10);
  const gone = [...down.map((item) => ({ ...item, places: [item.previousRank, null] })), ...out.map((item) => ({ ...item, places: [item.previousRank, undefined] }))]
    .map(({ id, name, imageUrl, places }) => ({ id, name, imageUrl, places }));
  return (
    <>
      <PageHeading title={headlineOf(list).text} tabs={tabs}><p>Since {day(comparedWith)}: {tally(list)}</p></PageHeading>
      <div className="since"><SpotifyCredit /><SinceView eager followed={main} then={day(comparedWith)} now="Today" items={[...bands, ...gone]} /></div>
      {gone.length > 0 && (
        <p className="page-note">
          {down.length > 0 && <>Now further down: {names(down.map(({ name, rank }) => ({ name: `${name} at ${rank}` })))}. </>}
          {out.length > 0 && <>Off the list: {names(out)}.</>}
        </p>
      )}
    </>
  );
}

function Rest({ items, href }: { items: ListItem[]; href: (item: { id: string }) => string }) {
  if (!items.length) return null;
  const rows = (some: ListItem[]) => <ol className="rank-rows" start={some[0].rank}>{some.map((item) => <RankRow key={item.id} item={item} href={href(item)} />)}</ol>;
  return (
    <section className="page-part" aria-labelledby="rest-title">
      <h2 id="rest-title" className="page-subtitle">Number 11 and on</h2>
      {rows(items.slice(0, 10))}
      {items.length > 10 && <details className="more-rows"><summary className="cut">Show 21 to {items.at(-1)!.rank}</summary>{rows(items.slice(10))}</details>}
    </section>
  );
}
