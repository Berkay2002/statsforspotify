import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type { TimeRange } from "@/lib/spotify/types";
import { day } from "./bands";
import type { StatsItemType } from "./navigation";
import { everyPage, fetchPlaces, isRelease, type Known } from "./timeline";

/** The artist, song or album at the top of one list, and which one when it is saved. */
export interface FirstPlace extends Known { name: string; at: string; list?: string; imageUrl?: string | null; by?: string | null }

/** One of them at the top without a break: from the first list to the last one that says so. It lasted until the next one's first list, or until `to` when nobody knows what came after it. Null is still. */
export interface Reign { id: string; name: string; from: string; to: string; until: string | null }

const DAY = 86_400_000;

/** Lists in a row with the same one on top, oldest first, each under the name of the newest list, because Spotify can rename them. After a long time without a list a new reign starts, because nobody knows what was in between. Only a list of today says who is number one today. */
export function reignsOf(oldestFirst: FirstPlace[], now: Date): Reign[] {
  const time = oldestFirst.map(({ at }) => Date.parse(at));
  // The usual time between two lists. With few lists the shorter one counts, or the pause itself would look usual.
  const gaps = time.slice(1).map((t, i) => t - time[i]).sort((a, b) => a - b), usual = gaps.length > 1 ? gaps[(gaps.length - 1) >> 1] : 0, long = Math.max(21 * DAY, 3 * usual);
  const reigns: Reign[] = [], names = new Map(oldestFirst.map(({ id, name }) => [id, name]));
  oldestFirst.forEach(({ id, at }, i) => {
    const last = reigns.at(-1);
    const missing = i > 0 && time[i] - time[i - 1] > long;
    if (last?.id === id && !missing) { last.to = at; return; }
    if (last) last.until = missing ? last.to : at;
    reigns.push({ id, name: names.get(id)!, from: at, to: at, until: null });
  });
  const last = reigns.at(-1);
  if (last && last.to.slice(0, 10) < now.toISOString().slice(0, 10)) last.until = last.to;
  return reigns;
}

/** Everyone under the name Spotify has for them now, which may have come after their time at the top. `newestFirst` holds today's list and then saved ones, whatever the rank. */
export function withNewestNames(reigns: Reign[], newestFirst: { id: string; name: string }[]): Reign[] {
  const names = new Map(newestFirst.toReversed().map(({ id, name }) => [id, name]));
  return reigns.map((reign) => ({ ...reign, name: names.get(reign.id) ?? reign.name }));
}

/** A reign with where it starts and ends, in per cent of the strip. */
export type Part = Reign & { start: number; end: number };

/** The last year up to now, or less when there are no older lists. Nobody gets less than 2 per cent, so that a single list can still be seen, and the rest give up a little for it. */
export function stripOf(reigns: Reign[], now: Date): Part[] {
  const end = now.getTime(), start = Math.max(Date.parse(reigns[0].from), end - 365 * DAY);
  const shown = reigns.map((reign) => ({ reign, from: Math.max(start, Date.parse(reign.from)), to: reign.until ? Date.parse(reign.until) : end })).filter(({ to }) => to >= start);
  const least = Math.min(2, 40 / shown.length), share = (time: number) => (100 * time) / Math.max(1, end - start), over = (time: number) => Math.max(0, share(time) - least);
  const pauses = 100 - shown.reduce((sum, { from, to }) => sum + share(to - from), 0);
  const scale = (100 - least * shown.length) / Math.max(1, pauses + shown.reduce((sum, { from, to }) => sum + over(to - from), 0));
  let at = 0, last = start;
  return shown.map(({ reign, from, to }) => {
    const begins = at + share(from - last) * scale;
    at = begins + least + over(to - from) * scale;
    last = to;
    return { ...reign, start: begins, end: at };
  });
}

/** Whether the strip has a year to tell: not when the same one was there all along, and not when nothing on it is older than the last few weeks, after a pause of more than a year. */
export const showsAYear = (parts: Part[]) => parts.length > 1 && parts[0].start < 90;

