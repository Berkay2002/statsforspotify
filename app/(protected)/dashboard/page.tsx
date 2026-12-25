import type { CSSProperties } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AutoSnapshotTrigger } from "@/components/auto-snapshot-trigger";
import { BandPicture, Explicit, SpotifyIcon } from "@/components/bands/band-picture";
import { Cover } from "@/components/bands/cover";
import { Reel } from "@/components/bands/reel";
import { SinceView } from "@/components/bands/since-view";
import { ListTabs } from "@/components/dashboard/list-tabs";
import { BandGlyph, MoveRow, type Move, type Shape } from "@/components/dashboard/move-row";
import { SpotifyLogo } from "@/components/spotify-stats-logo";
import { parseTimeRange } from "@/lib/spotify/time-range";
import type { TimeRange } from "@/lib/spotify/types";
import { SpotifyAPIError } from "@/lib/spotify/errors";
import { assignInks, day, headlineOf, INKS, lifeOf, storyOf, widthOf } from "@/lib/stats/bands";
import { movementParts, movementText } from "@/lib/stats/changes";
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

/** One ink for each artist or song, the same in every picture on the page. */
function mixInks(list: ChangedList | null, timeline: Timeline) {
  const places = new Map(timeline.items.map((item) => [item.id, [...item.ranks, null, null]]));
  const put = (id: string, at: number, rank: number | null) => {
    if (!rank || rank > 10) return;
    if (!places.has(id)) places.set(id, new Array(timeline.dates.length + 2).fill(null));
    places.get(id)![timeline.dates.length + at] = rank;
  };
  list?.items.forEach((item) => { put(item.id, 0, item.previousRank); put(item.id, 1, item.rank); });
  list?.left.forEach((item) => put(item.id, 0, item.previousRank));
  return assignInks([...places].map(([id, ranks]) => ({ id, places: ranks })));
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ type?: string; time_range?: string }> }) {
  const params = await searchParams;
  const kind: Kind = params.type === "track" ? "track" : "artist";
  const range = parseTimeRange(params.time_range, "short_term");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const [list, timeline] = await Promise.all([
    fetchChangedList(kind, range).catch((error: unknown) => {
      if (error instanceof SpotifyAPIError && error.problem === "reconnect") redirect("/?error=session_ended");
      console.error("[dashboard] Could not get the list:", error);
      return null;
    }),
    fetchTimeline(supabase, user.id, kind, range).catch((error: unknown) => {
      console.error("[dashboard] Could not get the saved lists:", error);
      return { dates: [], items: [] } satisfies Timeline;
    }),
  ]);

  const inks = mixInks(list, timeline);
  const url = (next: { type?: Kind; time_range?: TimeRange }) => `/dashboard?${new URLSearchParams({ type: kind, time_range: range, ...next })}`;
  return (
    <div className="dash">
      <AutoSnapshotTrigger />
      <div className="dash-bar">
        <ListTabs label="List" tabs={(["artist", "track"] as const).map((type) => ({ href: url({ type }), title: type === "artist" ? "Artists" : "Songs", current: type === kind }))} />
        <ListTabs label="Period" tabs={PERIODS.map((period) => ({ href: url({ time_range: period.value }), title: period.short, spoken: period.long, current: period.value === range }))} />
      </div>
      {!list ? <NoAnswer again={url({})} /> : !list.items.length ? <NothingYet kind={kind} /> : <List list={list} kind={kind} range={range} inks={inks} />}
      {timeline.dates.length > 2 && <History timeline={timeline} kind={kind} inks={inks} />}
    </div>
  );
}

