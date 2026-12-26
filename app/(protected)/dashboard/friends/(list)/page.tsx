import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Search } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { Cover } from "@/components/bands/cover";
import { FriendAction, OpensLists, Said, SearchInput, SearchPending } from "@/components/friends/friend-action";
import "@/components/friends/friends.css";
import { ShareLink } from "@/components/friends/share-link";
import { Lanes, Still } from "@/components/friends/two-lists";
import { PageHeading } from "@/components/page-heading";
import { SpotifyCredit } from "@/components/spotify-logo";
import { APP_NAME } from "@/lib/constants";
import { halfOf, signsOf, widthOf } from "@/lib/stats/bands";
import { isNow, when } from "@/lib/stats/facts";
import { maySee, parseSearch, relationOf, type Relation } from "@/lib/stats/friends";
import { fetchNumberOnes } from "@/lib/stats/friends-time";
import { statsDetailHref } from "@/lib/stats/navigation";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: `Friends, ${APP_NAME}` };

interface Person { user_id: string; display_name: string; discriminator: string; stats_visibility: string }
const COLUMNS = "user_id, display_name, discriminator, stats_visibility";
const hrefOf = (person: Person) => `/dashboard/friends/${encodeURIComponent(person.display_name)}/${person.discriminator}`;

export default async function FriendsPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams, search = typeof q === "string" ? q.trim() : "";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: friendships, error } = await supabase.from("friendships").select("user_id, friend_id, status").in("status", ["accepted", "pending"])
    .or(`user_id.eq.${user.id},friend_id.eq.${user.id}`).order("created_at", { ascending: false });
  if (error) throw error;
  const others = [...new Set(friendships.map((row) => (row.user_id === user.id ? row.friend_id : row.user_id)))];
  const { data: people, error: peopleError } = await supabase.from("user_profiles").select(COLUMNS).in("user_id", [...others, user.id]);
  if (peopleError) throw peopleError;

  const relation = (id: string) => relationOf(user.id, friendships, id);
  const known = others.flatMap((id) => people.find((person) => person.user_id === id) ?? []), me = people.find((person) => person.user_id === user.id);
  const those = (wanted: Relation) => known.filter((person) => relation(person.user_id) === wanted);
  const asked = those("asked"), open = those("friends").filter((person) => maySee(person.stats_visibility, "friends"));
  // The field and the region that tells what was found are the same on both pages, and stand there from the start
  const top = (told: ReactNode = null) => (
    <>
      <div className="friend-top">
        <PageHeading title="Friends" />
        <Form action="/dashboard/friends" role="search" className="friend-search" scroll={false}>
          <button aria-label="Search"><Search aria-hidden /></button>
          <SearchInput search={search} aria-label="Find a friend by name or number" placeholder="Find a friend by name or #" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search" maxLength={100} />
          <SearchPending />
        </Form>
      </div>
      <Said />
      <p role="status" className="sr-only">{told}</p>
    </>
  );

  if (search) {
    const found = await find(supabase, user.id, search), says = !found ? "The search didn’t work" : found.length ? `${found.length} found` : "Nobody goes by that name";
    return (
      <div className="bleed friend-fill">
        {top(`${says}: ${search}`)}
        {!found?.length ? <Still action={<Link href="/dashboard/friends" className="band-button">All friends</Link>}><span aria-hidden>{says}</span></Still> : <>
          <ul className="friend-rows">
            {found.map((person) => {
              const says = { none: null, asks: "Wants to be friends", asked: "Asked", friends: "Your friend" }[relation(person.user_id)];
              return <Row key={person.user_id} person={person} numbered>{says && <p>{says}</p>}</Row>;
            })}
          </ul>
          <Lanes />
          <p className="friend-end"><Link href="/dashboard/friends" className="friend-word">All friends</Link></p>
        </>}
      </div>
    );
  }

  const ones = await fetchNumberOnes(supabase, open.map((person) => person.user_id));
  // Whoever has a new number one stands first, the newest before the others
  const since = (person: Person) => ones.get(person.user_id)?.since ?? "";
  const friends = those("friends").sort((a, b) => since(b).localeCompare(since(a)) || a.display_name.localeCompare(b.display_name));
  const asks = those("asks"), rows = friends.length + asked.length > 0, address = me && <>Friends find you as <Link href={hrefOf(me)}><b translate="no">{me.display_name} #{me.discriminator}</b></Link></>;
  return (
    <div className="bleed friend-fill">
      {top()}
      {asks.map((person, i) => (
        <section key={person.user_id} className="friend-asks">
          <h2><Link href={hrefOf(person)}><span dir="auto" translate="no" data-signs={signsOf(person.display_name)}>{person.display_name}</span> #{person.discriminator}</Link> wants to be friends</h2>
          {me?.stats_visibility !== "private" && <OpensLists />}
          <p><FriendAction to="accept" userId={person.user_id} name={person.display_name} main={i ? undefined : "button button-main"}>Accept</FriendAction><FriendAction to="reject" userId={person.user_id} name={person.display_name}>Decline</FriendAction></p>
        </section>
      ))}
      {!rows && !asks.length ? <Still note={address} action={me && <ShareLink path={hrefOf(me)} name={me.display_name} main="band-button" />}>No friends here yet</Still> : <>
        {rows && (
          <ul className="friend-rows">
            {ones.size > 1 && (
              <li className="friend-row friend-all"><div><Link href="/dashboard/friends/together" className="friend-name" style={{ "--len": 10, "--half": 6 } as CSSProperties}>All of you</Link></div><ArrowRight className="friend-go" aria-hidden /></li>
            )}
            {friends.map((person) => {
              const one = ones.get(person.user_id);
              return (
                <Row key={person.user_id} person={person} picture={one && <Cover src={one.imageUrl} eager sizes="(min-width: 768px) 416px, 200px" />}>
                  {one
                    ? <Link href={statsDetailHref("artist", one.id, "short_term", person.user_id)} prefetch={false}><span>{one.since ? "New number one" : isNow(one.at) ? "Number one" : `Number one, ${when(one.at).replaceAll(" ", "\u00a0")}`}: <span dir="auto" translate="no" data-signs={signsOf(one.name)}>{one.name}</span></span></Link>
                    : <p>{open.includes(person) ? "Nothing saved yet" : "Keeps their lists private"}</p>}
                </Row>
              );
            })}
            {asked.map((person) => <Row key={person.user_id} person={person}><p>Asked</p><FriendAction to="unfollow" userId={person.user_id} name={person.display_name}>Take back</FriendAction></Row>)}
          </ul>
        )}
        <Lanes />
        <div className="friend-foot">
          {me && <div className="friend-me"><p>{address}</p><ShareLink path={hrefOf(me)} name={me.display_name} /></div>}
          {ones.size > 0 && <SpotifyCredit />}
        </div>
      </>}
    </div>
  );
}

async function find(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, search: string): Promise<Person[] | null> {
  const { name, number } = parseSearch(search);
  if (!name && !number) return [];
  const { data, error } = await supabase.from("user_profiles").select(COLUMNS).ilike("display_name", `%${name}%`).like("discriminator", `${number}%`)
    .neq("user_id", userId).order("display_name").limit(20);
  if (error) console.error("[friends] Could not search:", error);
  return data;
}

function Row({ person, picture, numbered, children }: { person: Person; picture?: ReactNode; numbered?: boolean; children: ReactNode }) {
  const name = person.display_name, number = numbered ? ` #${person.discriminator}` : "";
  return (
    <li className={picture ? "friend-row friend-pictured" : "friend-row"}>
      {picture}
      <div>
        <Link href={hrefOf(person)} className="friend-name" data-person={person.user_id} style={{ "--len": widthOf(name + number), "--half": halfOf(name + number) } as CSSProperties}><span dir="auto" translate="no" data-signs={signsOf(name)}>{name}</span>{number}</Link>
        {children && <div className="friend-one">{children}</div>}
      </div>
      {(picture || numbered) && <ArrowRight className="friend-go" aria-hidden />}
    </li>
  );
}
