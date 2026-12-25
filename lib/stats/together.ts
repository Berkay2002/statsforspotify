export interface Column { id: string; ids: string[] }
/** One row in the picture: its place from the top on every list, from 0, or null where it isn't among the first ten. */
export interface Across { id: string; places: (number | null)[]; lists: number; ink: number | null }

const count = (n: number) => ["none", "one", "two", "three", "four", "five", "six"][n] ?? n;

/**
 * Every name on more than one list, the one on most lists first, and then the highest. The first four have an ink each, so that a colour is
 * always one name; the others are unprinted. When you share few, everybody's number one follows, unprinted.
 */
export function acrossOf(columns: Column[]): Across[] {
  const all = [...new Set(columns.flatMap(({ ids }) => ids))].map((id) => {
    const places = columns.map(({ ids }) => ids.indexOf(id)).map((place) => (place < 0 ? null : place));
    return { id, places, lists: places.filter((place) => place !== null).length, ink: null };
  });
  const shared = all.filter(({ lists }) => lists > 1), middle = ({ places, lists }: Omit<Across, "ink">) => places.reduce<number>((sum, place) => sum + (place ?? 0), 0) / lists;
  const printed = shared.sort((a, b) => b.lists - a.lists || middle(a) - middle(b)).map((one, i) => ({ ...one, ink: i < 4 ? i + 1 : null }));
  return shared.length < 4 ? [...printed, ...all.filter(({ places, lists }) => lists === 1 && places.includes(0))] : printed;
}

/** The headline. Only the first ten of each list are counted, as in the picture. */
export function togetherText(name: string | null, lists: number, columns: number, withYou: boolean, what: string): string {
  if (!name || lists < 2) return `No ${what} is in two of ${withYou ? "your" : "their"} top\u00a0tens`;
  const whose = withYou ? "your" : "their";
  return lists === columns ? `${name} is in all ${count(columns)} of ${whose} top\u00a0tens` : `${name} is in ${count(lists)} of ${whose} ${count(columns)} top\u00a0tens`;
}
