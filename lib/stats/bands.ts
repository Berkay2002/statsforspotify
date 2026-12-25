import type { ChangedList } from "./lists";
import type { Point } from "./history";

/** Where someone is on one date: a rank, null for just gone from the list, undefined for nothing to show there. */
export type Place = number | null | undefined;
export interface Placed { id: string; places: Place[] }
export interface Lane { top: number; height: number }

/** One date is one unit wide: the first part is where bands cross, the rest is flat and carries the name. */
export const CROSSING = 0.36;
/** How much broader the followed band's lane is than it would have been. */
export const BROAD = 2;
/** The same for a followed band that has not moved: size is all it has. */
export const BROAD_STILL = 3.5;
const GAP = 0.004;

/** The rows under the last rank: at most so many on each side, and so high beside the others. */
const MOST_BELOW = 4;
export const LOWER = 0.75;

/**
 * Which row everyone stands on at each date, 0 for the first. Below the `depth` ranks stand those who come from further down or fall out,
 * by rank, and last those who are gone, so that every band runs from a real place to a real place. When there are more than MOST_BELOW of them
 * the lowest have no row there: their band begins or ends with a cut on the row it does have.
 */
export function rowsOf(items: Placed[], dates: number, depth: number, followed?: string): { at: Map<string, (number | undefined)[]>; below: number[] } {
  const inside = (place: Place) => place != null && place <= depth, low = (place: Place) => place ?? Infinity;
  const below = Array.from({ length: dates }, (_, date) => items
    .filter(({ places }) => places[date] !== undefined && !inside(places[date]) && (inside(places[date - 1]) || inside(places[date + 1])))
    .sort((a, b) => Number(b.id === followed) - Number(a.id === followed) || (low(a.places[date]) < low(b.places[date]) ? -1 : 1)).slice(0, MOST_BELOW)
    .sort((a, b) => (low(a.places[date]) < low(b.places[date]) ? -1 : 1)).map(({ id }) => id));
  const at = new Map(items.map(({ id, places }) => [id, below.map((ids, date) => (inside(places[date]) ? places[date]! - 1 : ids.includes(id) ? depth + ids.indexOf(id) : undefined))]));
  return { at, below: below.map((ids) => ids.length) };
}

/** The lanes on one date, as shares of the picture's height. All ranks are as broad, except the row of whoever is followed, and `below` lower rows follow them. */
export function lanes(depth: number, broadRow?: number, much = BROAD, below = 0): Lane[] {
  const weights = Array.from({ length: depth + below }, (_, row) => (row === broadRow ? much : row < depth ? 1 : LOWER));
  const all = weights.reduce((sum, weight) => sum + weight, 0);
  let top = 0;
  return weights.map((weight) => {
    const lane = { top, height: weight / all };
    top += lane.height;
    return lane;
  });
}

const round = (n: number) => Math.round(n * 1000);

