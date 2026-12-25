import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AnyDay } from "@/components/friends/any-day";
import { FriendAction, Said, Unfriend } from "@/components/friends/friend-action";
import { NewToYou } from "@/components/friends/new-to-you";
import { TwoBands } from "@/components/friends/two-bands";
import { FriendHead, FurtherDown, Still } from "@/components/friends/two-lists";
import { TabLinks } from "@/components/page-heading";
import { SpotifyCredit } from "@/components/spotify-logo";
import { isSpotifyId } from "@/lib/spotify/ids";
import { parseTimeRange, PERIODS } from "@/lib/spotify/time-range";
import type { TimeRange } from "@/lib/spotify/types";
import { fetchSavedItem } from "@/lib/stats/detail";
import { latestLists, maySee, relationOf, type Kind, type Relation, type SavedItem } from "@/lib/stats/friends";
import { dayIndex, fetchDays, fetchPlaces, firstText, newToYou, sameMonths, whoFirst } from "@/lib/stats/friends-time";
import { statsDetailHref } from "@/lib/stats/navigation";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ username: string; discriminator: string }>; searchParams: Promise<{ type?: string; time_range?: string; day?: string; item?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: decodeURIComponent((await params).username) };
}

export default async function FriendPage({ params, searchParams }: Props) {
  const { username, discriminator } = await params, search = await searchParams;
  const kind: Kind = search.type === "track" ? "track" : "artist", range = parseTimeRange(search.time_range, "short_term");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const profiles = supabase.from("user_profiles").select("user_id, display_name, discriminator, stats_visibility").eq("discriminator", discriminator);
  const { data: namesakes, error } = await profiles.limit(1000);
  if (error) throw error;
  const person = namesakes.find(({ display_name }) => display_name === decodeURIComponent(username));
  if (!person) notFound(); // also when the number is somebody's: a guess must not give away the name
  const friendId = person.user_id;
  if (friendId === user.id) redirect("/dashboard");

  const { data: friendships, error: friendshipError } = await supabase.from("friendships").select("user_id, friend_id, status")
    .or(`and(user_id.eq.${user.id},friend_id.eq.${friendId}),and(user_id.eq.${friendId},friend_id.eq.${user.id})`);
  if (friendshipError) throw friendshipError;
  const relation = relationOf(user.id, friendships, friendId), friends = relation === "friends", closed = person.stats_visibility === "private";
  const full = person.display_name, name = full.split(" ")[0];
  const answer = <Answer relation={relation} main={!closed} userId={friendId} name={full} />, quiet = closed || relation === "asked";
  const page = (children: ReactNode, tabs?: ReactNode, credit?: boolean, same?: SavedItem) => (
    <div className="bleed">
      <FriendHead name={full} kind={kind} same={same} tabs={tabs} />
      <Said />
      {children}
      <div className="friend-foot">
        <nav className="friend-end" aria-label={full}>
          <Link href="/dashboard/friends" className="friend-word">All friends</Link>
          {quiet && answer}
          {friends && <Unfriend userId={friendId} name={name} />}
        </nav>
        {credit && <SpotifyCredit />}
      </div>
    </div>
  );
  if (closed) return page(<Still>Keeps the lists private</Still>);
  if (!maySee(person.stats_visibility, relation)) return page(<Still action={!quiet && answer}>{{ none: "Only friends see the lists", asked: "Hasn’t answered yet", asks: "Wants to be friends", friends: "" }[relation]}</Still>);

  // Everything below comes from saved lists, so nobody waits for Spotify.
  const url = (next: { type?: Kind; time_range?: TimeRange; item?: string }) => `?${new URLSearchParams({ type: kind, time_range: range, ...next })}`;
  const periods = (item?: string) => <TabLinks label="Period" tabs={PERIODS.map((period) => ({ href: url({ time_range: period.value, ...(item && { item }) }), title: period.short, spoken: period.long, current: period.value === range }))} />;
  // The pages of artists and songs show another person's history to friends only (authorizeStatsOwner).
  const theirHref = (id: string) => statsDetailHref(kind, id, range, friends ? friendId : undefined);

  if (typeof search.item === "string" && isSpotifyId(search.item)) {
    const id = search.item;
    const [item, theirs, yours] = await Promise.all([fetchSavedItem(supabase, kind, id, [friendId, user.id]), fetchPlaces(supabase, friendId, kind, id, range), fetchPlaces(supabase, user.id, kind, id, range)]);
    const first = item && whoFirst(theirs, yours);
    if (item) {
      const [a, b] = theirs.length && yours.length ? sameMonths(theirs, yours) : [theirs, yours];
      return (
        <article className="bleed">
          {first
            ? <TwoBands kind={kind} item={item} headline={firstText(first, item.name, name, null)} tabs={periods(id)} names={[name, "You"]} theirs={a} yours={b} />
            : <TwoBands kind={kind} item={item} headline={`${item.name} is on neither list`} tabs={periods(id)} names={[name, "You"]} theirs={[]} yours={[]} />}
          <div className="friend-foot">
            <nav className="friend-end" aria-label="More">
              <Link href={url({})} className="friend-word">{name}’s list</Link>
              <Link href={theirHref(id)} className="friend-word" prefetch={false}><span dir="auto" translate="no">{item.name}</span></Link>
            </nav>
            <SpotifyCredit />
          </div>
        </article>
      );
    }
  }

  const [saved, days] = await Promise.all([latestLists(supabase, [user.id, friendId], kind, range), fetchDays(supabase, friendId, user.id, kind, range)]);
  const theirs = saved.get(friendId), yours = saved.get(user.id)?.items ?? [];
  const tabs = (
    <>
      <TabLinks label="List" tabs={(["artist", "track"] as const).map((type) => ({ href: url({ type }), title: type === "artist" ? "Artists" : "Songs", current: type === kind }))} />
      {periods()}
    </>
  );
  if (!theirs) return page(<Still action={!friends && !quiet && answer}>{kind === "artist" ? "No saved artists yet" : "No saved songs yet"}</Still>, tabs);

  const unknown = yours.length ? await newToYou(supabase, user.id, kind, theirs.items) : [];
  return page((
    <>
      {!friends && !quiet && <div className="friend-answer">{answer}</div>}
      <AnyDay
        key={`${kind}${range}`} data={days} start={dayIndex(days.days, search.day)} kind={kind} range={range} name={name} other={null} leftId={friends ? friendId : undefined} here={url({})}
      />
      <NewToYou kind={kind} items={unknown} theirHref={theirHref} />
      <FurtherDown kind={kind} name={name} at={theirs.at} theirs={theirs.items} yours={yours} theirHref={theirHref} itemHref={(id) => url({ item: id })} />
    </>
  ), tabs, true, theirs.items[0].id === yours[0]?.id ? theirs.items[0] : undefined);
}

function Answer({ relation, main, ...person }: { relation: Relation; main: boolean; userId: string; name: string }) {
  if (relation === "none") return <FriendAction to="follow" main={main} {...person}>Ask to be friends</FriendAction>;
  if (relation === "asked") return <FriendAction to="unfollow" {...person}>Take back your request</FriendAction>;
  if (relation === "asks") return <><FriendAction to="accept" main={main} {...person}>Accept as friend</FriendAction><FriendAction to="reject" {...person}>Decline</FriendAction></>;
  return null;
}
