import type { ChangedList } from "./lists";
import type { Point } from "./history";

/** Where a band is on one date: a rank, null for further down than the picture shows, undefined for not on the list at all. */
export type Place = number | null | undefined;
export interface Lane { top: number; height: number }

/** One date is one unit wide: the first part is where bands cross, the rest is flat and carries the name. */
export const CROSSING = 0.36;
/** How much broader the followed band's lane is than it would have been. */
const BROAD = 2;
const GAP = 0.004;

/** The lanes on one date, as shares of the picture's height. All are broad enough for a name, a higher rank a little broader, and the one of the band that is followed twice as broad. */
export function lanes(depth: number, broad: Place): Lane[] {
  const weights = Array.from({ length: depth }, (_, i) => (1.25 - (0.4 * i) / Math.max(1, depth - 1)) * (i + 1 === broad ? BROAD : 1));
  const all = weights.reduce((sum, weight) => sum + weight, 0);
  let top = 0;
  return weights.map((weight) => {
    const lane = { top, height: weight / all };
    top += lane.height;
    return lane;
  });
}

const round = (n: number) => Math.round(n * 1000);

/** The outline of a band in a picture 1000 units high and 1000 wide per date. It comes in from before the first date when it was there then. */
export function bandPath(places: Place[], lanesAt: Lane[][]): string {
  const at = (date: number) => {
    const place = places[date], list = lanesAt[date];
    if (place == null || place > list.length) return [1.03, 1.03 + list.at(-1)!.height];
    const { top, height } = list[place - 1];
    return [top, top + height - GAP];
  };
  const pieces: string[] = [];
  for (let from = 0; from < places.length; from++) {
    if (places[from] === undefined) continue;
    let to = from;
    while (to + 1 < places.length && places[to + 1] !== undefined) to++;
    const run = Array.from({ length: to - from + 1 }, (_, i) => at(from + i));
    const left = from ? from + CROSSING * 0.75 : -2, right = to === places.length - 1 ? to + 1 : to + 1.08, mid = CROSSING / 2;
    let upper = `M${round(left)} ${round(run[0][0])}`, lower = "";
    for (let i = 1; i < run.length; i++) {
      const x = from + i, end = x + CROSSING;
      upper += `H${round(x)}C${round(x + mid)} ${round(run[i - 1][0])} ${round(x + mid)} ${round(run[i][0])} ${round(end)} ${round(run[i][0])}`;
      lower = `H${round(end)}C${round(x + mid)} ${round(run[i][1])} ${round(x + mid)} ${round(run[i - 1][1])} ${round(x)} ${round(run[i - 1][1])}` + lower;
    }
    pieces.push(`${upper}H${round(right)}V${round(run.at(-1)![1])}${lower}H${round(left)}Z`);
    from = to;
  }
  return pieces.join("");
}

/** Whether two bands change places on the way to date `i`. Null is below the picture, undefined is no band at all. */
export function crosses(a: Place[], b: Place[], i: number): boolean {
  if (!i || [a[i], a[i - 1], b[i], b[i - 1]].includes(undefined)) return false;
  return ((a[i - 1] ?? 99) - (b[i - 1] ?? 99)) * ((a[i] ?? 99) - (b[i] ?? 99)) < 0;
}

/**
 * Ink is for what moved, four at the most: number 1 for the band that is followed, 2 to 4 for the largest other moves.
 * Whoever is missing from the answer is unprinted. Inks 2 and 3 mix to a dull colour, so they go to bands that don't cross.
 */
export function chooseInks(items: { id: string; places: Place[] }[], followed?: string): Map<string, number> {
  const far = (place: Place) => place ?? 11;
  const size = ({ places }: { places: Place[] }) => places.reduce<number>((sum, place, i) => (i ? sum + Math.abs(far(place) - far(places[i - 1])) : 0), 0);
  const others = items.filter((item) => item.id !== followed && size(item) > 0)
    .sort((a, b) => size(b) - size(a) || far(a.places.at(-1)) - far(b.places.at(-1))).slice(0, 3);
  const dull = (order: number[]) => {
    const a = others[order.indexOf(2)], b = others[order.indexOf(3)];
    return a && b ? a.places.filter((_, i) => crosses(a.places, b.places, i)).length : 0;
  };
  const best = [[2, 3, 4], [2, 4, 3], [4, 2, 3]].reduce((a, b) => (dull(b) < dull(a) ? b : a));
  const inks = new Map(others.map((item, i) => [item.id, best[i]]));
  const main = items.find((item) => item.id === followed);
  if (main && size(main) > 0) inks.set(main.id, 1);
  return inks;
}

