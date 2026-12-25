import Link from "next/link";
import { useId, type CSSProperties, type ReactNode } from "react";
import { Cover } from "./cover";
import { SpotifyIcon } from "@/components/spotify-logo";
import { bandPath, BROAD, BROAD_STILL, calm, chooseInks, halfOf, lanes, LOWER, RESTLESS, restless, rowsOf, widthOf, type Lane, type Placed } from "@/lib/stats/bands";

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

/** Who has which ink, and what lies on top of what: the unprinted, the printed, and last the one that is followed. */
export function inkOf(items: BandItem[], inks: Map<string, number>, followed?: string) {
  const main = items.find(({ id }) => id === followed);
  return {
    main,
    ink: ({ id }: BandItem) => (inks.has(id) ? `ink-${inks.get(id)}` : "unprinted"),
    layers: [items.filter((item) => !inks.has(item.id)), items.filter((item) => inks.has(item.id) && item !== main), main && inks.has(main.id) ? [main] : []],
  };
}
type Inks = ReturnType<typeof inkOf>;

/** How wide one date is on a phone, a tablet and a computer, in lanes of the ordinary breadth. A steep bend can only keep its breadth when it knows. */
export type Widths = [phone: number, tablet: number, computer: number];
/** How much of its breadth a band keeps where it is steepest, on the same three: any band, and the one that is followed. `room` is how much further than the crossing the edges may reach. */
export type Keep = [band: number, followed: number, room?: number][];
const KEEP: Keep = [[0.6, 0.8], [0.7, 0.85], [0.75, 0.9]];
/** On a phone a band that climbs many rows would stand upright: it takes the room beside the figures and slants. */
const CALM: Keep = [[0.6, 0.8, 0.07], KEEP[1], KEEP[2]];

/** The bands themselves. 1000 units are one date. With `down` the same drawing is turned over its diagonal: time runs down, and number 1 is at the left. On a `floor` of whole lanes only the printed bands are drawn. */
export function BandShapes({ inks, laneOf, dates, down, floor, widths, keep = KEEP, lane }: { inks: Inks; laneOf: Rows["laneOf"]; dates: number; down?: boolean; floor?: Lane[]; widths: Widths; keep?: Keep; lane: number }) {
  const [plain, printed, main] = inks.layers, turned = down ? "matrix(0 1 1 0 0 0)" : undefined;
  return (
    <svg className="pan-bands" viewBox={down ? `0 0 1000 ${dates * 1000}` : `0 0 ${dates * 1000} 1000`} preserveAspectRatio="none" aria-hidden>
      <g transform={turned}>
        {floor ? floor.map((row) => <path key={row.top} className="unprinted" d={bandPath([row, row])} />) : plain.map((item) => <path key={item.id} className="unprinted" d={bandPath(laneOf(item))} />)}
      </g>
      {widths.map((wide, i) => (
        <g key={i} className={`bends-${i}`} transform={turned}>
          {[...printed, ...main].map((item) => <path key={item.id} className={inks.ink(item)} d={bandPath(laneOf(item), { aspect: 1 / lane / wide, keep: keep[i][item === main[0] ? 1 : 0], room: keep[i][2] })} />)}
        </g>
      ))}
    </svg>
  );
}

/** Who has which lane on each date, undefined where someone has none. One that has not moved has no ink to stand out with, and is broader still. */
export function lanesOf(items: BandItem[], inks: Inks, dates: number, depth: number) {
  const { at, below } = rowsOf(items, dates, depth, inks.main?.id), still = !!inks.main && !inks.layers[2].length;
  const lanesAt = below.map((count, date) => lanes(depth, inks.main && at.get(inks.main.id)![date], still ? BROAD_STILL : undefined, count));
  return { still, below: Math.max(...below), lane: Math.min(...lanesAt.flatMap((all) => all.slice(0, depth).map(({ height }) => height))), laneOf: ({ id }: BandItem) => at.get(id)!.map((row, date) => (row === undefined ? undefined : lanesAt[date][row])), rowOf: ({ id }: BandItem) => at.get(id)! };
}
type Rows = ReturnType<typeof lanesOf>;

interface Columns { dates: BandDate[]; items: BandItem[]; inks: Inks; rows: Pick<Rows, "laneOf" | "rowOf">; depth: number; calm?: boolean; eager?: boolean; onFollow?: (id: string) => void }

