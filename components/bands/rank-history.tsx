"use client";

import { useMemo, useState, useSyncExternalStore, type CSSProperties, type PointerEvent } from "react";
import { drawHistory, type Point } from "@/lib/stats/history";
import { lifeOf } from "@/lib/stats/bands";
import { HistoryShapes, historyOf, SCREENS } from "./history-shapes";

const full = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const placed = ({ rank }: Point) => (rank ? `Number ${rank}` : "Not on the list");
const resized = (then: () => void) => { window.addEventListener("resize", then); return () => window.removeEventListener("resize", then); };
const css = (vars: Record<`--${string}`, number>) => vars as CSSProperties;

/**
 * One artist, song or album through its saved lists, oldest first: a broad band from edge to edge with its rank inside, unprinted where it was off the list.
 * Give it `points` from every saved list, also those without the item: what is older than the drawing is in the spoken text.
 */
export function RankHistory({ name, points }: { name: string; points: Point[] }) {
  const since = points.slice(points.findIndex(({ rank }) => rank !== null)), moved = since.some(({ rank }) => rank !== since[0].rank), kept = useMemo(() => drawHistory(points, 14, 82).kept, [points]);
  // A phone never draws the band of a computer, which takes the longest: only the page that comes from the server has both
  const narrow = useSyncExternalStore(resized, () => window.innerWidth < 900, () => false);
  return (
    <figure className={`history ${moved ? "ink-1" : "unprinted"}`}>
      {(narrow ? SCREENS.slice(0, 1) : SCREENS).map((screen) => <Band key={screen.months} name={name} all={points} screen={screen} />)}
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
function Band({ name, all, screen }: { name: string; all: Point[]; screen: (typeof SCREENS)[number] }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const { points, pictures } = useMemo(() => historyOf(all, screen), [all, screen]), [{ at }] = pictures;
  const point = chosen === null ? undefined : points[chosen];
  const follow = ({ currentTarget, clientX }: PointerEvent) => {
    const { left, width } = currentTarget.getBoundingClientRect(), x = ((clientX - left) / width) * 1000;
    setChosen(at.reduce((best, one, i) => (Math.abs(one - x) < Math.abs(at[best] - x) ? i : best), 0));
  };
  return (
    <div className="history-band" onPointerMove={follow} onPointerDown={follow} onPointerLeave={(event) => event.pointerType === "mouse" && setChosen(null)}>
      <HistoryShapes pictures={pictures} />
      {point && <span aria-hidden className="history-point" style={css({ "--x": at[chosen!] })}>{placed(point)}, {full(point.at)}</span>}
      {chosen !== null && <span aria-hidden className="history-line" style={css({ "--x": at[chosen] })} />}
      <input
        type="range" min={0} max={points.length - 1} value={chosen ?? points.length - 1} onChange={(event) => setChosen(Number(event.target.value))}
        aria-label={`${name}, saved lists`} aria-valuetext={`${full((point ?? points.at(-1)!).at)}, ${placed(point ?? points.at(-1)!)}`}
      />
    </div>
  );
}
