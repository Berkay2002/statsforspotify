import Link from "next/link";
import { useId, type CSSProperties, type ReactNode } from "react";
import { Cover } from "./cover";
import { SpotifyIcon } from "@/components/spotify-logo";
import { bandPath, BROAD, BROAD_STILL, chooseInks, halfOf, lanes, LOWER, rowsOf, widthOf, type Placed } from "@/lib/stats/bands";

/** With one place per date, oldest first. */
export interface BandItem extends Placed {
  name: string;
  imageUrl: string | null;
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
export function inkOf(items: BandItem[], followed?: string, history: Placed[] = items) {
  const inks = chooseInks(history, followed), main = items.find(({ id }) => id === followed);
  return {
    main,
    ink: ({ id }: BandItem) => (inks.has(id) ? `ink-${inks.get(id)}` : "unprinted"),
    layers: [items.filter((item) => !inks.has(item.id)), items.filter((item) => inks.has(item.id) && item !== main), main && inks.has(main.id) ? [main] : []],
  };
}
type Inks = ReturnType<typeof inkOf>;

/** The bands themselves. 1000 units are one date. With `down` the same drawing is turned over its diagonal: time runs down, and number 1 is at the left. */
export function BandShapes({ inks, shape, dates, down }: { inks: Inks; shape: (item: BandItem) => string; dates: number; down?: boolean }) {
  return (
    <svg className="pan-bands" viewBox={down ? `0 0 1000 ${dates * 1000}` : `0 0 ${dates * 1000} 1000`} preserveAspectRatio="none" aria-hidden>
      {inks.layers.map((layer, i) => <g key={i} transform={down ? "matrix(0 1 1 0 0 0)" : undefined}>{layer.map((item) => <path key={item.id} className={inks.ink(item)} d={shape(item)} />)}</g>)}
    </svg>
  );
}

/** Who has which lane on each date, undefined where someone has none. One that has not moved has no ink to stand out with, and is broader still. */
export function lanesOf(items: BandItem[], inks: Inks, dates: number, depth: number) {
  const { at, below } = rowsOf(items, dates, depth, inks.main?.id), still = !!inks.main && !inks.layers[2].length;
  const lanesAt = below.map((count, date) => lanes(depth, inks.main && at.get(inks.main.id)![date], still ? BROAD_STILL : undefined, count));
  return { still, below: Math.max(...below), laneOf: ({ id }: BandItem) => at.get(id)!.map((row, date) => (row === undefined ? undefined : lanesAt[date][row])), rowOf: ({ id }: BandItem) => at.get(id)! };
}
type Rows = ReturnType<typeof lanesOf>;

interface Columns { dates: BandDate[]; items: BandItem[]; inks: Inks; rows: Rows; depth: number; eager?: boolean; onFollow?: (id: string) => void }

/** The words and covers on the bands, one list for each date. With `onFollow` every band that is on the last date can be pressed, and its name there is the button. */
export function BandColumns({ dates, items, inks, rows, depth, eager, onFollow }: Columns) {
  const last = dates.length - 1, id = useId();
  return dates.map((date, i) => (
    <div className="col" key={date.key} style={{ "--i": i } as CSSProperties} data-last={i === last || undefined} data-first={i === 0 || undefined}>
      <p className="col-date" id={id + date.key}>{date.label}</p>
      <ol className="col-list" aria-labelledby={id + date.key}>
        {items.filter((item) => rows.rowOf(item)[i] !== undefined).sort((a, b) => rows.rowOf(a)[i]! - rows.rowOf(b)[i]!).map((item) => {
          const rank = item.places[i], lane = rows.laneOf(item)[i]!, now = i === last, main = item === inks.main, lower = rows.rowOf(item)[i]! >= depth;
          const arrived = !item.by && rows.rowOf(item)[0] === undefined, press = onFollow && rows.rowOf(item)[last] !== undefined ? () => onFollow(item.id) : undefined;
          const style = { "--top": lane.top, "--share": lane.height, "--len": widthOf(item.name), "--half": halfOf(item.name) } as CSSProperties;
          const cover = <Cover src={item.imageUrl} eager={eager} sizes={main ? "220px" : "80px"} />;
          const text = (
            <>
              <span className="lane-name" dir="auto" translate="no">{item.name}</span>
              {now && item.by && !lower && <span className="lane-note">{item.explicit && <Explicit />}<span className="lane-by" dir="auto">{item.by}</span></span>}
              {now && item.move && <span className={arrived ? "lane-note" : "sr-only"}>{item.move.short}<span className="sr-only">{item.move.rest}</span></span>}
            </>
          );
          return (
            <li key={item.id} value={rank ?? undefined} className={`lane ${inks.ink(item)}${main ? " lane-broad" : ""}${lower ? " lane-lower" : ""}${rank === null ? " lane-out" : rank! > 9 ? " lane-tens" : ""}${press ? " lane-press" : ""}${widthOf(item.name) > 32 ? " lane-long" : ""}`} style={style} onClick={now ? undefined : press}>
              <span className="lane-rank" aria-hidden>{rank ?? "Out"}</span>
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
 * Under the ten stand, lower and quieter, those who came from further down and those who fell out, so that no band is cut by the edge (`rowsOf`).
 * On a phone it shows the last date and the end of the one before, on a computer two whole dates (see `.pan` in bands.css).
 */
export function BandPicture({ followed, depth = 10, history, ...columns }: { followed?: string; depth?: number; history?: Placed[] } & Omit<Columns, "inks" | "rows" | "depth">) {
  const { dates, items } = columns, inks = inkOf(items, followed, history), rows = lanesOf(items, inks, dates.length, depth);
  return (
    <div className="bands" data-still={rows.still || undefined} data-below={rows.below || undefined} style={{ "--n": dates.length, "--ranks": depth + (inks.main ? (rows.still ? BROAD_STILL : BROAD) - 1 : 0), "--below": rows.below * LOWER } as CSSProperties}>
      <div className="pan">
        <BandShapes inks={inks} dates={dates.length} shape={(item) => bandPath(rows.laneOf(item))} />
        <BandColumns {...columns} inks={inks} rows={rows} depth={depth} />
      </div>
    </div>
  );
}

export function Explicit() {
  return <span className="explicit"><span aria-hidden>E</span><span className="sr-only">Explicit</span></span>;
}
