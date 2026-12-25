import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type { TimeRange } from "@/lib/spotify/types";
import { day } from "./bands";
import type { StatsItemType } from "./navigation";
import { fetchPlaces, isRelease, type Known } from "./timeline";

/** The artist, song or album at the top of one list, and which one when it is saved. */
export interface FirstPlace extends Known { name: string; at: string; list?: string }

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

/** Teal and purple by day are the same colour to many who can't tell red from green. */
const alike = (a: number, b: number) => a !== b && a + b === 7;

/**
 * One of the four inks for everyone on the strip. The same one always has the same ink, whoever comes last has the first,
 * and two that stand beside each other never share one, nor two that look alike if that can be avoided. The ink used least comes first, so that all four are used.
 */
export function inkReigns(parts: Part[]): Map<string, number> {
  const beside = new Map<string, Set<string>>(), held = new Map<string, number>();
  parts.forEach(({ id, start, end }, i) => {
    held.set(id, (held.get(id) ?? 0) + end - start);
    beside.set(id, new Set([...(beside.get(id) ?? []), ...[parts[i - 1], parts[i + 1]].flatMap((other) => (other && other.id !== id ? [other.id] : []))]));
  });
  const print = (clash: (a: number, b: number) => boolean) => {
    const inks = new Map([[parts.at(-1)!.id, 1]]);
    const free = (id: string) => [1, 3, 2, 4].filter((ink) => [...beside.get(id)!].every((other) => !inks.has(other) || !clash(ink, inks.get(other)!)));
    const used = (ink: number) => [...inks.values()].filter((other) => other === ink).length;
    let tries = 0;
    const next = (): boolean => {
      if (inks.size === held.size) return true;
      if (++tries > 2000) return false;
      // Whoever has the fewest inks left to choose from goes first
      const [[id, choice]] = [...held.keys()].filter((id) => !inks.has(id)).map((id) => [id, free(id)] as const).sort(([a, x], [b, y]) => x.length - y.length || held.get(b)! - held.get(a)!);
      return choice.sort((a, b) => used(a) - used(b)).some((ink) => { inks.set(id, ink); return next() || (inks.delete(id), false); });
    };
    return next() ? inks : null;
  };
  // shortcut: five who all stood beside each other can't be told apart by four inks, then neighbours may share one; the edge between them still parts them
  return print((a, b) => a === b || alike(a, b)) ?? print((a, b) => a === b) ?? print(() => false)!;
}

/** Whether a month needs its year, because the same month has come round again since. */
const needsYear = (iso: string, now: Date) => iso.slice(0, 7) <= `${now.getUTCFullYear() - 1}${now.toISOString().slice(4, 7)}`;
const withYear = (text: string, iso: string, now: Date) => (needsYear(iso, now) ? `${text} ${iso.slice(0, 4)}` : text);

/** "3 October", or "3 October 2025" about a year later. */
export const dayWithYear = (iso: string, now: Date) => withYear(day(iso), iso, now);

/** "May to September", "April", "December 2025 to today", or "Today" on the first day. */
export function monthsText({ from, to, until }: Omit<Reign, "id" | "name">, now: Date): string {
  const month = (iso: string) => withYear(new Date(iso).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" }), iso, now);
  if (until === null) return from.slice(0, 10) === now.toISOString().slice(0, 10) ? "Today" : `${month(from)} to today`;
  return from.slice(0, 7) === to.slice(0, 7) ? month(from) : `${month(from)} to ${month(to)}`;
}

/**
 * Where the pieces have no room for them, the names stand above and below the strip in turn. Whoever is number one now comes first, then the longest,
 * and a name that would cover another one, or stand far from its own piece, is left out. `width` is how wide a label is; everything is in per cent of the strip.
 */
export function labelsOf(parts: Part[], width: (part: Part) => number): Map<Part, { at: number; below: boolean }> {
  const labels = new Map<Part, { at: number; below: boolean }>(), last = parts.at(-1)!, far = 12;
  for (const part of parts.toSorted((a, b) => Number(b === last) - Number(a === last) || b.end - b.start - (a.end - a.start))) {
    const half = width(part) / 2, at = Math.min(97 - half, Math.max(3 + half, (part.start + part.end) / 2)), odd = parts.indexOf(part) % 2 === 1;
    if (part !== last && Math.abs(at - (part.start + part.end) / 2) > far) continue;
    const below = [odd, !odd].find((row) => [...labels].every(([other, label]) => label.below !== row || Math.abs(label.at - at) >= half + width(other) / 2 + 1.5));
    if (below !== undefined) labels.set(part, { at, below });
  }
  return labels;
}

/** Who was number one on every saved list, oldest first. */
export async function fetchNumberOnes(supabase: SupabaseClient<Database>, userId: string, type: StatsItemType, timeRange: TimeRange): Promise<FirstPlace[]> {
  // shortcut: one answer holds 1000 rows, so a reign older than that starts too late; read more pages after about three years of daily lists
  const { data, error } = await supabase.from(`${type}_rankings` as "artist_rankings").select(`id:${type}_id, name:${type}_name, at:created_at, list:snapshot_id${type === "artist" ? "" : ", artistId:artist_id"}, snapshots!inner(time_range)` as "*")
    .eq("user_id", userId).eq("rank", 1).eq("snapshots.time_range" as "id", timeRange).order("created_at", { ascending: false }).limit(1000);
  if (error) throw error;
  return (data as unknown as FirstPlace[]).toReversed();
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
