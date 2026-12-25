"use client";

import { useMemo, useState, type CSSProperties, type PointerEvent } from "react";
import { drawHistory, monthsOf, recent, type Point } from "@/lib/stats/history";
import { lifeOf } from "@/lib/stats/bands";

const full = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const placed = ({ rank }: Point) => (rank ? `Number ${rank}` : "Not on the list");
const css = (vars: Record<`--${string}`, number>) => vars as CSSProperties;

/** A phone has room for a year and about seven figures, a computer for two years and twice as many. bands.css chooses between them, and between the shapes of each. */
const SCREENS = [
  { months: 12, shapes: [{ levels: 7, broad: 200, gap: 160 }, { levels: 8, broad: 150, gap: 130 }] },
  { months: 24, shapes: [{ levels: 14, broad: 110, gap: 80 }, { levels: 14, broad: 82, gap: 80 }] },
];

/**
 * One artist, song or album through its saved lists, oldest first: a broad band from edge to edge with its rank inside, cut where it was off the list.
 * Give it `points` from every saved list, also those without the item: what is older than the drawing is in the spoken text.
 */
export function RankHistory({ name, points }: { name: string; points: Point[] }) {
  const since = points.slice(points.findIndex(({ rank }) => rank !== null)), moved = since.some(({ rank }) => rank !== since[0].rank), kept = useMemo(() => drawHistory(points, 14, 82).kept, [points]);
  return (
    <figure className={`history ${moved ? "ink-1" : "unprinted"}`}>
      {SCREENS.map((screen) => <Band key={screen.months} name={name} all={points} {...screen} />)}
      <figcaption className="sr-only">{lifeOf(name, points)}</figcaption>
      <div className="sr-only"><table>
        <caption>{name}, rank by date</caption>
        <thead><tr><th scope="col">Date</th><th scope="col">Rank</th></tr></thead>
        <tbody>{kept.map((one) => <tr key={one.at}><td>{full(one.at)}</td><td>{placed(one)}</td></tr>)}</tbody>
      </table></div>
    </figure>
  );
}

/** Pointing at it, touching it or the arrow keys tell the rank on any one date. */
function Band({ name, all, months, shapes }: { name: string; all: Point[] } & (typeof SCREENS)[number]) {
  const [chosen, setChosen] = useState<number | null>(null);
  const points = useMemo(() => recent(all, months), [all, months]);
  const pictures = useMemo(() => shapes.map(({ levels, broad, gap }) => ({ ...drawHistory(points, levels, broad), months: monthsOf(points, gap) })), [points, shapes]), [{ at }] = pictures;
  const point = chosen === null ? undefined : points[chosen];
  const follow = ({ currentTarget, clientX }: PointerEvent) => {
    const { left, width } = currentTarget.getBoundingClientRect(), x = ((clientX - left) / width) * 1000;
    setChosen(at.reduce((best, one, i) => (Math.abs(one - x) < Math.abs(at[best] - x) ? i : best), 0));
  };
  return (
    <div className="history-band" onPointerMove={follow} onPointerDown={follow} onPointerLeave={(event) => event.pointerType === "mouse" && setChosen(null)}>
      {pictures.map((picture, shape) => (
        <div key={shape} className="history-shape" aria-hidden>
          <svg viewBox="0 0 1000 1000" preserveAspectRatio="none">
            {[...picture.guessed, ...picture.band].map(({ from, to, path }, n) => (
              <svg key={path} className={n < picture.guessed.length ? "history-guessed" : undefined} x={from} width={Math.max(0, to - from)} height={1000} viewBox={`${from} 0 ${Math.max(0.1, to - from)} 1000`} preserveAspectRatio="none"><path d={path} /></svg>
            ))}
          </svg>
          {picture.ranks.map(({ x, y, text, beside }) => <span key={`${x} ${y}`} className="history-rank" data-beside={beside} style={css({ "--x": x, "--y": y })}>{text}</span>)}
          {picture.months.map(({ x, text }) => <span key={x} className="history-month" data-edge={x === 0 ? "start" : x === 1000 ? "end" : undefined} style={css({ "--x": x })}>{text}</span>)}
        </div>
      ))}
      {point && <span aria-hidden className="history-point" style={css({ "--x": at[chosen!] })}>{placed(point)}, {full(point.at)}</span>}
      {chosen !== null && <span aria-hidden className="history-line" style={css({ "--x": at[chosen] })} />}
      <input
        type="range" min={0} max={points.length - 1} value={chosen ?? points.length - 1} onChange={(event) => setChosen(Number(event.target.value))}
        aria-label={`${name}, saved lists`} aria-valuetext={`${full((point ?? points.at(-1)!).at)}, ${placed(point ?? points.at(-1)!)}`}
      />
    </div>
  );
}