/** Someone who changes number one every few days would get a barcode, so there the stays of less than about two weeks are left unprinted. All of them stand in the list under the strip. */
export const shortStays = (parts: Part[]) => new Set(parts.length > 12 ? parts.slice(0, -1).filter(({ start, end }) => end - start < 3.5) : []);

/** Which pieces hold their name in a strip so many rem wide. Whoever comes last always does: that piece takes what it needs from the others. The first and the last keep to the margin of the page. The same sum is in .ones-wide in lists.css. */
export function namedInside(parts: Part[], need: (part: Part) => number, wide: number, margin = 2.5): Part[] {
  const last = parts.at(-1)!, share = (part: Part) => (wide * (part.end - part.start)) / 100, line = 0.25; // what parts two neighbours
  const own = share(last), grown = Math.max(own, Math.min(0.45 * wide, need(last) + line + (last.end > 99.99 ? margin : 0))), left = own < wide ? (wide - grown) / (wide - own) : 1;
  return parts.filter((part, i) => part === last || share(part) * left - line - (i ? 0 : margin) >= need(part));
}

/**
 * An ink for each of the four who were number one the longest, of those whose name stands on the strip (`named`): an ink without a name says nothing. Nobody shares one, so neighbours never do.
 * Inks 3 and 4 are the same colour by day to many who can't tell red from green, so they go to two who never stand beside each other, if there are such two.
 */
export function inkReigns(parts: Part[], named = parts): Map<string, number> {
  const held = new Map<string, number>();
  for (const { id, start, end } of parts) held.set(id, (held.get(id) ?? 0) + end - start);
  // Rounded, so that of two who were there equally long the same one has the ink on every visit
  const four = [...new Set(named.map(({ id }) => id))].sort((a, b) => Math.round(1e6 * (held.get(b)! - held.get(a)!))).slice(0, 4);
  const beside = (a: string, b: string) => parts.some(({ id }, i) => (id === a && parts[i + 1]?.id === b) || (id === b && parts[i + 1]?.id === a));
  const apart = four.length < 4 ? [] : four.flatMap((a, i) => four.slice(i + 1).filter((b) => !beside(a, b)).map((b) => [a, b])).at(-1) ?? [];
  return new Map([...four.filter((id) => !apart.includes(id)), ...apart].map((id, i) => [id, i + 1]));
}

/** Whether a month needs its year, because the same month has come round again since. */
const needsYear = (iso: string, now: Date) => iso.slice(0, 7) <= `${now.getUTCFullYear() - 1}${now.toISOString().slice(4, 7)}`;
const withYear = (text: string, iso: string, now: Date) => (needsYear(iso, now) ? `${text} ${iso.slice(0, 4)}` : text);

/** "3 October", or "3 October 2025" about a year later. */
export const dayWithYear = (iso: string, now: Date) => withYear(day(iso), iso, now);

/** "25 to 31 December 2025", "3 March to 2 April": what both have in common is said once. */
export function daysText(from: string, to: string, now: Date): string {
  if (from.slice(0, 10) === to.slice(0, 10)) return dayWithYear(from, now);
  const first = from.slice(0, 7) === to.slice(0, 7) ? String(new Date(from).getUTCDate()) : from.slice(0, 4) === to.slice(0, 4) && needsYear(to, now) ? day(from) : dayWithYear(from, now);
  return `${first} to ${dayWithYear(to, now)}`;
}

/** "May to Sept", "Apr", "Dec 2025 to today", or "Today" on the first day. */
export function monthsText({ from, to, until }: Omit<Reign, "id" | "name">, now: Date): string {
  const month = (iso: string) => withYear(new Date(iso).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }), iso, now);
  if (until === null) return from.slice(0, 10) === now.toISOString().slice(0, 10) ? "Today" : `${month(from)} to today`;
  return from.slice(0, 7) === to.slice(0, 7) ? month(from) : `${month(from)} to ${month(to)}`;
}

/**
 * Where the pieces have no room for them, the names stand above and below the strip in turn, the longest stay first. A name that would cover another one is left out,
 * and so is one that the margin of the page keeps away from its own piece, today's too: its middle is over the piece and the piece's tick is under its words. `width` is how wide a label is and `edge` that margin; everything is in per cent of the strip.
 */
