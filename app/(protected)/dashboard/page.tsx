import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AutoSnapshotTrigger } from "@/components/auto-snapshot-trigger";
import { MoreRows, RankRow } from "@/components/bands/rank-row";
import { OverviewLoading } from "@/components/dashboard/overview-loading";
import { TopTen } from "@/components/dashboard/top-ten";
import { NewsHeading, TabLinks } from "@/components/page-heading";
import { SpotifyCredit } from "@/components/spotify-logo";
import { EmptyBands } from "@/components/ui/empty-bands";
import { CalmNotice, Notice } from "@/components/ui/notice";
import { APP_NAME } from "@/lib/constants";
import { SpotifyAPIError, whyMissing } from "@/lib/spotify/errors";
import { parseTimeRange, PERIODS } from "@/lib/spotify/time-range";
import type { TimeRange } from "@/lib/spotify/types";
import { day, dayThen, headlineOf } from "@/lib/stats/bands";
import { movementParts } from "@/lib/stats/changes";
import { withToday } from "@/lib/stats/history";
import { fetchChangedList, fetchLastSaved, type ChangedList, type ListItem } from "@/lib/stats/lists";
import { statsDetailHref } from "@/lib/stats/navigation";
import { alone, fetchTimeline, type Known, type Timeline } from "@/lib/stats/timeline";
import { createClient } from "@/lib/supabase/server";

type Kind = "artist" | "track";
const WORDS = { artist: "artists", track: "songs" };

export const metadata: Metadata = { title: `Overview, ${APP_NAME}` };

type Props = { searchParams: Promise<{ type?: string; time_range?: string }> };

// Not a loading.tsx, which would also stand before every page below this address
export default function DashboardPage(props: Props) {
  return <Suspense fallback={<OverviewLoading />}><Overview {...props} /></Suspense>;
}

async function Overview({ searchParams }: Props) {
  const params = await searchParams;
  const kind: Kind = params.type === "track" ? "track" : "artist";
  const range = parseTimeRange(params.time_range, "short_term");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const timelineOf = (names: Known[]) => fetchTimeline(supabase, user.id, kind, range, names).catch((error: unknown) => {
    console.error("[dashboard] Could not get the saved lists:", error);
    return { dates: [], items: [] } satisfies Timeline;
  });
  const answer = await fetchChangedList(kind, range, timelineOf).catch((error: unknown) => {
    if (error instanceof SpotifyAPIError && error.problem === "reconnect") redirect("/?error=session_ended");
    console.error("[dashboard] Could not get the list:", error);
    return whyMissing(error);
  });
  const missing = typeof answer === "string" ? answer : null;
  // Without Spotify the last saved list is still better than nothing
  const saved = missing ? await fetchLastSaved(supabase, user.id, kind, range) : null;
  const list = typeof answer === "string" ? saved : answer;
  const href = (item: { id: string }) => statsDetailHref(kind, item.id, range);
  const today = saved ? `Saved ${day(saved.at)}` : list?.comparedWith ? "Today" : `Today, ${day(new Date())}`;
  const shown = list?.items.length ? picture(list, href, today) : null;
  // Whoever has a row today can be followed
  const rankOf = new Map(shown?.items.filter(({ places }) => places.at(-1) !== undefined).map(({ id, places }) => [id, places.at(-1) ?? null]));
  const timeline = await (typeof answer !== "string" ? answer.drawn! : timelineOf(alone(kind, list?.items ?? []).filter(({ id }) => rankOf.has(id))));
  const histories = Object.fromEntries(timeline.items.map(({ id, ranks }) => {
    const points = timeline.dates.map((at, i) => ({ at, rank: ranks[i] }));
    return [id, saved ? points : withToday(points, rankOf.get(id)!)];
  }));

  const url = (next: { type?: Kind; time_range?: TimeRange }) => `/dashboard?${new URLSearchParams({ type: kind, time_range: range, ...next })}`;
  const tabs = (
    <>
      <TabLinks label="List" tabs={(["artist", "track"] as const).map((type) => ({ href: url({ type }), title: type === "artist" ? "Artists" : "Songs", current: type === kind }))} />
      <TabLinks label="Period" tabs={PERIODS.map((period) => ({ href: url({ time_range: period.value }), title: period.short, spoken: period.long, current: period.value === range }))} />
    </>
  );
  const news = missing || !list?.comparedWith ? null : headlineOf(list);
  const title = missing ? "Today’s list is missing"
    : !list?.items.length ? `Spotify has no top ${WORDS[kind]} for you yet`
    : news?.text || "This is where your history starts";
  // Whoever is below the ten has no picture in the bands, so it stands with the news
  const about = news && list?.items.find(({ id, rank }) => id === news.id && rank > 10);

  return (
    <div className="bleed">
      <AutoSnapshotTrigger />
      {/* Below a title stands only why something is missing */}
      <NewsHeading title={title} tabs={tabs} about={about ? { ...about, href: href(about) } : undefined}>{missing && saved && <CalmNotice problem={missing} href={url({})} />}</NewsHeading>
      {!list ? <Notice action={<a href={url({})} className="band-button band-button-start">Try again</a>}>{missing}</Notice>
        : !shown ? <EmptyBands action={<a href="https://open.spotify.com" target="_blank" rel="noreferrer" className="band-button">Open Spotify</a>}>Your number 1 goes here</EmptyBands>
        : (
          <>
            <TopTen key={url({})} {...shown} histories={histories} credit={<SpotifyCredit />} />
            <Rest items={list.items.slice(10)} href={href} since={list.comparedWith ? dayThen(list.comparedWith) : undefined} />
          </>
        )}
    </div>
  );
}

