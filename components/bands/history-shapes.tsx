import type { CSSProperties } from "react";
import { drawHistory, monthsOf, type Point } from "@/lib/stats/history";

/** One drawing for each shape of the band's room, which bands.css chooses between: a phone has room for about seven figures, a computer for twice as many. */
const SHAPES = [{ levels: 7, broad: 200, gap: 135 }, { levels: 8, broad: 150, gap: 110 }, { levels: 14, broad: 110, gap: 62 }, { levels: 14, broad: 82, gap: 62 }];

export const shapesOf = (points: Point[]) => SHAPES.map(({ levels, broad, gap }) => ({ ...drawHistory(points, levels, broad), months: monthsOf(points, gap) }));

const css = (vars: Record<`--${string}`, number>) => vars as CSSProperties;

/** A band through time with its ranks and months, once for each shape of the room. */
export function HistoryShapes({ pictures }: { pictures: ReturnType<typeof shapesOf> }) {
  return pictures.map((picture, shape) => (
    <div key={shape} className="history-shape" aria-hidden>
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none">
        {[...picture.guessed, ...picture.band].map(({ from, to, path }, n) => (
          <svg key={path} className={n < picture.guessed.length ? "history-guessed" : undefined} x={from} width={Math.max(0, to - from)} height={1000} viewBox={`${from} 0 ${Math.max(0.1, to - from)} 1000`} preserveAspectRatio="none"><path d={path} /></svg>
        ))}
      </svg>
      {picture.ranks.map(({ x, y, text }) => <span key={x} className="history-rank" style={css({ "--x": x, "--y": y })}>{text}</span>)}
      {picture.months.map(({ x, text }) => <span key={x} className="history-month" data-edge={x === 0 ? "start" : x === 1000 ? "end" : undefined} style={css({ "--x": x })}>{text}</span>)}
    </div>
  ));
}