/** The words and covers on the bands, one list for each date. With `onFollow` every band that is on the last date can be pressed, and its name there is the button. */
export function BandColumns({ dates, items, inks, rows, depth, calm, eager, onFollow }: Columns) {
  const last = dates.length - 1, id = useId(), fresh = items.filter(({ places }) => places[0] == null).length;
  return dates.map((date, i) => (
    <div className="col" key={date.key} style={{ "--i": i } as CSSProperties} data-last={i === last || undefined} data-first={i === 0 || undefined}>
      <p className="col-date" id={id + date.key}>{date.label}</p>
      <ol className="col-list" aria-labelledby={id + date.key}>
        {items.filter((item) => rows.rowOf(item)[i] !== undefined).sort((a, b) => rows.rowOf(a)[i]! - rows.rowOf(b)[i]!).map((item) => {
          const rank = item.places[i], lane = rows.laneOf(item)[i]!, now = i === last, main = item === inks.main && (now || !calm), lower = rows.rowOf(item)[i]! >= depth;
          // Whoever has no band to come from says why, but not one after the other
          const arrived = !item.by && (calm ? item.places[0] == null && fresh <= 3 : rows.rowOf(item)[0] === undefined), press = onFollow && rows.rowOf(item)[last] !== undefined ? () => onFollow(item.id) : undefined;
          const style = { "--top": lane.top, "--share": lane.height, "--len": widthOf(item.name), "--half": halfOf(item.name) } as CSSProperties;
          const cover = <Cover src={item.imageUrl} eager={eager} sizes={main ? "220px" : "80px"} />;
          const text = (
            <>
              <span className="lane-name" dir="auto" translate="no">{item.name}</span>
              {now && item.by && !lower && <span className="lane-note">{item.explicit && <Explicit />}<span className="lane-by" dir="auto">{item.by}</span></span>}
              {now && item.move && <span className={arrived && !(calm && main) ? "lane-note" : "sr-only"}>{item.move.short}<span className="sr-only">{item.move.rest}</span></span>}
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

type PictureProps = { followed?: string; depth?: number } & Omit<Columns, "inks" | "rows" | "depth" | "calm">;

function Frame({ dates, still, below, high, depth, calm, children }: { dates: number; still: boolean; below: number; high: number; depth: number; calm?: boolean; children: ReactNode }) {
  const style = { "--n": dates, "--ranks": depth + high - 1, "--below": below } as CSSProperties;
  return <div className={calm ? "bands bands-calm" : "bands"} data-still={still || undefined} data-below={below || undefined} style={style}><div className="pan">{children}</div></div>;
}

/** Every band on both dates. Under the ten stand, lower and quieter, those who came from further down and those who fell out, so that no band is cut by the edge (`rowsOf`). `history` is what the inks go by when the picture only shows a part of it. */
export function WholePicture({ followed, depth = 10, history, widths = [5.4, 10.4, 12.5], keep, ...columns }: PictureProps & { history?: Placed[]; widths?: Widths; keep?: Keep }) {
  const { dates, items } = columns, inks = inkOf(items, chooseInks(history ?? items, followed), followed), rows = lanesOf(items, inks, dates.length, depth);
  return (
    <Frame dates={dates.length} still={rows.still} below={rows.below * LOWER} high={inks.main ? (rows.still ? BROAD_STILL : BROAD) : 1} depth={depth}>
      <BandShapes inks={inks} dates={dates.length} laneOf={rows.laneOf} widths={widths} keep={keep} lane={rows.lane} />
      <BandColumns {...columns} inks={inks} rows={rows} depth={depth} />
    </Frame>
  );
}

/** Today's list in whole lanes, and only the largest moves come from their old rank over them (`calm`). */
function CalmPicture({ followed, depth = 10, ...columns }: PictureProps) {
  const { dates } = columns, { today, inks: chosen, at, lanes: floor, still, below } = calm(columns.items, depth, followed);
  const items = columns.items.filter((item) => today.includes(item)), inks = inkOf(items, chosen, followed);
  const laneOf = ({ id }: BandItem) => [...at.get(id)!];
  const rowOf = (item: BandItem) => [at.get(item.id)![0] && item.places[0]! - 1, item.places[1]! - 1];
  return (
    <Frame calm dates={dates.length} still={still} below={below * LOWER} high={inks.main ? (still ? BROAD_STILL : BROAD) : 1} depth={depth}>
      <BandShapes inks={inks} dates={dates.length} laneOf={(item) => { const [then, now] = laneOf(item); return [then ?? now, now]; }} floor={floor} widths={[5.4, 10.4, 19]} keep={CALM} lane={Math.min(...floor.map(({ height }) => height))} />
      <BandColumns {...columns} calm items={items} inks={inks} rows={{ laneOf, rowOf }} depth={Infinity} />
    </Frame>
  );
}

/**
 * The top of the list as broad bands that change places from one date to the next, the latest at the right.
 * One band is followed: its lane is twice as broad, it lies on top, and its cover is the large one.
 * On a phone, which has no room for names on both dates, and wherever much has moved (`restless`), two dates are drawn calmly.
 */
export function BandPicture(props: PictureProps) {
  const { items, dates, followed, depth = 10 } = props;
  if (dates.length !== 2) return <WholePicture {...props} />;
  if (restless(items, depth, followed) > RESTLESS) return <CalmPicture {...props} />;
  return <div className="bands-both"><div className="bands-narrow"><CalmPicture {...props} /></div><div className="bands-wide"><WholePicture {...props} /></div></div>;
}

export function Explicit() {
  return <span className="explicit"><span aria-hidden>E</span><span className="sr-only">Explicit</span></span>;
}
