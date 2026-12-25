"use client";

import { useMemo, useState, type CSSProperties, type PointerEvent } from "react";
import { drawHistory, monthsOf, type Point } from "@/lib/stats/history";
import { lifeOf } from "@/lib/stats/bands";

const full = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const placed = ({ rank }: Point) => (rank ? `Number ${rank}` : "Not on the list");
const css = (vars: Record<`--${string}`, number>) => vars as CSSProperties;

/**
 * One artist, song or album through all its saved lists, oldest first: a broad band from edge to edge with its rank inside, cut where it was off the list.
 * Pointing at it, touching it or the arrow keys tell the rank on any one date. Give it `points` from every saved list, also those without the item.
 * Until then the text below tells its whole life, or `rest`, which may be empty.
 */
export function RankHistory({ name, points, rest }: { name: string; points: Point[]; rest?: string }) {
  const [chosen, setChosen] = useState<number | null>(null);
  // A phone has room for about seven figures, a computer for twice as many
  const [narrow, wide] = useMemo(() => [[7, 135], [14, 62]].map(([levels, gap]) => ({ ...drawHistory(points, levels), months: monthsOf(points, gap) })), [points]);
  const moved = points.some(({ rank }) => rank !== points[0].rank), point = chosen === null ? undefined : points[chosen];
  const follow = ({ currentTarget, clientX }: PointerEvent) => {
    const { left, width } = currentTarget.getBoundingClientRect(), x = ((clientX - left) / width) * 1000;
    setChosen(narrow.at.reduce((best, at, i) => (Math.abs(at - x) < Math.abs(narrow.at[best] - x) ? i : best), 0));
  };
  return (
    <figure className={`history ${moved ? "ink-1" : "unprinted"}`}>
      <div className="history-band" onPointerMove={follow} onPointerDown={follow} onPointerLeave={(event) => event.pointerType === "mouse" && setChosen(null)}>
        {[narrow, wide].map((picture) => (
          <div key={picture === wide ? "wide" : "narrow"} className={picture === wide ? "history-wide" : "history-narrow"} aria-hidden>
            <svg viewBox="0 0 1000 1000" preserveAspectRatio="none"><path className="history-guessed" d={picture.guessed} /><path d={picture.band} /></svg>
            {picture.ranks.map(({ x, y, text }) => <span key={x} className="history-rank" style={css({ "--x": x, "--y": y })}>{text}</span>)}
            {picture.months.map(({ x, text }) => <span key={x} className="history-month" data-edge={x === 0 ? "start" : x === 1000 ? "end" : undefined} style={css({ "--x": x })}>{text}</span>)}
          </div>
        ))}
        {point && <span aria-hidden className="history-point" style={css({ "--x": narrow.at[chosen!] })}>{placed(point)}, {full(point.at)}</span>}
        {chosen !== null && <span aria-hidden className="history-line" style={css({ "--x": narrow.at[chosen] })} />}
        <input
          type="range" min={0} max={points.length - 1} value={chosen ?? points.length - 1} onChange={(event) => setChosen(Number(event.target.value))}
          aria-label={`${name}, saved lists`} aria-valuetext={`${full((point ?? points.at(-1)!).at)}, ${placed(point ?? points.at(-1)!)}`}
        />
      </div>
      <figcaption className="sr-only">{lifeOf(name, points)}</figcaption>
      <div className="sr-only"><table>
        <caption>{name}, rank by date</caption>
        <thead><tr><th scope="col">Date</th><th scope="col">Rank</th></tr></thead>
        <tbody>{wide.kept.map((one) => <tr key={one.at}><td>{full(one.at)}</td><td>{placed(one)}</td></tr>)}</tbody>
      </table></div>
    </figure>
  );
}
