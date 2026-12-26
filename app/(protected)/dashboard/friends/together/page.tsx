import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { CSSProperties } from "react";
import { Cover } from "@/components/bands/cover";
import { Still } from "@/components/friends/two-lists";
import { PageHeading, TabLinks } from "@/components/page-heading";
import { SpotifyCredit } from "@/components/spotify-logo";
import { APP_NAME } from "@/lib/constants";
import { parseTimeRange, PERIODS } from "@/lib/spotify/time-range";
import type { TimeRange } from "@/lib/spotify/types";
import { signsOf } from "@/lib/stats/bands";
import { isNow, when } from "@/lib/stats/facts";
import { latestLists, maySee, relationOf, type Kind } from "@/lib/stats/friends";
import { statsDetailHref } from "@/lib/stats/navigation";
import { acrossOf } from "@/lib/stats/together";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: `All of you, ${APP_NAME}` };

/** You and your friends side by side: a broad row for every name that more than one of you has, with its rank on each list. */
export default async function TogetherPage({ searchParams }: { searchParams: Promise<{ type?: string; time_range?: string }> }) {
  const search = await searchParams, kind: Kind = search.type === "track" ? "track" : "artist", range = parseTimeRange(search.time_range, "short_term");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: friendships, error } = await supabase.from("friendships").select("user_id, friend_id, status").eq("status", "accepted").or(`user_id.eq.${user.id},friend_id.eq.${user.id}`);
  if (error) throw error;
  const others = friendships.map((row) => (row.user_id === user.id ? row.friend_id : row.user_id));
  const { data: people, error: peopleError } = await supabase.from("user_profiles").select("user_id, display_name, discriminator, stats_visibility").in("user_id", others).order("display_name");
  if (peopleError) throw peopleError;
  const open = people.filter((person) => maySee(person.stats_visibility, relationOf(user.id, friendships, person.user_id)));

  // Only the lists of those the viewer may see are asked for, and the database checks the same again
  const lists = await latestLists(supabase, [user.id, ...open.map(({ user_id }) => user_id)], kind, range);
  const columns = [{ user_id: user.id, name: "You", href: null }, ...open.map((person) => ({ user_id: person.user_id, name: person.display_name.split(" ")[0], href: `/dashboard/friends/${encodeURIComponent(person.display_name)}/${person.discriminator}` }))]
    .flatMap((person) => { const list = lists.get(person.user_id); return list ? [{ ...person, ...list, id: person.user_id, ids: list.items.slice(0, 10).map(({ id }) => id) }] : []; });
  // shortcut: everybody has a column, and a Personal app has six people in all. Let people choose when it has more.
  const withYou = columns[0]?.user_id === user.id;

  const url = (next: { type?: Kind; time_range?: TimeRange }) => `?${new URLSearchParams({ type: kind, time_range: range, ...next })}`;
  const across = acrossOf(columns), items = new Map(columns.toReversed().flatMap((one) => one.items.map((item) => [item.id, item] as const)));
  const enough = columns.length >= 3 || (columns.length === 2 && !withYou);
  const none = enough && !(across[0]?.lists > 1) && `No ${kind === "artist" ? "artist" : "song"} is on two of these lists`;

  const head = ({ name, at }: { name: string; at: string }) => <><span dir="auto" translate="no" data-signs={signsOf(name)}>{name}</span>{!isNow(at) && <small>{when(at).replace(/([a-z]{3})[a-z]+/i, "$1")}</small>}</>;
  return (
    <div className={enough ? "bleed" : "bleed friend-fill"}>
      <div className="friend-head">
        <PageHeading title="All of you" tabs={<>
          <TabLinks label="List" tabs={(["artist", "track"] as const).map((type) => ({ href: url({ type }), title: type === "artist" ? "Artists" : "Songs", current: type === kind }))} />
          <TabLinks label="Period" tabs={PERIODS.map((period) => ({ href: url({ time_range: period.value }), title: period.short, spoken: period.long, current: period.value === range }))} />
        </>} />
        {none && <p className="page-line">{none}</p>}
      </div>
      {!enough ? <Still action={<Link href="/dashboard/friends" className="band-button">Find a friend</Link>}>It takes two friends who show their lists</Still> : (
        <div className="all" style={{ "--n": columns.length, "--rows": across.length } as CSSProperties}>
          <div className="all-heads">
            {columns.map((person) => person.href ? <Link key={person.id} href={person.href} prefetch={false}>{head(person)}</Link> : <div key={person.id}>{head(person)}</div>)}
          </div>
          <ol aria-label="Everybody’s top tens">
            {across.map(({ id, places, ink }) => {
              const { name, by, imageUrl } = items.get(id)!, whose = columns.find((_, i) => places[i] !== null)!;
              return (
                <li key={id} className={ink ? `ink-${ink}` : "unprinted"}>
                  <Link href={statsDetailHref(kind, id, range, whose.href ? whose.user_id : undefined)} prefetch={false} className="all-name">
                    <span dir="auto" translate="no" data-signs={signsOf(name)}>{name}</span>{by && <span className="all-by" dir="auto" data-signs={signsOf(by)}>{by}</span>}
                  </Link>
                  {places.map((place, i) => <span key={columns[i].id} className="all-rank" data-on={place !== null || undefined}>{place !== null && <><span className="sr-only">{i ? ", " : ""}{columns[i].name} </span>{place + 1}</>}</span>)}
                  <Cover src={imageUrl} sizes="(min-width: 768px) 12rem, 5rem" />
                </li>
              );
            })}
          </ol>
        </div>
      )}
      {enough && (
        <div className="friend-foot">
          <p className="friend-end"><Link href="/dashboard/friends" className="friend-word">All friends</Link></p>
          <SpotifyCredit />
        </div>
      )}
    </div>
  );
}
