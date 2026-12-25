import type { CSSProperties } from "react";
import { drawHistory, monthsOf, THICK, type Point } from "@/lib/stats/history";

/** A phone has room for a year and about seven figures, a computer for two years and twice as many. bands.css chooses between them, and between the shapes of each. */
export const SCREENS = [
  { months: 12, shapes: [{ levels: 7, broad: 200, gap: 160 }, { levels: 8, broad: 150, gap: 130 }] },
  { months: 24, shapes: [{ levels: 14, broad: 110, gap: 80 }, { levels: 14, broad: 82, gap: 80 }] },
];

export const picturesOf = (points: Point[], shapes: (typeof SCREENS)[number]["shapes"]) => shapes.map(({ levels, broad, gap }) => ({ ...drawHistory(points, levels, broad), months: monthsOf(points, gap) }));

const css = (vars: Record<`--${string}`, number>) => vars as CSSProperties;

/** A band through time with its ranks and months, once for each shape of the screen. */
export function HistoryShapes({ pictures }: { pictures: ReturnType<typeof picturesOf> }) {
  return pictures.map((picture, shape) => (
    <div key={shape} className="history-shape" data-flat={picture.flat !== undefined || undefined} aria-hidden>
      <svg viewBox={picture.flat === undefined ? "0 0 1000 1000" : `0 ${picture.flat} 1000 ${THICK}`} preserveAspectRatio="none">
        {[...picture.guessed, ...picture.off, ...picture.band].map(({ from, to, path }, n) => (
          <svg key={path} className={n < picture.guessed.length + picture.off.length ? "history-unprinted" : undefined} x={from} width={Math.max(0, to - from)} height={1000} viewBox={`${from} 0 ${Math.max(0.1, to - from)} 1000`} preserveAspectRatio="none"><path d={path} /></svg>
        ))}
      </svg>
      {picture.offAt && <span className="history-off" style={css({ "--x": picture.offAt.x, "--y": picture.offAt.y - (picture.flat ?? 0) })}>Not on the list</span>}
      {picture.ranks.map(({ x, y, text }) => <span key={`${x} ${y}`} className="history-rank" style={css({ "--x": x, "--y": y - (picture.flat ?? 0) })}>{text}</span>)}
      {picture.months.map(({ x, text }) => <span key={x} className="history-month" data-edge={x === 0 ? "start" : x === 1000 ? "end" : undefined} style={css({ "--x": x })}>{text}</span>)}
    </div>
  ));
}