function List({ list, kind, range, inks }: { list: ChangedList; kind: Kind; range: TimeRange; inks: Map<string, number> }) {
  const { items, left, comparedWith } = list;
  const top = items.slice(0, 10), rest = items.slice(10);
  const href = (item: { id: string }) => statsDetailHref(kind, item.id, range);
  const count = (movement: ListItem["movement"]) => items.filter((item) => item.movement === movement).length;
  const tally: { shape: Shape; number: number; word: string }[] = [
    { shape: "up", number: count("up"), word: "up" }, { shape: "down", number: count("down"), word: "down" },
    { shape: "new", number: count("new"), word: "new" }, { shape: "back", number: count("back"), word: "back" }, { shape: "left", number: left.length, word: "left" },
  ];
  const news = headlineOf(list), headline = comparedWith ? news.text : "This is where your history starts";
  // Those that were in the top ten last time and are further down now, or gone, still leave the picture at its left edge.
  const gone = [
    ...rest.filter((item) => item.previousRank && item.previousRank <= 10).map((item) => ({ ...item, places: [item.previousRank, null] })),
    ...left.filter((item) => item.previousRank <= 10).map((item) => ({ ...item, places: [item.previousRank, undefined] })),
  ].map(({ id, name, imageUrl, places }) => ({ id, name, imageUrl, places }));
  const bands = top.map((item) => {
    return {
      id: item.id, name: item.name, by: item.by, imageUrl: item.imageUrl, explicit: item.explicit, spotifyUrl: item.spotifyUrl, href: href(item),
      places: comparedWith ? [item.previousRank ?? undefined, item.rank] : [item.rank],
      note: item.movement && item.movement !== "same" ? movementParts(item.rank, item.previousRank, item.movement) : undefined,
    };
  });

  return (
    <>
      <section className="dash-head">
        <h1 className="dash-title" style={{ "--len": widthOf(headline) } as CSSProperties}>{headline}</h1>
        <div className="dash-facts">
          {comparedWith ? (
            <>
              <p>Compared with your list from {day(comparedWith)}</p>
              <ul className="tally">
                {tally.map(({ shape, number, word }) => <li key={shape} data-none={!number || undefined}><BandGlyph shape={shape} /><span><b>{number}</b> {word}</span></li>)}
              </ul>
            </>
          ) : <p>Your first lists were saved today. A new one is saved every morning by itself. Come back tomorrow, and you see what moved.</p>}
        </div>
      </section>
      {comparedWith
        ? <SinceView eager inks={inks} news={news.id} credit={<Credit />} then={day(comparedWith)} now="Today" items={[...bands, ...gone]} />
        : (
          <div className="band-stage since-view-stage first-visit">
            <p className="first-day" aria-hidden><span>{day(new Date()).split(" ")[0]}</span>{day(new Date()).split(" ")[1]}</p>
            <div className="since-view"><BandPicture eager inks={inks} covers="last" items={bands} dates={[{ key: "now", label: "Today" }]} /></div>
            <Credit />
          </div>
        )}
      {comparedWith && <Further inks={inks} list={list} kind={kind} href={href} />}
      {rest.length > 0 && (
        <section className="dash-part" aria-labelledby="rest-title">
          <h2 id="rest-title" className="dash-subtitle">Number 11 and on</h2>
          <Rows items={rest.slice(0, 10)} href={href} />
          {rest.length > 10 && <details className="more-rows"><summary className="cut">Show 21 to {items.length}</summary><Rows items={rest.slice(10)} href={href} /></details>}
        </section>
      )}
    </>
  );
}

function Credit() {
  return <p className="credit">Ranked by <a href="https://open.spotify.com" target="_blank" rel="noreferrer" aria-label="Spotify"><SpotifyLogo aria-hidden /></a></p>;
}

/** The big changes outside the top ten, each as a band whose beginning says what happened. */
function Further({ list, kind, href, inks }: { inks: Map<string, number>; list: ChangedList; kind: Kind; href: (item: { id: string }) => string }) {
  const rest = list.items.slice(10), size = (item: ListItem) => Math.abs(item.previousRank! - item.rank);
  const biggest = (movement: "up" | "down") => rest.filter((item) => item.movement === movement && size(item) >= 5).sort((a, b) => size(b) - size(a)).slice(0, 2);
  const moves: Move[] = [
    ...[...biggest("up"), ...biggest("down"), ...rest.filter((item) => item.movement === "back").slice(0, 3), ...rest.filter((item) => item.movement === "new").slice(0, 3)]
      .map((item) => ({ item, shape: item.movement!, text: movementParts(item.rank, item.previousRank, item.movement), ink: 0, href: href(item) })),
    ...list.left.slice(0, 3).map((item) => ({ item, shape: "left" as const, text: { short: "Left", rest: `, was ${item.previousRank}` }, ink: 0 })),
  ];
  if (!moves.length) return null;
  // Those that have been in the top ten keep their ink; the others take the next one that is free.
  moves.forEach((move, i) => {
    const above = moves[i - 1]?.ink ?? 0;
    move.ink = inks.get(move.item.id) ?? (above + 1) % INKS + 1;
    if (move.ink === above) move.ink = move.ink % INKS + 1;
  });
  return (
    <section className="dash-part" aria-labelledby="further-title">
      <h2 id="further-title" className="dash-subtitle">Further down the list</h2>
      <ul className="moves" aria-label={`${WORDS[kind]} that moved most`}>{moves.map((move) => <MoveRow key={move.item.id} {...move} />)}</ul>
    </section>
  );
}

