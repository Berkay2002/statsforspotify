import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { FriendAction, Unfriend } from "@/components/friends/friend-action";
import { FriendHead, FurtherDown, Still, TwoLists } from "@/components/friends/two-lists";
import { TabLinks } from "@/components/page-heading";
import { SpotifyCredit } from "@/components/spotify-logo";
import { parseTimeRange } from "@/lib/spotify/time-range";
import type { TimeRange } from "@/lib/spotify/types";
import { latestLists, maySee, publicArtists, relationOf, type Kind, type Relation, type SavedItem } from "@/lib/stats/friends";
import { statsDetailHref } from "@/lib/stats/navigation";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ username: string; discriminator: string }>; searchParams: Promise<{ type?: string; time_range?: string }> };
const PERIODS: { value: TimeRange; short: string; long: string }[] = [
  { value: "short_term", short: "4 weeks", long: "About 4 weeks" },
  { value: "medium_term", short: "6 months", long: "About 6 months" },
  { value: "long_term", short: "Year", long: "About a year" },
];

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
  if (!person) {
    // An old address of somebody who has changed their name since, if the number can only be theirs
    if (namesakes.length === 1) redirect(`/dashboard/friends/${encodeURIComponent(namesakes[0].display_name)}/${discriminator}`);
    notFound();
  }
  const friendId = person.user_id;
  if (friendId === user.id) redirect("/dashboard");

  const { data: friendships, error: friendshipError } = await supabase.from("friendships").select("user_id, friend_id, status")
    .or(`and(user_id.eq.${user.id},friend_id.eq.${friendId}),and(user_id.eq.${friendId},friend_id.eq.${user.id})`);
  if (friendshipError) throw friendshipError;
  const relation = relationOf(user.id, friendships, friendId), friends = relation === "friends", closed = person.stats_visibility === "private";
  const full = person.display_name, name = full.split(" ")[0];
  const answer = <Answer relation={relation} main={!closed} userId={friendId} name={full} />, quiet = closed || relation === "asked";
  const page = (children: ReactNode, tabs?: ReactNode, same?: SavedItem) => (
    <div className="bleed">
      <FriendHead name={full} kind={kind} same={same} tabs={tabs} />
      {children}
      <nav className="friend-end" aria-label={full}>
        <Link href="/dashboard/friends" className="friend-word">All friends</Link>
        {quiet && answer}
        {friends && <Unfriend userId={friendId} name={name} />}
      </nav>
    </div>
  );
  if (closed) return page(<Still>Keeps the lists private</Still>);
  if (!maySee(person.stats_visibility, relation)) return page(<Still action={!quiet && answer}>{{ none: "Only friends see the lists", asked: "Hasn’t answered yet", asks: "Wants to be friends", friends: "" }[relation]}</Still>);

  // Everything below comes from saved lists, so nobody waits for Spotify.
  const [saved, open] = await Promise.all([latestLists(supabase, friends ? [user.id, friendId] : [user.id], kind, range), !friends && kind === "artist" ? publicArtists(supabase, friendId, range) : null]);
  const theirs = (open ?? saved.get(friendId))?.items ?? [], yours = saved.get(user.id)?.items ?? [];
  const url = (next: { type?: Kind; time_range?: TimeRange }) => `?${new URLSearchParams({ type: kind, time_range: range, ...next })}`;
  const tabs = (
    <>
      <TabLinks label="List" tabs={(["artist", "track"] as const).map((type) => ({ href: url({ type }), title: type === "artist" ? "Artists" : "Songs", current: type === kind }))} />
      <TabLinks label="Period" tabs={PERIODS.map((period) => ({ href: url({ time_range: period.value }), title: period.short, spoken: period.long, current: period.value === range }))} />
    </>
  );
  if (!friends && kind === "track") return page(<Still action={!quiet && answer}>Songs are for friends</Still>, tabs);
  if (!theirs.length) return page(<Still action={!friends && !quiet && answer}>{kind === "artist" ? "No saved artists yet" : "No saved songs yet"}</Still>, tabs);

  const theirHref = (id: string) => statsDetailHref(kind, id, range, friends ? friendId : undefined);
  return page((
    <>
      {!friends && !quiet && <div className="friend-answer">{answer}</div>}
      <TwoLists kind={kind} name={name} theirs={theirs} yours={yours} theirHref={theirHref} yourHref={(id) => statsDetailHref(kind, id, range)} />
      <FurtherDown kind={kind} name={name} theirs={theirs} yours={yours} theirHref={theirHref} />
      <SpotifyCredit />
    </>
  ), tabs, theirs[0].id === yours[0]?.id ? theirs[0] : undefined);
}

function Answer({ relation, main, ...person }: { relation: Relation; main: boolean; userId: string; name: string }) {
  if (relation === "none") return <FriendAction to="follow" main={main} {...person}>Ask to be friends</FriendAction>;
  if (relation === "asked") return <FriendAction to="unfollow" {...person}>Take back your request</FriendAction>;
  if (relation === "asks") return <><FriendAction to="accept" main={main} {...person}>Accept as friend</FriendAction><FriendAction to="reject" {...person}>Decline</FriendAction></>;
  return null;
}
