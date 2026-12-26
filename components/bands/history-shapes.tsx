import type { CSSProperties } from "react";
import { drawHistory, monthsOf, recent, type Point } from "@/lib/stats/history";

/** A phone has room for a year and about seven figures, a computer for two years and twice as many, and for `fewer` months when so many can't be drawn as they were. bands.css chooses between them, and between the shapes of each. */
export const SCREENS = [
  { months: 12, fewer: [9, 6, 4, 3], shapes: [{ levels: 7, broad: 200, gap: 160 }, { levels: 8, broad: 150, gap: 130 }] },
  { months: 24, fewer: [18, 12, 9], shapes: [{ levels: 14, broad: 110, gap: 80 }, { levels: 14, broad: 82, gap: 80 }] },
];

type Screen = (typeof SCREENS)[number];
const pictureOf = (points: Point[], { levels, broad, gap }: Screen["shapes"][number]) => ({ ...drawHistory(points, levels, broad), months: monthsOf(points, gap) });

export const picturesOf = (points: Point[], shapes: Screen["shapes"]) => shapes.map((shape) => pictureOf(points, shape));

/**
 * The last months that this screen has room for: so many that the band is nowhere for two weeks or more far from what the lists say, or where that is never so, the least untrue.
 * What is off the list today keeps the time it was there: where fewer months would show less than three quarters of it, the picture ends when it left, if that shows more.
 */
export function historyOf(all: Point[], { months, fewer, shapes }: Screen) {
  let best: { points: Point[]; pictures: ReturnType<typeof picturesOf>; lies: number; held: number } | undefined;
  const on = all.at(-1)!.rank !== null, heldOf = (points: Point[]) => points.filter(({ rank }) => rank !== null).length, whole = heldOf(recent(all, months));
  for (const left of on ? [false] : [false, true]) for (const length of [months, ...fewer]) {
    const points = recent(all, length, left), held = heldOf(points);
    if (points.length === best?.points.length || (best && best.lies < 14 && held <= best.held)) continue;
    const pictures: ReturnType<typeof picturesOf> = [];
    let lies = 0;
    for (const shape of shapes) if (lies < 14) { pictures.push(pictureOf(points, shape)); lies = pictures.at(-1)!.lies; }
    if (!best || lies < 14 || lies < best.lies) best = { points, pictures, lies, held };
    if (lies < 14 && (on || held >= whole * 0.75)) return { points, pictures };
  }
  const { points, pictures } = best!;
  return { points, pictures: [...pictures, ...picturesOf(points, shapes.slice(pictures.length))] };
}

/** Rounded, because the server and the browser may differ in the last decimal. */
const css = (vars: Record<`--${string}`, number>) => Object.fromEntries(Object.entries(vars).map(([name, value]) => [name, Math.round(value * 100) / 100])) as CSSProperties;

/** A band through time with its ranks and months, once for each shape of the screen. */
export function HistoryShapes({ pictures }: { pictures: ReturnType<typeof picturesOf> }) {
  return pictures.map((picture, shape) => (
    <div key={shape} className="history-shape" style={css({ "--high": picture.high })} aria-hidden>
      <svg viewBox={`0 ${picture.top} 1000 ${picture.high}`} preserveAspectRatio="none">
        {[...picture.guessed, ...picture.off, ...picture.band].map(({ from, to, path }, n) => (
          <svg key={from} className={n < picture.guessed.length + picture.off.length ? "history-unprinted" : undefined} x={from} width={Math.max(0, to - from)} height={1000} viewBox={`${from} 0 ${Math.max(0.1, to - from)} 1000`} preserveAspectRatio="none"><path d={path} /></svg>
        ))}
      </svg>
      {picture.words.map(({ x, y }) => <span key={x} className="history-off" style={css({ "--x": x, "--y": y - picture.top })}>Not on the list</span>)}
      {picture.ranks.map(({ x, y, text }) => <span key={`${x} ${y}`} className="history-rank" style={css({ "--x": x, "--y": y - picture.top })}>{text}</span>)}
      {picture.months.map(({ x, text }) => <span key={x} className="history-month" data-edge={x === 0 ? "start" : x === 1000 ? "end" : undefined} style={css({ "--x": x })}>{text}</span>)}
    </div>
  ));
}
