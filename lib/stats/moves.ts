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
