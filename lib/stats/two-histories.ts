import { widthOf } from "./bands";
import { drawHistory, monthsOf, type HistoryPicture, type Point } from "./history";

/** How broad each band is, and how much of yours shows at least beside theirs: room for a figure. In a picture of 1000 by 1000. */
export const THIN = 190;
export const SHOWS = 100;

export interface TwoHistories {
  theirs: string | null; yours: string | null;
  /** Where nobody has saved a list for a long time, so that the bands are only guessed. */
  guessed: string;
  figures: { whose: "theirs" | "yours"; x: number; y: number; text: string }[];
  labels: { whose: "theirs" | "yours"; x: number; y: number }[];
  months: { x: number; text: string }[];
}

/** Where a path goes, as points close to one another along both of its edges. It has only M, H, V, C and Z. */
function edgesOf(path: string): [number, number][] {
  const points: [number, number][] = [];
  let x = 0, y = 0;
  for (const [, sign, rest] of path.matchAll(/([MHVC])([^MHVCZ]*)/g)) {
    const n = rest.trim().split(/[ ,]+/).map(Number), [x0, y0] = [x, y];
    if (sign === "M") [x, y] = n; else if (sign === "H") x = n[0]; else if (sign === "V") y = n[0]; else [x, y] = n.slice(-2);
    for (let i = 1; i <= 24 && sign !== "M"; i++) {
      const t = i / 24, u = 1 - t, on = (a: number, b: number, c: number, d: number) => u ** 3 * a + 3 * u * u * t * b + 3 * u * t * t * c + t ** 3 * d;
      points.push(sign === "C" ? [on(x0, n[0], n[2], x), on(y0, n[1], n[3], y)] : [x0 + (x - x0) * t, y0 + (y - y0) * t]);
    }
  }
  return points;
}

/** Whether a band comes into a box. */
function meets(path: string, [x0, y0, x1, y1]: [number, number, number, number]): boolean {
  const near = edgesOf(path).filter(([x]) => x >= x0 - 15 && x <= x1 + 15).map(([, y]) => y);
  return near.length > 0 && Math.min(...near) < y1 && Math.max(...near) > y0;
}

/**
 * The same artist or song through the same months on two people's lists, theirs on top. The rank is the height, for both alike.
 * A figure that the other band would cover is left out, and a name stands above or below the start of its band, wherever there is room.
 * `tall` and `wide` are the picture's size in letters.
 */
export function drawTwo(theirs: Point[], yours: Point[], levels: number, gap: number, names: [string, string], letters: { wide: number; tall: number }): TwoHistories {
  const has = (points: Point[]) => points.some(({ rank }) => rank !== null);
  const draw = (points: Point[], beside: Point[], place?: (y: number, from: number, to: number) => number): HistoryPicture | null => (has(points) ? drawHistory(points, levels, { thick: THIN, beside, apart: 0.5, place }) : null);
  const a = draw(theirs, yours), upper = a ? edgesOf(a.band) : [];
  // On the same rank, or nearly, yours would be hidden: it moves until enough of it shows, and stays above when it is the better one
  const b = draw(yours, theirs, (y, from, to) => {
    const x = (from + to) / 2, there = upper.filter((point) => Math.abs(point[0] - x) < 15).map((point) => point[1]), top = Math.min(...there);
    return there.length && Math.abs(y - top) < SHOWS ? top + (y < top ? -SHOWS : SHOWS) : y;
  });
  const paths = { theirs: a && a.band, yours: b && b.band };
  const figures = [
    ...(a?.ranks ?? []).map((one) => ({ whose: "theirs" as const, ...one })),
    ...(b?.ranks ?? []).flatMap((one) => {
      // In the middle of the band, or in the part of it that shows
      const free = (y: number) => !paths.theirs || !meets(paths.theirs, [one.x - one.text.length * letters.wide * 0.8, y - 45, one.x + one.text.length * letters.wide * 0.8, y + 45]);
      const y = [0, (THIN - SHOWS) / 2, (SHOWS - THIN) / 2].map((off) => one.y + off).find(free);
      return y === undefined ? [] : [{ whose: "yours" as const, ...one, y }];
    }),
  ];
  const labels: TwoHistories["labels"] = [], taken: [number, number, number, number][] = [];
  for (const [i, whose] of (["theirs", "yours"] as const).entries()) {
    const path = paths[whose], other = paths[whose === "theirs" ? "yours" : "theirs"];
    if (!path) continue;
    const start = Math.min(...edgesOf(path).map(([x]) => x)), wide = widthOf(names[i]) * letters.wide, x = Math.min(Math.max(0, start), 1000 - wide);
    const own = edgesOf(path).filter((point) => point[0] <= start + 5).map((point) => point[1]);
    const free = (y: number) => {
      const box: [number, number, number, number] = [x, y, x + wide, y + letters.tall];
      return ![path, other].some((band) => band && meets(band, box)) && !taken.some((one) => one[0] < box[2] && one[2] > box[0] && one[1] < box[3] && one[3] > box[1]);
    };
    const [above, below] = [Math.min(...own) - letters.tall * 1.1, Math.max(...own) + letters.tall * 0.15], y = free(above) ? above : free(below) ? below : above;
    taken.push([x, y, x + wide, y + letters.tall]);
    labels.push({ whose, x, y });
  }
  return { ...paths, guessed: (a?.guessed ?? "") + (b?.guessed ?? ""), figures, labels, months: monthsOf(theirs, gap) };
}
