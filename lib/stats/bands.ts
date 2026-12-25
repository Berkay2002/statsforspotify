import type { ChangedList } from "./lists";
import type { Timeline } from "./timeline";

/** Where a band is on one date: a rank, null for further down than the picture shows, undefined for not on the list at all. */
export type Place = number | null | undefined;

/** One date is one unit wide: the first part is where bands cross, the rest is flat and carries the name. */
export const CROSSING = 0.4;
const CUT = 0.3; // where a band that starts on a date is cut
export const INKS = 6;

/** The higher the rank, the broader the band. Shares of the picture's height. */
const WEIGHTS = [1.75, 1.42, 1.2, 1.06, 0.96, 0.88, 0.83, 0.8, 0.78, 0.76];
const GAP = 0.006;

export function lanes(depth = 10): { top: number; height: number }[] {
  const weights = WEIGHTS.slice(0, depth), sum = weights.reduce((a, b) => a + b, 0);
  let top = 0;
  return weights.map((weight) => { const lane = { top, height: weight / sum }; top += lane.height; return lane; });
}

const round = (n: number) => Math.round(n * 1000);

/** The outline of a band in a picture 1000 units high and 1000 wide per date. `open`: it comes in from before the first date and runs on after the last. */
export function bandPath(places: Place[], depth = 10, open = false): string {
  const lane = lanes(depth);
  const at = (place: number | null) => {
    if (place === null || place > depth) return [1.03, 1.03 + lane[depth - 1].height];
    const { top, height } = lane[place - 1];
    return [top, top + height - GAP];
  };
  const pieces: string[] = [];
  for (let from = 0; from < places.length; from++) {
    if (places[from] === undefined) continue;
    let to = from;
    while (to + 1 < places.length && places[to + 1] !== undefined) to++;
    const run = places.slice(from, to + 1).map((place) => at(place as number | null));
    const left = from === 0 && open ? 0 : from + CUT, right = to === places.length - 1 ? to + (open ? 4 : 1) : to + 1.12;
    const mid = CROSSING / 2;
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

/** Inks that turn grey where they cross, in both themes: ink 3 (blue or teal) with orange and brown. */
export const muddy = (a: number, b: number) => (a === 3 && (b === 2 || b === 6)) || (b === 3 && (a === 2 || a === 6));

/** Whether two bands change places on the way to date `i`. Null is below the picture, undefined is no band at all. */
export function crosses(a: Place[], b: Place[], i: number): boolean {
  if (!i || [a[i], a[i - 1], b[i], b[i - 1]].includes(undefined)) return false;
  return ((a[i - 1] ?? 99) - (b[i - 1] ?? 99)) * ((a[i] ?? 99) - (b[i] ?? 99)) < 0;
}

/** An ink (1 to INKS) for each item: its own by its id when that is free, never a neighbour's, and clean where it crosses another. */
export function assignInks(items: { id: string; places: Place[] }[]): Map<string, number> {
  const inks = new Map<string, number>();
  const best = (item: { places: Place[] }) => Math.min(...item.places.map((place) => place ?? 99));
  const sorted = items.toSorted((a, b) => best(a) - best(b));
  // The first round gives everyone an ink; the next ones let each choose again, now that all the others have theirs.
  for (let round = 0; round < 4; round++) for (const item of sorted) {
    const cost = new Array<number>(INKS + 1).fill(0);
    for (const other of items) {
      const taken = inks.get(other.id);
      if (!taken || other === item) continue;
      cost[taken] += 3; // use them all
      item.places.forEach((place, i) => {
        const beside = other.places[i], weight = i === item.places.length - 1 ? 100 : 1;
        const apart = place != null && beside != null ? Math.abs(place - beside) : 9;
        if (apart <= 2) cost[taken] += (apart === 2 ? 1 : 10) * weight;
        if (crosses(item.places, other.places, i)) for (let ink = 1; ink <= INKS; ink++) if (muddy(ink, taken)) cost[ink] += 6 * weight;
      });
    }
    const own = [...item.id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % INKS;
    // The last ink is the quietest one, so it only steps in when the others are taken.
    const order = Array.from({ length: INKS }, (_, i) => ((own + i) % INKS) + 1).sort((a, b) => cost[a] - cost[b] || +(a === INKS) - +(b === INKS));
    inks.set(item.id, order[0]);
  }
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

/** One sentence for each date of a timeline: what moved most since the date before it. */
export function storyOf({ items }: Timeline, date: number): string {
  if (date === 0) return "The first saved list. Nothing to compare with yet.";
  const moved = items.flatMap(({ name, ranks }) => {
    const now = ranks[date], before = ranks[date - 1];
    return now && before && now < before ? [{ name, now, before }] : [];
  }).sort((a, b) => b.before - b.now - (a.before - a.now) || a.now - b.now);
  if (moved[0]) return `${moved[0].name} climbed from ${moved[0].before} to ${moved[0].now}.`;
  return "Nothing climbed since the list before.";
}

/** One artist or song through a whole timeline, in a sentence or two. */
export function lifeOf({ dates, items }: Timeline, id: string): string {
  const { name, ranks } = items.find((item) => item.id === id)!;
  const first = ranks.findIndex(Boolean), last = ranks.findLastIndex(Boolean), best = Math.min(...ranks.map((rank) => rank ?? 99));
  const came = first ? `${name} came in at ${ranks[first]} on ${day(dates[first])}` : `${name} was number ${ranks[0]} on ${day(dates[0])}`;
  if (last < dates.length - 1) return `${came}${best < ranks[first]! ? `, got as high as ${best}` : ""} and was last seen on ${day(dates[last])}.`;
  const now = ranks[last]!;
  if (first === last) return `${came}, on the latest list.`;
  if (ranks.every((rank) => rank === now)) return `${name} has been number ${now} on every list since ${day(dates[0])}.`;
  return `${came}${best < now && best < ranks[first]! ? `, got as high as ${best}` : ""} and is now ${now}.`;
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
