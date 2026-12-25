import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type { TimeRange } from "@/lib/spotify/types";
import { day } from "./bands";

/** The artist at the top of one saved list. */
export interface FirstPlace { id: string; name: string; at: string }

/** One artist at the top without a break: from the first list to the last one that says so. It lasted until the next one's first list, or until `to` when no list was saved for a long time after it. Null is still. */
export interface Reign { id: string; name: string; from: string; to: string; until: string | null }

const DAY = 86_400_000;

/** Lists in a row with the same artist on top, oldest first. After a long time without a list a new reign starts, because nobody knows what was in between. */
export function reignsOf(oldestFirst: FirstPlace[]): Reign[] {
  const time = oldestFirst.map(({ at }) => Date.parse(at));
  const gaps = time.slice(1).map((t, i) => t - time[i]).sort((a, b) => a - b), long = Math.max(21 * DAY, 3 * (gaps[gaps.length >> 1] ?? 0));
  const reigns: Reign[] = [];
  oldestFirst.forEach(({ id, name, at }, i) => {
    const last = reigns.at(-1);
    const missing = i > 0 && time[i] - time[i - 1] > long;
    if (last?.id === id && !missing) { last.to = at; return; }
    if (last) last.until = missing ? last.to : at;
    reigns.push({ id, name, from: at, to: at, until: null });
  });
  return reigns;
}

export interface Strip {
  /** Each reign with where it starts and ends, in per cent of the strip. */
  parts: (Reign & { start: number; end: number })[];
  start: string;
}

/** The last year up to now, or fewer days, or less when there are no older lists. */
export function stripOf(reigns: Reign[], now: Date, days = 365): Strip {
  const end = now.getTime(), start = Math.max(Date.parse(reigns[0].from), end - days * DAY);
  const at = (time: number) => (100 * (time - start)) / Math.max(1, end - start);
  const parts = reigns.flatMap((reign) => {
    const until = reign.until ? Date.parse(reign.until) : end;
    return until <= start ? [] : [{ ...reign, start: Math.max(0, at(Date.parse(reign.from))), end: at(until) }];
  });
  return { parts, start: new Date(start).toISOString() };
}

/** "3 October", and with the year when it was another one than now. */
export const dayWithYear = (iso: string, now: Date) => `${day(iso)}${iso.slice(0, 4) === now.toISOString().slice(0, 4) ? "" : ` ${iso.slice(0, 4)}`}`;

/** The headline of the artists page: who is number one today, and for how long. */
export function numberOneText(name: string, id: string, reigns: Reign[], now: Date): string {
  const last = reigns.findLastIndex((reign) => reign.id !== id), first = reigns[last + 1];
  if (!reigns.length) return `${name} is your number\u00a01`;
  if (!first) return `${name} is your new number\u00a01`;
  const since = dayWithYear(first.from, now).replaceAll(" ", "\u00a0");
  return last < 0 ? `${name} is number\u00a01 on every list since ${since}` : `${name} has been your number\u00a01 since ${since}`;
}

/** Who was number one on every saved list, oldest first. */
export async function fetchNumberOnes(supabase: SupabaseClient<Database>, userId: string, timeRange: TimeRange): Promise<FirstPlace[]> {
  // shortcut: one answer holds 1000 rows, so a reign older than that starts too late; read more pages after about three years of daily lists
  const { data, error } = await supabase.from("artist_rankings").select("id:artist_id, name:artist_name, at:created_at, snapshots!inner(time_range)" as "*")
    .eq("user_id", userId).eq("rank", 1).eq("snapshots.time_range" as "id", timeRange).order("created_at", { ascending: false }).limit(1000);
  if (error) throw error;
  return (data as unknown as FirstPlace[]).toReversed();
}
