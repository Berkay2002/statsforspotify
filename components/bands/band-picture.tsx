import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Cover } from "./cover";
import { SpotifyIcon } from "@/components/spotify-logo";
import { bandPath, BROAD_STILL, chooseInks, halfOf, lanes, widthOf, type Lane, type Place } from "@/lib/stats/bands";
import { cn } from "@/lib/utils";

export interface BandItem {
  id: string;
  name: string;
  imageUrl: string | null;
  /** One place per date, oldest first. */
  places: Place[];
  spotifyUrl?: string;
  /** The rest is only shown on the last date. */
  href?: string;
  by?: string | null;
  explicit?: boolean;
  /** What happened to it. The bands draw a climb and a fall, so that is only spoken; whether someone is new or back is written, unless the artist of a song stands there. */
  move?: { short: string; rest: string };
}
export interface BandDate { key: string; label: ReactNode }

/** Who has which ink, and what lies on top of what: the unprinted, the printed, and last the one that is followed. `history` is what the inks go by when the picture only shows a part of it. */
export function inkOf(items: BandItem[], followed?: string, history: Pick<BandItem, "id" | "places">[] = items) {
  const inks = chooseInks(history, followed), main = items.find(({ id }) => id === followed);
  return {
    main,
    ink: ({ id }: BandItem) => (inks.has(id) ? `ink-${inks.get(id)}` : "unprinted"),
    layers: [items.filter((item) => !inks.has(item.id)), items.filter((item) => inks.has(item.id) && item !== main), main && inks.has(main.id) ? [main] : []],
  };
}
type Inks = ReturnType<typeof inkOf>;

/** The bands themselves. 1000 units are one date. */
export function BandShapes({ inks, shape, from = 0, dates, className }: { inks: Inks; shape: (item: BandItem) => string; from?: number; dates: number; className?: string }) {
  return (
    <svg className={cn("pan-bands", className)} viewBox={`${from * 1000} 0 ${dates * 1000} 1000`} preserveAspectRatio="none" aria-hidden>
      {inks.layers.map((layer, i) => <g key={i}>{layer.map((item) => <path key={item.id} className={inks.ink(item)} d={shape(item)} />)}</g>)}
    </svg>
  );
}

interface Columns { dates: BandDate[]; items: BandItem[]; inks: Inks; lanesAt: Lane[][]; eager?: boolean; onFollow?: (id: string) => void }

/** The words and covers on the bands, one list for each date. With `onFollow` every band that is on the last date can be pressed, and its name there is the button. */
export function BandColumns({ dates, items, inks, lanesAt, eager, onFollow }: Columns) {
  const last = dates.length - 1;
  return dates.map((date, i) => (
    <div className="col" key={date.key} style={{ "--i": i } as CSSProperties} data-last={i === last || undefined} data-first={i === 0 || undefined}>
      <p className="col-date" id={`${date.key}-date`}>{date.label}</p>
      <ol className="col-list" aria-labelledby={`${date.key}-date`}>
        {items.filter((item) => (item.places[i] ?? 99) <= lanesAt[i].length).sort((a, b) => a.places[i]! - b.places[i]!).map((item) => {
          const rank = item.places[i]!, lane = lanesAt[i][rank - 1], now = i === last, main = item === inks.main, arrived = !item.by && item.places[0] === undefined, press = onFollow && (item.places[last] ?? 99) <= lanesAt[last].length ? () => onFollow(item.id) : undefined;
          const style = { "--top": lane.top, "--share": lane.height, "--len": widthOf(item.name), "--half": halfOf(item.name) } as CSSProperties;
          const cover = <Cover src={item.imageUrl} eager={eager} sizes={main ? "220px" : "80px"} />;
          const text = (
            <>
              <span className="lane-name" dir="auto" translate="no">{item.name}</span>
              {now && item.by && <span className="lane-note">{item.explicit && <Explicit />}<span className="lane-by" dir="auto">{item.by}</span></span>}
              {now && item.move && <span className={arrived ? "lane-note" : "sr-only"}>{item.move.short}<span className="sr-only">{item.move.rest}</span></span>}
            </>
          );
          return (
            <li key={item.id} value={rank} className={`lane ${inks.ink(item)}${main ? " lane-broad" : ""}${press ? " lane-press" : ""}${widthOf(item.name) > 32 ? " lane-long" : ""}`} style={style} onClick={now ? undefined : press}>
              <span className="lane-rank" aria-hidden>{rank}</span>
              {now && press ? <button type="button" className="lane-text" aria-pressed={main} onClick={press}>{text}</button>
                : now && item.href ? <Link href={item.href} className="lane-text">{text}</Link> : <span className="lane-text">{text}</span>}
              {(i > 0 || !last) && (
                now && item.spotifyUrl
                  ? <a className="lane-picture lane-link" href={item.spotifyUrl} target="_blank" rel="noreferrer" aria-label={`Open Spotify: ${item.name}`}><SpotifyIcon />{cover}</a>
                  : <span className="lane-picture">{cover}</span>
              )}
              {!now && <span className="lane-was" aria-hidden>{rank}</span>}
            </li>
          );
        })}
      </ol>
    </div>
  ));
}

/**
 * The top of the list as broad bands that change places from one date to the next, the latest at the right.
 * One band is followed: its lane is twice as broad, it lies on top, and its cover is the large one.
 * When that one has not moved, it has no ink to stand out with and is broader still.
 * On a phone it shows the last date and the end of the one before, on a computer two whole dates (see `.pan` in bands.css).
 */
export function BandPicture({ followed, depth = 10, history, ...columns }: { followed?: string; depth?: number; history?: Pick<BandItem, "id" | "places">[] } & Omit<Columns, "inks" | "lanesAt">) {
  const { dates, items } = columns, inks = inkOf(items, followed, history);
  const still = !!inks.main && !inks.layers[2].length, lanesAt = dates.map((_, i) => lanes(depth, inks.main?.places[i], still ? BROAD_STILL : undefined));
  return (
    <div className="bands" data-still={still || undefined} style={{ "--n": dates.length } as CSSProperties}>
      <div className="pan">
        <BandShapes inks={inks} dates={dates.length} shape={({ places }) => bandPath(places, lanesAt)} />
        <BandColumns {...columns} inks={inks} lanesAt={lanesAt} />
      </div>
    </div>
  );
}

export function Explicit() {
  return <span className="explicit"><span aria-hidden>E</span><span className="sr-only">Explicit</span></span>;
}