export function labelsOf(parts: Part[], width: (part: Part) => number, edge: number): Map<Part, { at: number; below: boolean }> {
  const labels = new Map<Part, { at: number; below: boolean }>();
  for (const part of parts.toSorted((a, b) => Math.round(1e6 * (b.end - b.start - (a.end - a.start))))) {
    const half = width(part) / 2, middle = (part.start + part.end) / 2, at = Math.min(100 - edge - half, Math.max(edge + half, middle)), odd = parts.indexOf(part) % 2 === 1;
    if (at < part.start || at > part.end || Math.abs(at - middle) > half * 0.8) continue;
    const below = [odd, !odd].find((row) => [...labels].every(([other, label]) => label.below !== row || Math.abs(label.at - at) >= half + width(other) / 2 + 1.5));
    if (below !== undefined) labels.set(part, { at, below });
  }
  return labels;
}

/** Number one of every past year, newest first: the last list of its December about a year. A year without a list then is left out. */
export function yearsOf(oldestFirst: FirstPlace[], now: Date): (FirstPlace & { year: number })[] {
  const years = new Map(oldestFirst.filter(({ at }) => at.slice(5, 7) === "12").map((one) => [Number(one.at.slice(0, 4)), one]));
  years.delete(now.getUTCFullYear());
  return [...years].map(([year, one]) => ({ ...one, year })).toReversed();
}

/** Who was number one on every saved list, oldest first. */
export async function fetchNumberOnes(supabase: SupabaseClient<Database>, userId: string, type: StatsItemType, timeRange: TimeRange): Promise<FirstPlace[]> {
  return await everyPage((from, to) => supabase.from(`${type}_rankings` as "artist_rankings").select(`id:${type}_id, name:${type}_name, at:created_at, imageUrl:${type}_image_url, ${type === "artist" ? "" : "list:snapshot_id, artistId:artist_id, by:artist_name, "}snapshots!inner()` as "*")
    .eq("user_id", userId).eq("rank", 1).eq("snapshots.time_range" as "id", timeRange).order("created_at").order("id").range(from, to)) as unknown as FirstPlace[];
}

/** One stay for a song or album that got another id in the middle of it: whoever is at the top has the newest id whose own page says number one there. Nothing is asked where no name has two ids. */
export async function underNewestIds(supabase: SupabaseClient<Database>, userId: string, type: StatsItemType, timeRange: TimeRange, oldestFirst: FirstPlace[]): Promise<FirstPlace[]> {
  const each = new Map(oldestFirst.map((one) => [one.id, one])), newestFirst = [...new Set(oldestFirst.toReversed().map(({ id }) => id))].map((id) => each.get(id)!);
  const more = newestFirst.filter((one) => newestFirst.some((other) => isRelease(one, other)));
  if (!more.length) return oldestFirst;
  const { places } = await fetchPlaces(supabase, userId, type, timeRange, more.map(({ id }) => id), more);
  return oldestFirst.map((one) => ({ ...one, id: more.find((other) => other.id === one.id || (isRelease(other, one) && places.get(other.id)!.ranks.get(one.list ?? "") === 1))?.id ?? one.id }));
}

/** The name each of these has on the newest saved list they are on, whatever the rank or the period: whoever left "4 weeks" can still be on "Year". */
export async function fetchSavedNames(supabase: SupabaseClient<Database>, userId: string, type: StatsItemType, ids: string[]): Promise<{ id: string; name: string }[]> {
  const newest = await Promise.all(ids.map((id) => supabase.from(`${type}_rankings` as "artist_rankings").select(`id:${type}_id, name:${type}_name` as "*")
    .eq("user_id", userId).eq(`${type}_id` as "artist_id", id).order("created_at", { ascending: false }).limit(1)));
  return newest.flatMap(({ data, error }) => {
    if (error) console.error("[lists] Could not get the newest name:", error);
    return (data ?? []) as unknown as { id: string; name: string }[];
  });
}
