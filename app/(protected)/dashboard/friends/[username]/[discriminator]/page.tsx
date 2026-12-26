import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AnyDay, DayTabs } from "@/components/friends/any-day";
import { FriendAction, OpensLists, Said, Unfriend } from "@/components/friends/friend-action";
import { NewToYou } from "@/components/friends/new-to-you";
import { TwoBands } from "@/components/friends/two-bands";
import { FriendHead, FurtherDown, Still } from "@/components/friends/two-lists";
import { SpotifyCredit } from "@/components/spotify-logo";
import { APP_NAME } from "@/lib/constants";
import { isSpotifyId } from "@/lib/spotify/ids";
import { parseTimeRange, PERIODS } from "@/lib/spotify/time-range";
import type { TimeRange } from "@/lib/spotify/types";
import { fetchHistory, fetchSavedItem, knownOf } from "@/lib/stats/detail";
import { latestLists, maySee, relationOf, type Kind, type Relation, type SavedItem } from "@/lib/stats/friends";
import { fetchDays, fetchProven, firstText, newToYou, sameMonths, whoFirst } from "@/lib/stats/friends-time";
import { statsDetailHref } from "@/lib/stats/navigation";
import { otherReleases } from "@/lib/stats/timeline";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ username: string; discriminator: string }>; searchParams: Promise<{ type?: string; time_range?: string; item?: string; with?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `${(await params).username}, ${APP_NAME}` }; // decoded already here, but not in the page below
}

