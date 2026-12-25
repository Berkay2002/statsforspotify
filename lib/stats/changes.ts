export type Movement = "up" | "down" | "same" | "new" | "back";

/** null: nothing to compare with yet, so nothing has moved. `earlier` holds ids that were on an older list than `previousRank`'s. */
export function movementOf(
  item: { id: string; rank: number; previous_rank?: number | null },
  { compared, earlier }: { compared: boolean; earlier?: ReadonlySet<string> },
): Movement | null {
  if (!compared) return null;
  const previous = item.previous_rank;
  if (previous == null) return earlier?.has(item.id) ? "back" : "new";
  return previous > item.rank ? "up" : previous < item.rank ? "down" : "same";
}

/** "Up 5, from 8 to 3" in two pieces, for where there is only room to show the first. */
export function movementParts(...change: Parameters<typeof movementText>) {
  const [short, ...rest] = movementText(...change).split(/(?=, | at )/);
  return { short, rest: rest.join("") };
}

/** Spoken and written the same way everywhere: "Up 5, from 8 to 3". */
export function movementText(rank: number, previousRank: number | null | undefined, movement: Movement | null): string {
  if (movement === null) return `Number ${rank}`;
  if (movement === "new") return `New at ${rank}`;
  if (movement === "back") return `Back at ${rank}`;
  if (movement === "same") return `Still ${rank}`;
  return `${movement === "up" ? "Up" : "Down"} ${Math.abs(rank - previousRank!)}, from ${previousRank} to ${rank}`;
}

/** The same in a word or two for the end of a row, and nothing where nothing moved: "Up 5", "New". */
export function moveWord(rank: number, previousRank: number | null | undefined, movement: Movement | null): string | null {
  if (movement === null || movement === "same") return null;
  if (movement === "new" || movement === "back") return movement === "new" ? "New" : "Back";
  return movementParts(rank, previousRank, movement).short;
}
