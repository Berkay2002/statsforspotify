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

/** What a bend has to keep of the band's breadth, in a picture `aspect` times as high as one date is wide. Its edges may reach `room` further than the crossing, both sides together. */
export interface Bend { aspect: number; keep: number; room?: number }

/**
 * How a steep band bends. Its two edges are as far apart in height everywhere, so it would get thin: the edge that is outside the first turn starts `apart` before the other
 * and ends as much before it, both measured in dates. What `room` cannot take makes the curves shorter, `wide`, and so steeper.
 */
export function bendOf(from: Lane, to: Lane, { aspect, keep, room = 0 }: Bend) {
  const drop = Math.abs(to.top + to.height / 2 - from.top - from.height / 2) * aspect, least = Math.min(from.height, to.height) * aspect * keep, high = ((from.height + to.height) / 2) * aspect;
  const width = (apart: number) => CROSSING - Math.max(0, apart - room);
  let apart = 0;
  for (let i = 0; i < 12; i++) { // each answer changes the width that is left for the curves, and so the next
    const slope = (2 * drop) / width(apart) || 1e-9;
    apart = (apart + Math.min(CROSSING * 0.5, Math.max(0, (least * Math.hypot(1, slope) - high) / slope))) / 2;
  }
  if (apart < 0.002) apart = 0;
  return { apart, wide: width(apart), before: Math.min(apart, room) / 2 };
}

