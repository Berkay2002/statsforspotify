import Link from "next/link";
import { useId, type CSSProperties, type ReactNode } from "react";
import { LinkPending } from "@/components/link-pending";
import { Cover } from "./cover";
import { bandPath, BROAD, BROAD_STILL, calm, chooseInks, halfOf, lanes, LOWER, RESTLESS, restless, rowsOf, signsOf, widthOf, wordOf, type Lane, type Placed } from "@/lib/stats/bands";

/** With one place per date, oldest first. */
export interface BandItem extends Placed {
  name: string;
  imageUrl: string | null;
  /** Its own page, which the whole band leads to on every date. The rest is only shown on the last one. */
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

/** The bands themselves. 1000 units are one date. On a `floor` of whole lanes only the printed bands are drawn. */
export function BandShapes({ inks, laneOf, dates, floor, widths, keep = KEEP, lane }: { inks: Inks; laneOf: Rows["laneOf"]; dates: number; floor?: Lane[]; widths: Widths; keep?: Keep; lane: number }) {
  const [plain, printed, main] = inks.layers;
  return (
    <svg className="pan-bands" viewBox={`0 0 ${dates * 1000} 1000`} preserveAspectRatio="none" aria-hidden>
      <g>
        {floor ? floor.map((row) => <path key={row.top} className="unprinted" d={bandPath([row, row])} />) : plain.map((item) => <path key={item.id} className="unprinted" d={bandPath(laneOf(item))} />)}
      </g>
      {widths.map((wide, i) => (
        <g key={i} className={`bends-${i}`}>
          {[...printed, ...main].map((item) => <path key={item.id} className={inks.ink(item)} d={bandPath(laneOf(item), { aspect: 1 / lane / wide, keep: keep[i][item === main[0] ? 1 : 0], room: keep[i][2] })} />)}
        </g>
      ))}
    </svg>
  );
}

/** Who has which lane on each date, undefined where someone has none. One that has not moved has no ink to stand out with, and is broader still. */
function lanesOf(items: BandItem[], inks: Inks, dates: number, depth: number, stands = BROAD_STILL) {
  const { at, below } = rowsOf(items, dates, depth, inks.main?.id), still = !!inks.main && !inks.layers[2].length;
  const lanesAt = below.map((count, date) => lanes(depth, inks.main && at.get(inks.main.id)![date], still ? stands : undefined, count));
  return { still, below: Math.max(...below), lane: Math.min(...lanesAt.flatMap((all) => all.slice(0, depth).map(({ height }) => height))), laneOf: ({ id }: BandItem) => at.get(id)!.map((row, date) => (row === undefined ? undefined : lanesAt[date][row])), rowOf: ({ id }: BandItem) => at.get(id)! };
}
type Rows = ReturnType<typeof lanesOf>;

interface Columns { dates: BandDate[]; items: BandItem[]; inks: Inks; rows: Pick<Rows, "laneOf" | "rowOf">; depth: number; calm?: boolean; eager?: boolean; onFollow?: (id: string) => void }

/** The words and covers on the bands, one list for each date. A band with an `href` leads to its own page. With `onFollow` every band that is on the last date can be pressed: that follows it, and only the next press on it opens the page. */
export function BandColumns({ dates, items, inks, rows, depth, calm, eager, onFollow }: Columns) {
  const last = dates.length - 1, id = useId();
  return dates.map((date, i) => (
    <div className="col" key={date.key} style={{ "--i": i } as CSSProperties} data-last={i === last || undefined} data-first={i === 0 || undefined}>
      <p className="col-date" id={id + date.key}>{date.label}</p>
      <ol className="col-list" aria-labelledby={id + date.key}>
        {items.filter((item) => rows.rowOf(item)[i] !== undefined).sort((a, b) => rows.rowOf(a)[i]! - rows.rowOf(b)[i]!).map((item) => {
          const rank = item.places[i], lane = rows.laneOf(item)[i]!, now = i === last, followed = item === inks.main, main = followed && (now || !calm), lower = rows.rowOf(item)[i]! >= depth;
          // Whoever moved and has no band to say so has it in a word: all of them, or the others would seem to have stood still
          const told = !!item.move && now && !lower && rows.rowOf(item)[0] === undefined, press = onFollow && rows.rowOf(item)[last] !== undefined ? () => onFollow(item.id) : undefined;
          // It follows the last word of the name, except on the followed band, which has a line for it
          const moved = told && !main && item.move!.short, named = moved ? `${item.name} ${moved}` : item.name;
          const style = { "--top": lane.top, "--share": lane.height, "--len": widthOf(named), "--half": halfOf(named), "--word": wordOf(item.name) } as CSSProperties;
          const cover = <Cover src={item.imageUrl} eager={eager} sizes={`(width < 600px) ${main && !onFollow ? "38vw" : "85px"}, ${main ? 220 : 80}px`} />; // one size on a phone where bands can be followed: another picture for the one that is followed would leave its place empty for a moment
          const text = (
            <>
              <span className="lane-name" dir={moved ? undefined : "auto"} translate="no" data-signs={signsOf(item.name)}><span dir="auto">{item.name}</span>{moved && <> <span className="lane-move" dir="ltr" translate="yes" aria-hidden>{moved}</span></>}</span>
              {now && item.by && !lower && <span className="lane-note">{item.explicit && <Explicit />}<span className="lane-by" dir="auto">{item.by}</span></span>}
              {now && item.move && <span className={told && main && !item.by ? "lane-note" : "sr-only"}>{item.move.short}<span className="sr-only">{item.move.rest}</span></span>}
            </>
          );
          return (
            <li key={item.id} value={rank ?? undefined} className={`lane ${inks.ink(item)}${main ? " lane-broad" : ""}${lower ? " lane-lower" : ""}${rank === null ? " lane-out" : rank! > 9 ? " lane-tens" : ""}${press || item.href ? " lane-press" : ""}${widthOf(item.name) > 32 ? " lane-long" : ""}`} style={style} onClick={now || item.href ? undefined : press}>
              <span className="lane-rank" aria-hidden>{rank ?? "Out"}</span>
              {item.href ? <Link href={item.href} className="lane-text" tabIndex={now ? undefined : -1} aria-expanded={now && press ? followed : undefined} onClick={press && !followed ? (event) => { if (event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); press(); } : undefined}>{text}<LinkPending /></Link>
                : now && press ? <button type="button" className="lane-text" aria-pressed={main} onClick={press}>{text}</button> : <span className="lane-text">{text}</span>}
              {(i > 0 || !last) && <span className="lane-picture">{cover}</span>}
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

/** Every band on both dates. Under the ten stand, lower and quieter, those who came from further down and those who fell out, so that no band is cut by the edge (`rowsOf`). `stands` is how broad a followed band is that has not moved. `history` is what the inks go by when the picture only shows a part of it. */
export function WholePicture({ followed, depth = 10, history, widths = [5.4, 10.4, 12.5], keep, stands = BROAD_STILL, ...columns }: PictureProps & { history?: Placed[]; widths?: Widths; keep?: Keep; stands?: number }) {
  const { dates, items } = columns, inks = inkOf(items, chooseInks(history ?? items, followed), followed), rows = lanesOf(items, inks, dates.length, depth, stands);
  return (
    <Frame dates={dates.length} still={rows.still} below={rows.below * LOWER} high={inks.main ? (rows.still ? stands : BROAD) : 1} depth={depth}>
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
      <BandShapes inks={inks} dates={dates.length} laneOf={laneOf} floor={floor} widths={[5.4, 10.4, 19]} keep={CALM} lane={Math.min(...floor.map(({ height }) => height))} />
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
  // A drawing, not a letter: Chrome puts so small a letter up to 2 px too high
  return <svg className="explicit" viewBox="0 0 12 12" role="img" aria-label="Explicit"><path fill="currentColor" fillRule="evenodd" d="M2 0H10Q12 0 12 2V10Q12 12 10 12H2Q0 12 0 10V2Q0 0 2 0ZM4 2.5V9.5H8.25V8.2H5.5V6.6H7.9V5.35H5.5V3.8H8.25V2.5Z" /></svg>;
}