/** The top ten then and now, and those who were in it last time with where they are today. */
function picture(list: ChangedList, href: (item: { id: string }) => string, today: string) {
  const { items, left, comparedWith } = list, top = items.slice(0, 10), main = headlineOf(list).id;
  const bands = top.map((item) => ({
    id: item.id, name: item.name, by: item.by, imageUrl: item.imageUrl, explicit: item.explicit, href: href(item),
    places: comparedWith ? [item.previousRank ?? undefined, item.rank] : [item.rank],
    move: item.movement && item.movement !== "same" ? movementParts(item.rank, item.previousRank, item.movement) : undefined,
  }));
  const gone = [
    ...items.slice(10).map((item) => ({ ...item, move: movementParts(item.rank, item.previousRank, "down") })),
    ...left.map((item) => ({ ...item, rank: null, move: { short: "Out", rest: `, was number ${item.previousRank}` } })),
  ].filter(({ previousRank }) => comparedWith && previousRank && previousRank <= 10)
    .map(({ id, name, imageUrl, move, previousRank, rank }) => ({ id, name, imageUrl, move, href: href({ id }), places: [previousRank, rank] }));
  return {
    main: top.some(({ id }) => id === main) ? main : top[0].id,
    items: [...bands, ...gone],
    dates: [...(comparedWith ? [{ key: "then", label: dayThen(comparedWith) }] : []), { key: "now", label: today }],
  };
}

function Rest({ items, href, since }: { items: ListItem[]; href: (item: { id: string }) => string; since?: string }) {
  if (!items.length) return null;
  const rows = (some: ListItem[]) => <ol className="rank-rows" start={some[0].rank}>{some.map((item) => <RankRow key={item.id} item={item} href={href(item)} since={since} />)}</ol>;
  return (
    <section className="page-part" aria-labelledby="rest-title">
      <h2 id="rest-title" className="page-subtitle">Number 11 and on</h2>
      {rows(items.slice(0, 10))}
      {items.length > 10 && <MoreRows label={`Show 21 to ${items.at(-1)!.rank}`}>{rows(items.slice(10))}</MoreRows>}
    </section>
  );
}