/** The outline of a band in a picture 1000 units high and 1000 wide per date, from its lane on each date. Without one it is cut. It comes in from before the first date when it was there then, and runs on past the last one: the line round it stays outside the picture. */
export function bandPath(places: (Lane | undefined)[], bend: Bend = { aspect: 0, keep: 0 }): string {
  const at = (date: number) => [places[date]!.top, places[date]!.top + places[date]!.height - GAP];
  const pieces: string[] = [];
  for (let from = 0; from < places.length; from++) {
    if (places[from] === undefined) continue;
    let to = from;
    while (to + 1 < places.length && places[to + 1] !== undefined) to++;
    const run = Array.from({ length: to - from + 1 }, (_, i) => at(from + i));
    const left = from ? from + CROSSING * 0.75 : -2, right = to + 1.08;
    let upper = `M${round(left)} ${round(run[0][0])}`, lower = "";
    for (let i = 1; i < run.length; i++) {
      const x = from + i, { apart, wide, before } = bendOf(places[x - 1]!, places[x]!, bend), rises = run[i][0] < run[i - 1][0];
      // Where an edge starts and ends to bend, and its handles
      const edge = (first: boolean) => { const a = x - before + (first ? 0 : apart); return [a, a + wide / 2, a + wide / 2, a + wide].map(round); };
      const up = edge(rises), low = edge(!rises);
      upper += `H${up[0]}C${up[1]} ${round(run[i - 1][0])} ${up[2]} ${round(run[i][0])} ${up[3]} ${round(run[i][0])}`;
      lower = `H${low[3]}C${low[2]} ${round(run[i][1])} ${low[1]} ${round(run[i - 1][1])} ${low[0]} ${round(run[i - 1][1])}` + lower;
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

/** On a computer, where both dates have names, more than so much between two lists is drawn calmly. In the stand-in a week apart is 3 at the most, nearly always, and a month or more is above it. */
export const RESTLESS = 3;

/** How much the unprinted bands do between two dates: every pair that crosses, and everyone who came into the ranks or left them. */
export function restless(items: Placed[], depth: number, followed?: string): number {
  const inks = chooseInks(items, followed), { at } = rowsOf(items, 2, depth, followed), plain = items.filter(({ id }) => !inks.has(id)).map(({ id }) => at.get(id)!);
  const crossings = plain.reduce((sum, [then, now], i) => sum + plain.slice(i + 1).filter(([a, b]) => then !== undefined && now !== undefined && a !== undefined && b !== undefined && (then - a) * (now - b) < 0).length, 0);
  const inside = (row?: number) => row !== undefined && row < depth;
  return crossings + [...at.values()].filter(([then, now]) => inside(then) !== inside(now)).length;
}

/** How much of a band is seen on its way from one lane to another behind a band on top of it, on a phone, where they are steepest. */
const seenBehind = (under: [Lane, Lane], over: [Lane, Lane], main: boolean) => {
  const wayOf = ([from, to]: [Lane, Lane], keep: number) => {
    const { apart, wide } = bendOf(from, to, { aspect: 1 / Math.min(from.height, to.height) / 5.4, keep, room: 0.07 }), middle = (lane: Lane) => lane.top + lane.height / 2, drop = middle(to) - middle(from);
    // Its edges stand beside each other, and so it is higher where it is steep
    return (p: number) => { const half = (from.height + (to.height - from.height) * p) / 2 + (4 * p * (1 - p) * Math.abs(drop) * apart) / wide, at = middle(from) + drop * p; return [at - half, at + half]; };
  };
  const [one, two] = [wayOf(under, 0.6), wayOf(over, main ? 0.8 : 0.6)];
  let seen = 0;
  for (let i = 1; i < 10; i++) { const [top, foot] = one(i / 10), [high, low] = two(i / 10); seen += (1 - Math.max(0, Math.min(foot, low) - Math.max(top, high)) / (foot - top)) / 9; }
  return seen;
};
/** Less than this is a sliver. */
const SEEN = 0.45;

/**
 * The calm picture of two dates: the ranks of today are whole lanes from edge to edge, and only three bands at the most come from their old rank and cross over them.
 * The followed one is always among them when it moved, then the largest moves. At most two come from below the ranks, on a row of their own there.
 * One that another would hide most of the way, going the same way, makes room for the next, but not for one that hardly moved: that would have ink where a large move has a word.
 * Without an old rank there is nowhere to come from: whoever is followed is then printed on its own lane.
 */
export function calm(items: Placed[], depth: number, followed?: string) {
  const now = ({ places }: Placed) => places.at(-1) ?? Infinity, then = ({ places }: Placed) => places[0] ?? 0;
  const today = items.filter((item) => now(item) <= depth), main = today.find(({ id }) => id === followed), still = !!main && then(main) === now(main);
  const far = (item: Placed) => (then(item) ? Math.abs(then(item) - now(item)) : 0);
  /** The lanes when these come from their old rank, and the way of each. */
  const drawn = (some: Placed[]) => {
    const below = some.filter((item) => then(item) > depth).sort((a, b) => then(a) - then(b)), all = lanes(depth, main && now(main) - 1, still ? BROAD_STILL : BROAD, below.length);
    const height = Math.min(...all.slice(0, depth).map((lane) => lane.height)); // the followed one is broad where it is now, and starts like the others
    const old = (item: Placed) => { const lane = all[then(item) > depth ? depth + below.indexOf(item) : then(item) - 1]; return then(item) > depth ? lane : { top: lane.top + (lane.height - height) / 2, height }; };
    return { below, all, way: (item: Placed): [Lane, Lane] => [old(item), all[now(item) - 1]] };
  };
  let hidden = false;
  const sweeping: Placed[] = [], most = main && !still && !far(main) ? 2 : 3; // the followed one that is new is the third
  /** Whether one of these is hardly seen behind one that goes the same way: two that change places are seen on both sides of each other. The followed one lies on top, and of the others the one that is lower today. */
  const sliver = (some: Placed[]) => {
    const { way } = drawn(some), layers = [...today.filter((item) => item !== main && some.includes(item)), ...(main && some.includes(main) ? [main] : [])];
    return layers.some((item, i) => far(item) > 2 && layers.slice(i + 1).some((over) => (then(item) > now(item)) === (then(over) > now(over)) && seenBehind(way(item), way(over), over === main) < SEEN));
  };
  for (const item of today.filter(far).sort((a, b) => Number(b === main) - Number(a === main) || far(b) - far(a) || now(a) - now(b))) {
    if (sweeping.length >= most || (then(item) > depth && sweeping.filter((one) => then(one) > depth).length >= 2)) continue;
    if (hidden && item !== main && far(item) < 3) continue;
    if (sliver([...sweeping, item])) hidden = true; else sweeping.push(item);
  }
  const { below, all, way } = drawn(sweeping);
  const others = sweeping.filter((item) => item !== main).sort((a, b) => far(b) - far(a));
  return {
    today, still, below: below.length, lanes: all.slice(0, depth),
    inks: new Map([...(main && !still ? [main] : []), ...others].map(({ id }, i) => [id, main && !still ? i + 1 : i + 2])),
    at: new Map(today.map((item) => [item.id, [sweeping.includes(item) ? way(item)[0] : undefined, all[now(item) - 1]] as const])),
  };
}

/** Roughly how many letters wide a name is in the condensed face, so that CSS can fit it on its band without measuring. */
export function widthOf(name: string): number {
  let width = 0;
  for (const letter of name) width += /[\u1100-\u11ff\u2e80-\uffef]/.test(letter) ? 2.6 : /[MWmw@&—]/.test(letter) ? 1.5 : /[iljtfrI.,'’!: ]/.test(letter) ? 0.62 : /[\u0590-\u08ff]/.test(letter) ? 1.1 : 1.02;
  return Math.max(4, Math.round(width * 10) / 10);
}

/** The width of the longer line when a name is split over two lines at its best space. */
export function halfOf(name: string): number {
  const words = name.split(/\s+/);
  return Math.min(widthOf(name), ...words.slice(1).map((_, i) => Math.max(widthOf(words.slice(0, i + 1).join(" ")), widthOf(words.slice(i + 1).join(" ")))));
}

/** The width of its longest word, or part of one with a hyphen: a name never gets less room than that. */
export const wordOf = (name: string): number => Math.max(...name.split(/[\s-]+/).map(widthOf));

/** For a name with Arabic, Indic, Thai or other signs that stand far above and below their line: `data-signs` in bands.css keeps them off the words around it. */
export const signsOf = (name: string) => /[\u0600-\u109f\u1780-\u17ff]/.test(name) || undefined;

export const day = (iso: string | Date, month: "long" | "short" = "long") => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month, timeZone: "UTC" });

/** The day a list was saved, for beside "Today": one from another year says so. */
export const dayThen = (iso: string, now = new Date()) => (iso.slice(0, 4) === now.toISOString().slice(0, 4) ? day(iso) : `${day(iso, "short")} ${iso.slice(0, 4)}`);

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

/** The dashboard's headline: a name and the one thing that happened, never more, since the bands show the rest. When little moved in the top ten, it is who came in below it, and else the number 1. `id` is the band it is about. */
export function headlineOf({ items, comparedWith }: Pick<ChangedList, "items" | "comparedWith">): { text: string; id?: string } {
  const first = items[0], top = items.filter((item) => item.rank <= 10);
  if (!comparedWith || !first) return { text: "" };
  if (first.movement === "up") return { text: `${shortName(first.name)} climbed to number\u00a01`, id: first.id };
  const arrival = top.find((item) => item.movement === "new" || item.movement === "back");
  if (arrival) return { text: `${shortName(arrival.name)} is ${arrival.movement} at number\u00a0${arrival.rank}`, id: arrival.id };
  const climbers = top.filter((item) => item.movement === "up").sort((a, b) => b.previousRank! - b.rank - (a.previousRank! - a.rank));
  const entered = climbers.find((item) => item.previousRank! > 10);
  if (entered) return { text: `${shortName(entered.name)} climbed into your top\u00a0ten`, id: entered.id };
  if (climbers[0] && climbers[0].previousRank! - climbers[0].rank > 1) return { text: `${shortName(climbers[0].name)} climbed\u00a0${climbers[0].previousRank! - climbers[0].rank}`, id: climbers[0].id };
  const below = items.find((item) => item.movement === "new" || item.movement === "back");
  if (below) return { text: `${shortName(below.name)} is ${below.movement} at number\u00a0${below.rank}`, id: below.id };
  return { text: `${shortName(first.name)} is still your number\u00a01`, id: first.id };
}

/** Whether two bands change places on the way to date `i`. Null is below the picture, undefined is no band at all. */
export function crosses(a: Place[], b: Place[], i: number): boolean {
  if (!i || [a[i], a[i - 1], b[i], b[i - 1]].includes(undefined)) return false;
  return ((a[i - 1] ?? 99) - (b[i - 1] ?? 99)) * ((a[i] ?? 99) - (b[i] ?? 99)) < 0;
}