/** The outline of a band in a picture 1000 units high and 1000 wide per date, from its lane on each date. Without one it is cut. It comes in from before the first date when it was there then. */
export function bandPath(places: (Lane | undefined)[]): string {
  const at = (date: number) => [places[date]!.top, places[date]!.top + places[date]!.height - GAP];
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

/**
 * Ink is for what moved, four at the most: number 1 for the band that is followed, 2 to 4 for the largest other moves.
 * Whoever is missing from the answer is unprinted.
 */
export function chooseInks(items: Placed[], followed?: string): Map<string, number> {
  const far = (place: Place) => place ?? 11;
  // A fall counts down to 11, however far it went: it leaves the ten, and the rows below them are the quiet ones
  const size = ({ places }: Placed) => places.reduce<number>((sum, place, i) => (i ? sum + Math.abs(Math.min(far(place), Math.max(11, far(places[i - 1]))) - far(places[i - 1])) : 0), 0);
  const others = items.filter((item) => item.id !== followed && size(item) > 0)
    .sort((a, b) => size(b) - size(a) || far(a.places.at(-1)) - far(b.places.at(-1))).slice(0, 3);
  const inks = new Map(others.map((item, i) => [item.id, [4, 2, 3][i]]));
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

/** One artist or song through all saved lists, oldest first, in a sentence. A date from another year than the last one says its year. */
export function lifeOf(name: string, points: Point[]): string {
  const first = points.findIndex(({ rank }) => rank), last = points.findLastIndex(({ rank }) => rank);
  if (first < 0) return `${name} is not on any saved list.`;
  const dayOf = ({ at }: Point) => day(at) + (at.slice(0, 4) === points.at(-1)!.at.slice(0, 4) ? "" : ` ${at.slice(0, 4)}`);
  const best = Math.min(...points.map(({ rank }) => rank ?? 99)), then = points[first].rank!, now = points[last].rank!;
  const came = first ? `${name} came in at ${then} on ${dayOf(points[first])}` : `${name} was number ${then} on ${dayOf(points[0])}`;
  if (last < points.length - 1) return `${came}${best < then ? `, got as high as ${best}` : ""} and was last seen on ${dayOf(points[last])}.`;
  if (first === last) return `${came}, on the latest list.`;
  if (points.every(({ rank }) => rank === now)) return `${name} has been number ${now} on every list since ${dayOf(points[0])}.`;
  return `${came}${best < now && best < then ? `, got as high as ${best}` : ""} and is now ${now}.`;
}

/** A name for a title. One that would fill several lines is cut after a whole word: its band has all of it. */
export function shortName(name: string): string {
  const letters = Array.from(name);
  if (letters.length <= 32) return name;
  const start = letters.slice(0, 32).join(""), word = letters[32] === " " ? start : start.replace(/\s+\S*$/, "");
  return `${word.replace(/[\s\p{P}]+$/u, "") || start}…`;
}

/** The dashboard's headline: a name and the one thing that happened, never more, since the bands show the rest. When nothing did, it is the number 1. `id` is the band it is about. */
export function headlineOf({ items, comparedWith }: Pick<ChangedList, "items" | "comparedWith">): { text: string; id?: string } {
  const first = items[0], top = items.filter((item) => item.rank <= 10);
  if (!comparedWith || !first) return { text: "" };
  if (first.movement === "up") return { text: `${shortName(first.name)} is your new number\u00a01`, id: first.id };
  const arrival = top.find((item) => item.movement === "new" || item.movement === "back");
  if (arrival) return { text: `${shortName(arrival.name)} is ${arrival.movement} at number\u00a0${arrival.rank}`, id: arrival.id };
  const climbers = top.filter((item) => item.movement === "up").sort((a, b) => b.previousRank! - b.rank - (a.previousRank! - a.rank));
  const entered = climbers.find((item) => item.previousRank! > 10);
  if (entered) return { text: `${shortName(entered.name)} climbed into your top\u00a0ten`, id: entered.id };
  if (climbers[0] && climbers[0].previousRank! - climbers[0].rank > 1) return { text: `${shortName(climbers[0].name)} climbed\u00a0${climbers[0].previousRank! - climbers[0].rank}`, id: climbers[0].id };
  const returned = items.find((item) => item.movement === "back");
  if (returned) return { text: `${shortName(returned.name)} is back`, id: returned.id };
  return { text: `${shortName(first.name)} is still your number\u00a01`, id: first.id };
}

/** Whether two bands change places on the way to date `i`. Null is below the picture, undefined is no band at all. */
export function crosses(a: Place[], b: Place[], i: number): boolean {
  if (!i || [a[i], a[i - 1], b[i], b[i - 1]].includes(undefined)) return false;
  return ((a[i - 1] ?? 99) - (b[i - 1] ?? 99)) * ((a[i] ?? 99) - (b[i] ?? 99)) < 0;
}