function Rows({ items, href }: { items: ListItem[]; href: (item: { id: string }) => string }) {
  return (
    <ol className="rows" start={items[0]?.rank}>
      {items.map((item) => {
        const words = movementText(item.rank, item.previousRank, item.movement);
        return (
          <li key={item.id} className="row">
            <span className="row-rank" aria-hidden>{item.rank}</span>
            <a className="row-picture" href={item.spotifyUrl} target="_blank" rel="noreferrer" aria-label={`Open Spotify: ${item.name}`}><Cover src={item.imageUrl} sizes="56px" /><SpotifyIcon /></a>
            <Link href={href(item)} className="row-name">
              <span dir="auto" translate="no">{item.name}</span>
              {item.by && <span className="row-by" dir="auto">{item.explicit && <Explicit />} {item.by}</span>}
            </Link>
            {item.movement && (
              <span className="row-move" data-shape={item.movement}>
                <BandGlyph shape={item.movement} />
                <span aria-hidden>{item.movement === "up" || item.movement === "down" ? words.split(",")[0] : item.movement === "same" ? "Same" : item.movement === "new" ? "New" : "Back"}</span>
                <span className="sr-only">{words}</span>
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function History({ timeline, kind, inks }: { timeline: Timeline; kind: Kind; inks: Map<string, number> }) {
  return (
    <section className="dash-part" aria-labelledby="history-title">
      <h2 id="history-title" className="dash-subtitle">Your top ten, back to {day(timeline.dates[0])}</h2>
      <Reel label={`Your top ten ${WORDS[kind]} on ${timeline.dates.length} saved dates`} everyone={`all ${WORDS[kind]}`} names={timeline.items.map(({ id, name }) => ({ id, name, story: lifeOf(timeline, id) }))}>
        <BandPicture
          items={timeline.items.map(({ ranks, ...item }) => ({ ...item, spotifyUrl: `https://open.spotify.com/${kind}/${item.id}`, places: ranks }))}
          dates={timeline.dates.map((iso, i) => ({ key: `saved-${iso}`, label: <time dateTime={iso.slice(0, 10)}>{day(iso)}</time>, story: i ? storyOf(timeline, i) : undefined }))}
          inks={inks} open
        />
      </Reel>
    </section>
  );
}

/** Ten lanes with nobody on them. */
function EmptyLanes({ children }: { children: React.ReactNode }) {
  return <div className="empty-lanes"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden><path d={EMPTY} /></svg>{children}</div>;
}
const EMPTY = Array.from({ length: 5 }, (_, i) => `M0 ${200 * i}H1000V${200 * i + 190}H0Z`).join("");

function NothingYet({ kind }: { kind: Kind }) {
  return (
    <>
      <section className="dash-head">
        <h1 className="dash-title">Spotify has no top {WORDS[kind]} for you yet</h1>
        <div className="dash-facts"><p>Try another period, or play some music there and come back. Your first list is saved the first morning there is one.</p></div>
      </section>
      <EmptyLanes>
        <p>Your number 1 goes here</p>
        <a href="https://open.spotify.com" target="_blank" rel="noreferrer" className="band-button">Open Spotify</a>
      </EmptyLanes>
    </>
  );
}

function NoAnswer({ again }: { again: string }) {
  return (
    <>
      <section className="dash-head">
        <h1 className="dash-title">Spotify isn&rsquo;t answering</h1>
        <div className="dash-facts"><p>So today&rsquo;s list is missing. Everything saved before today is still here.</p></div>
      </section>
      <div className="no-answer">
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden><path d="M0 0H570L530 62H0ZM600 38H1000V100H560Z" /></svg>
        <a href={again} className="band-button">Try again</a>
      </div>
    </>
  );
}