export default async function FriendPage({ params, searchParams }: Props) {
  const { username, discriminator } = await params, search = await searchParams, wanted = decodeURIComponent(username); // proxy.ts has turned away what can't be decoded
  const kind: Kind = search.type === "track" ? "track" : "artist", range = parseTimeRange(search.time_range, "short_term");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const profiles = supabase.from("user_profiles").select("user_id, display_name, discriminator, stats_visibility").eq("discriminator", discriminator);
  const [{ data: namesakes, error }, { data: friendships, error: friendshipError }] = await Promise.all([
    profiles.limit(1000), supabase.from("friendships").select("user_id, friend_id, status").or(`user_id.eq.${user.id},friend_id.eq.${user.id}`),
  ]);
  if (error || friendshipError) throw error ?? friendshipError;
  const person = namesakes.find(({ display_name }) => display_name === wanted);
  if (!person) notFound(); // also when the number is somebody's: a guess must not give away the name
  const friendId = person.user_id;

  // Your own page is what a friend sees of you
  const own = friendId === user.id, relation = own ? "friends" : relationOf(user.id, friendships, friendId), friends = relation === "friends", closed = person.stats_visibility === "private";
  const full = person.display_name, name = full.split(" ")[0], list = own ? "Your list" : `${name}’s list`;
  const { data: me } = relation === "asks" ? await supabase.from("user_profiles").select("stats_visibility").eq("user_id", user.id).maybeSingle() : { data: null };
  const opens = relation === "asks" && me?.stats_visibility !== "private" && <OpensLists />, answer = (main?: string) => <Answer relation={relation} main={main} userId={friendId} name={full} />;
  const sees = own && !closed && <p className="friend-sees">{person.stats_visibility === "public" ? "Everyone who is signed in sees this" : "Only friends see this"} <Link href="/profile" className="friend-word">Change</Link></p>;
  let both = "for you both";
  const page = (children: ReactNode, tabs: ReactNode, same?: SavedItem) => (
    <div className="bleed">
      <FriendHead name={full} both={both} same={same && { ...same, href: statsDetailHref(kind, same.id, range) }} tabs={tabs} />
      <Said />
      {sees}
      {children}
      <div className="friend-foot">
        <nav className="friend-end" aria-label={full}>
          <Link href="/dashboard/friends" className="friend-word">All friends</Link>
          {friends && !own && <Unfriend userId={friendId} name={name} />}
        </nav>
        <SpotifyCredit />
      </div>
    </div>
  );
  // No lists to see: one filled way on, and at most one other thing to do as a word beside it
  const still = (says: string, tabs?: ReactNode) => (
    <div className="bleed friend-fill">
      <FriendHead name={full} both={both} tabs={tabs} />
      <Said />
      {sees}
      <Still
        note={relation === "asks" && (closed || opens) && <>{closed && <span>Keeps their lists private</span>}{opens}</>}
        action={own ? <Link href={closed ? "/profile" : "/dashboard"} className="band-button">{closed ? "Change who sees them" : "Your overview"}</Link>
          : relation === "asks" ? answer("band-button")
          : relation === "none" && !closed ? <>{answer("band-button")}<Link href="/dashboard/friends" className="friend-word">All friends</Link></>
          : <><Link href="/dashboard/friends" className="band-button">All friends</Link>{friends ? <Unfriend userId={friendId} name={name} /> : answer()}</>}
      >{says}</Still>
    </div>
  );
  if (closed && relation !== "asks") return still(own ? "Only you see your lists" : "Keeps their lists private");
  if (!maySee(person.stats_visibility, relation)) return still({ none: "Only friends see the lists", asked: "Hasn’t answered yet", asks: "Wants to be friends", friends: "" }[relation]);

  // Everything below comes from saved lists, so nobody waits for Spotify.
  // Beside them stands the viewer, or another friend of the viewer's whose lists the viewer may see
  const openOnes = async () => {
    const ids = own ? [] : friendships.map((row) => (row.user_id === user.id ? row.friend_id : row.user_id)).filter((id) => id !== friendId && relationOf(user.id, friendships, id) === "friends");
    if (!ids.length) return [];
    const { data, error } = await supabase.from("user_profiles").select("user_id, display_name, stats_visibility").in("user_id", ids).order("display_name");
    if (error) throw error;
    return data.filter((one) => maySee(one.stats_visibility, "friends"));
  };
  // Only whoever asks for one of them has to wait for who they are
  const beside = search.with ? (await openOnes()).find((one) => one.user_id === search.with) : undefined;
  const rightId = beside?.user_id ?? user.id, other = beside ? beside.display_name.split(" ")[0] : null;
  if (other) both = `for ${name} and ${other}`;
  const url = ({ whose = beside?.user_id, ...next }: { type?: Kind; time_range?: TimeRange; item?: string; whose?: string | null }) => `?${new URLSearchParams({ type: kind, time_range: range, ...next, ...(whose && { with: whose }) })}`;
  const periods = (some = PERIODS, item?: string) => <DayTabs label="Period" tabs={some.map((period) => ({ href: url({ time_range: period.value, ...(item && { item }) }), title: period.short, spoken: period.long, current: period.value === range }))} />;
  // The pages of artists and songs show another person's history to friends only (authorizeStatsOwner).
  const theirHref = (id: string) => statsDetailHref(kind, id, range, friends && !own ? friendId : undefined);

  if (typeof search.item === "string" && isSpotifyId(search.item)) {
    const id = search.item;
    const saved = fetchSavedItem(supabase, kind, id, [friendId, rightId]), known = saved.then((item) => item && knownOf(item));
    const releases = known.then((item) => (item ? otherReleases(supabase, [friendId, rightId], kind, [item]) : []));
    const pointsOf = async (userId: string, period: TimeRange) => (await fetchHistory(supabase, userId, kind, id, period, known, releases)).points;
    const [item, ...all] = await Promise.all([saved, ...(own ? [] : PERIODS).map(async (period) => {
      const [theirs, yours] = await Promise.all([pointsOf(friendId, period.value), pointsOf(rightId, period.value)]), first = whoFirst(theirs, yours);
      return first && { period, first, points: sameMonths(theirs, yours) };
    })]);
    // Only the periods whose lists prove something have a page here
    const told = all.filter((one) => one !== null), now = told.find(({ period }) => period.value === range);
    if (!item || !now) redirect(theirHref(id)); // nothing is known about the two of you, but the name has a page of its own
    return (
      <article className="bleed">
        <TwoBands kind={kind} item={item} headline={firstText(now.first, item.name, name, other)} tabs={told.length > 1 && periods(told.map(({ period }) => period), id)} people={[name, other ?? "You"].map((name, i) => ({ name, points: now.points[i] }))} />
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

  const [saved, days, open] = await Promise.all([latestLists(supabase, [rightId, friendId], kind, range), fetchDays(supabase, friendId, own ? null : rightId, kind, range), openOnes()]);
  const theirs = saved.get(friendId), yours = own ? [] : saved.get(rightId)?.items ?? [];
  const tabs = (
    <>
      <DayTabs label="List" tabs={(["artist", "track"] as const).map((type) => ({ href: url({ type }), title: type === "artist" ? "Artists" : "Songs", current: type === kind }))} />
      {periods()}
    </>
  );
  if (!theirs) return still(kind === "artist" ? "No saved artists yet" : "No saved songs yet", tabs);

  // Every name that both have on a list here: only where the lists prove who had it first does it lead to that page
  const both10 = days.days.flatMap(({ left, right }) => left.filter((at) => right.includes(at)).map((at) => days.names[at]));
  const [proven, unknown] = await Promise.all([
    fetchProven(supabase, friendId, rightId, kind, range, [...both10, ...theirs.items.filter(({ id }) => yours.some((one) => one.id === id))]),
    yours.length && !beside ? newToYou(supabase, user.id, kind, theirs.items, yours) : [],
  ]);
  return page((
    <>
      {/* What has been asked stands where the button was, so that a press is seen to have worked and nothing moves */}
      {!own && !friends && <div className="friend-answer">{relation === "asks" && <span className="friend-opens">Wants to be friends</span>}{relation === "asked" && <span className="friend-opens friend-asked">Asked</span>}{opens}{answer("button button-main")}</div>}
      <AnyDay
        key={`${kind}${range}${rightId}`} data={days} kind={kind} range={range} name={name} list={list} other={other} leftId={friends && !own ? friendId : undefined} rightId={beside?.user_id} here={url({})} proven={proven}
        choice={open.length > 0 && [{ name: "You", href: url({ whose: null }), current: !beside }, ...open.map((one) => ({ name: one.display_name, href: url({ whose: one.user_id }), current: one.user_id === beside?.user_id }))]}
      />
      <NewToYou kind={kind} items={unknown} theirHref={theirHref} />
      <FurtherDown kind={kind} list={list} at={theirs.at} theirs={theirs.items} yours={yours} other={other} hrefOf={(id) => (proven.includes(id) ? url({ item: id }) : theirHref(id))} proven={proven} />
    </>
  ), tabs, theirs.items[0].id === yours[0]?.id ? theirs.items[0] : undefined);
}

function Answer({ relation, main, ...person }: { relation: Relation; main?: string; userId: string; name: string }) {
  // Another key, so that holding Enter does not take the request back at once: the focus goes to the person
  if (relation === "none") return <FriendAction key="ask" to="follow" main={main} {...person}>Ask to be friends</FriendAction>;
  if (relation === "asked") return <FriendAction key="asked" to="unfollow" {...person}>Take back your request</FriendAction>;
  if (relation === "asks") return <><FriendAction to="accept" main={main} {...person}>Accept</FriendAction><FriendAction to="reject" {...person}>Decline</FriendAction></>;
  return null;
}