/** Roughly how many letters wide a name is in the condensed face, so that CSS can fit it on its band without measuring. */
export function widthOf(name: string): number {
  let width = 0;
  for (const letter of name) width += /[\u1100-\u11ff\u2e80-\uffef]/.test(letter) ? 2.6 : /[MWmw@—]/.test(letter) ? 1.5 : /[iljtfrI.,'’!: ]/.test(letter) ? 0.62 : /[\u0590-\u08ff]/.test(letter) ? 1.1 : 1.02;
  return Math.max(4, Math.round(width * 10) / 10);
}

/** The width of the longer line when a name is split over two lines at its best space. */
export function halfOf(name: string): number {
  const words = name.split(/\s+/);
  return Math.min(widthOf(name), ...words.slice(1).map((_, i) => Math.max(widthOf(words.slice(0, i + 1).join(" ")), widthOf(words.slice(i + 1).join(" ")))));
}

export const day = (iso: string | Date, month: "long" | "short" = "long") => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month, timeZone: "UTC" });

/** One artist or song through all saved lists, oldest first, in a sentence. */
export function lifeOf(name: string, points: Point[]): string {
  const first = points.findIndex(({ rank }) => rank), last = points.findLastIndex(({ rank }) => rank);
  if (first < 0) return `${name} is not on any saved list.`;
  const best = Math.min(...points.map(({ rank }) => rank ?? 99)), then = points[first].rank!, now = points[last].rank!;
  const came = first ? `${name} came in at ${then} on ${day(points[first].at)}` : `${name} was number ${then} on ${day(points[0].at)}`;
  if (last < points.length - 1) return `${came}${best < then ? `, got as high as ${best}` : ""} and was last seen on ${day(points[last].at)}.`;
  if (first === last) return `${came}, on the latest list.`;
  if (points.every(({ rank }) => rank === now)) return `${name} has been number ${now} on every list since ${day(points[0].at)}.`;
  return `${came}${best < now && best < then ? `, got as high as ${best}` : ""} and is now ${now}.`;
}

/** The dashboard's headline: the one thing you would tell a friend. When nothing is worth that, the number 1 is. `id` is the band it is about. */
export function headlineOf({ items, comparedWith }: Pick<ChangedList, "items" | "comparedWith">): { text: string; id?: string } {
  const first = items[0], top = items.filter((item) => item.rank <= 10);
  if (!comparedWith || !first) return { text: "" };
  if (first.movement === "up") return { text: `${first.name} is your new number\u00a01`, id: first.id };
  if (first.movement !== "same") return { text: `${first.name} is ${first.movement === "back" ? "back" : "new"}, straight in at number\u00a01`, id: first.id };
  const arrival = top.find((item) => item.movement === "new" || item.movement === "back");
  if (arrival) return { text: `${arrival.name} is ${arrival.movement} at number\u00a0${arrival.rank}`, id: arrival.id };
  const climbers = top.filter((item) => item.movement === "up").sort((a, b) => b.previousRank! - b.rank - (a.previousRank! - a.rank));
  const entered = climbers.find((item) => item.previousRank! > 10);
  if (entered) return { text: `${entered.name} climbed into your top\u00a0ten`, id: entered.id };
  if (climbers[0] && climbers[0].previousRank! - climbers[0].rank > 1) return { text: `${climbers[0].name} climbed\u00a0${climbers[0].previousRank! - climbers[0].rank}, to number\u00a0${climbers[0].rank}`, id: climbers[0].id };
  const returned = items.find((item) => item.movement === "back");
  if (returned) return { text: `${returned.name} is back on your list`, id: returned.id };
  return { text: `${first.name} is still your number\u00a01`, id: first.id };
}
