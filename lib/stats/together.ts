export interface Column { id: string; ids: string[] }
/** One name in the picture: its place from the top on every list, from 0, or null where it isn't among the first ten. */
export interface Across { id: string; places: (number | null)[]; lists: number; ink: number | null }

const COUNT = ["none", "one", "two", "three", "four", "five", "six"];

function* orders<T>(items: T[]): Generator<T[]> {
  if (items.length < 2) yield items;
  for (const [i, first] of items.entries()) if (items.length > 1) for (const rest of orders(items.toSpliced(i, 1))) yield [first, ...rest];
}

/** The others in the order in which most bands run on from one list to the next. The first stays first, since that is you. */
export function bestOrder<T extends Column>(columns: T[]): T[] {
  const [first, ...others] = columns, common = (a: Column, b: Column) => a.ids.filter((id) => b.ids.includes(id)).length;
  const score = (all: Column[]) => all.slice(1).reduce((sum, one, i) => sum + common(all[i], one), 0);
  return [...orders(others)].map((some) => [first, ...some]).reduce((best, some) => (score(some) > score(best) ? some : best));
}

/** Every name on more than one list, the one on most lists first, and then the highest. The first four have an ink each, so that a colour is always one name; the others are unprinted. */
export function acrossOf(columns: Column[]): Across[] {
  const all = [...new Set(columns.flatMap(({ ids }) => ids))].map((id) => {
    const places = columns.map(({ ids }) => ids.indexOf(id)).map((place) => (place < 0 ? null : place));
    return { id, places, lists: places.filter((place) => place !== null).length, ink: null };
  }).filter(({ lists }) => lists > 1);
  const middle = ({ places, lists }: Omit<Across, "ink">) => places.reduce<number>((sum, place) => sum + (place ?? 0), 0) / lists;
  return all.sort((a, b) => b.lists - a.lists || middle(a) - middle(b)).map((one, i) => ({ ...one, ink: i < 4 ? i + 1 : null }));
}

/** The headline. Only the first ten of each list are counted, as in the picture. */
export function togetherText(name: string | null, lists: number, columns: number, withYou: boolean, what: string): string {
  if (!name) return `No ${what} is in two of ${withYou ? "your" : "their"} top\u00a0tens`;
  const whose = withYou ? "your" : "their";
  return lists === columns ? `${name} is in all ${COUNT[columns]} of ${whose} top\u00a0tens` : `${name} is in ${COUNT[lists]} of ${whose} ${COUNT[columns]} top\u00a0tens`;
}

/**
 * One band across the lists in a picture of 1000 by 1000, a column for each. It bends towards the end of a column, where no name stands,
 * is cut where somebody doesn't have it, and stays broad on a steep way because its two edges bend a little apart.
 */
export function acrossPath(places: (number | null)[], depth: number): string {
  const wide = 1000 / places.length, bend = 0.24 * wide, high = 1000 / depth, fine = (n: number) => Math.round(n * 10) / 10;
  let path = "";
  for (let i = 0; i < places.length; i++) {
    if (places[i] === null || places[i - 1] != null) continue;
    let end = i;
    while (places[end + 1] != null) end++;
    const top = (n: number) => places[n]! * high, curve = (x0: number, x1: number, y0: number, y1: number) => `C${fine((x0 + x1) / 2)} ${fine(y0)} ${fine((x0 + x1) / 2)} ${fine(y1)} ${fine(x1)} ${fine(y1)}`;
    let upper = `M${i ? fine(i * wide) : -5} ${fine(top(i))}`, lower = "";
    for (let n = i; n < end; n++) {
      const middle = (n + 0.87) * wide, apart = Math.max(-1, Math.min(1, (top(n + 1) - top(n)) / (3.5 * high))) * 0.1 * wide, [x0, x1] = [middle - bend / 2, middle + bend / 2];
      upper += `H${fine(x0 + apart)}${curve(x0 + apart, x1 + apart, top(n), top(n + 1))}`;
      lower = `H${fine(x1 - apart)}${curve(x1 - apart, x0 - apart, top(n + 1) + high, top(n) + high)}${lower}`;
    }
    path += `${upper}H${end === places.length - 1 ? 1005 : fine((end + 1) * wide)}V${fine(top(end) + high)}${lower}H${i ? fine(i * wide) : -5}Z`;
  }
  return path;
}
