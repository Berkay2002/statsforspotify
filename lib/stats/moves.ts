import type { Movement } from "./changes";

interface Moved { id: string; rank: number; previousRank: number | null; movement: Movement | null }

/** Whoever was not on the list came from below its fifty places. */
const steps = ({ rank, previousRank }: Pick<Moved, "rank" | "previousRank">) => Math.abs((previousRank ?? 51) - rank);

/** Ink for the largest moves, the higher rank first when they are equal. `taken` are the inks that already stand for someone on the page: they keep theirs, and nobody else gets it. */
export function inkMoves(items: Moved[], taken: ReadonlyMap<string, number> = new Map()): Map<string, number> {
  const free = [1, 2, 3, 4].filter((ink) => ![...taken.values()].includes(ink));
  const moved = items.filter(({ id, movement }) => movement && movement !== "same" && !taken.has(id)).sort((a, b) => steps(b) - steps(a) || a.rank - b.rank);
  return new Map([...taken, ...moved.slice(0, free.length).map((item, i) => [item.id, free[i]] as const)]);
}

/** How thick the piece of band beside a name is, when the row is 60 high. */
export const BAND = 28;

/** Where that band starts and ends, as the heights of its upper edge: it comes up from below or down from above, and the further the move, the steeper: one place, two, four, or eight and more. In steps of 4, so that its pieces meet on whole pixels. */
export function bendOf(item: Pick<Moved, "rank" | "previousRank" | "movement">): { from: number; to: number } {
  const middle = (60 - BAND) / 2;
  if (item.movement !== "up" && item.movement !== "down") return { from: middle, to: middle };
  const lift = 4 * Math.min(4, Math.round(1 + Math.log2(steps(item)))) * (item.movement === "up" ? 1 : -1);
  return { from: middle + lift, to: middle - lift };
}
