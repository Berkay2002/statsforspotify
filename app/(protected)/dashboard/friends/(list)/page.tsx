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
import { PageHeading } from "@/components/page-heading";
import { SpotifyCredit } from "@/components/spotify-logo";
import { APP_NAME } from "@/lib/constants";
import { halfOf, widthOf } from "@/lib/stats/bands";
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
  const top = (told: ReactNode = null, shown = false) => (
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
      <p role="status" className={shown ? "friend-rows friend-none" : "sr-only"}>{told}</p>
    </>
  );

  if (search) {
    const found = await find(supabase, user.id, search);
    return (
      <div className="bleed">
        {top(<>{!found ? "The search didn’t work" : found.length ? `${found.length} found` : "Nobody goes by that"}<span className="sr-only">: {search}</span></>, !found?.length)}
        {!!found?.length && (
          <ul className="friend-rows">
            {found.map((person) => {
              const now = relation(person.user_id), action = { userId: person.user_id, name: person.display_name };
              return (
                <Row key={person.user_id} person={person} numbered>
                  {now === "none" ? <FriendAction to="follow" {...action}>Ask to be friends</FriendAction> : now === "asks" ? <FriendAction to="accept" {...action}>Accept</FriendAction> : now === "asked" ? <FriendAction to="unfollow" {...action}>Take back</FriendAction> : <p>Your friend</p>}
                </Row>
              );
            })}
          </ul>
        )}
        <p className="friend-end"><Link href="/dashboard/friends" className="friend-word">All friends</Link></p>
      </div>
    );
  }

  const ones = await fetchNumberOnes(supabase, open.map((person) => person.user_id));
  // Whoever has a new number one stands first, the newest before the others
  const since = (person: Person) => ones.get(person.user_id)?.since ?? "";
  const friends = those("friends").sort((a, b) => since(b).localeCompare(since(a)) || a.display_name.localeCompare(b.display_name));
  return (
    <div className="bleed">
      {top()}
      {those("asks").map((person, i) => (
        <section key={person.user_id} className="friend-asks">
          <h2><Link href={hrefOf(person)} ><span dir="auto" translate="no">{person.display_name}</span> #{person.discriminator}</Link> wants to be friends</h2>
          <p><FriendAction to="accept" userId={person.user_id} name={person.display_name} main={!i}>Accept</FriendAction><FriendAction to="reject" userId={person.user_id} name={person.display_name}>Decline</FriendAction>{me?.stats_visibility !== "private" && <OpensLists />}</p>
        </section>
      ))}
      {friends.length + asked.length === 0 ? <p className="friend-rows friend-none">No friends here yet</p> : (
        <ul className="friend-rows">
          {ones.size > 1 && (
            <li className="friend-row friend-all"><div><Link href="/dashboard/friends/together" className="friend-name" style={{ "--len": 10, "--half": 6 } as CSSProperties}>All of you</Link></div><ArrowRight className="friend-go" aria-hidden /></li>
          )}
          {friends.map((person) => {
            const one = ones.get(person.user_id);
            return (
              <Row key={person.user_id} person={person} picture={one && <Cover src={one.imageUrl} eager sizes="(min-width: 768px) 416px, 200px" />}>
                {one
                  ? <Link href={statsDetailHref("artist", one.id, "short_term", person.user_id)} prefetch={false}><span>{one.since ? "New number one" : isNow(one.at) ? "Number one" : `Number one, ${when(one.at).replaceAll(" ", "\u00a0")}`}: <span dir="auto" translate="no">{one.name}</span></span></Link>
                  : <p>{open.includes(person) ? "Nothing saved yet" : "Keeps the lists private"}</p>}
              </Row>
            );
          })}
          {asked.map((person) => <Row key={person.user_id} person={person}><p>Asked</p><FriendAction to="unfollow" userId={person.user_id} name={person.display_name}>Take back</FriendAction></Row>)}
        </ul>
      )}
      <div className="friend-foot">
        {me && (
          <div className="friend-me">
            <p>Friends find you as <Link href={hrefOf(me)}><b translate="no">{me.display_name} #{me.discriminator}</b></Link></p>
            <ShareLink path={hrefOf(me)} name={me.display_name} />
          </div>
        )}
        {ones.size > 0 && <SpotifyCredit />}
      </div>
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
        <Link href={hrefOf(person)} className="friend-name" data-person={person.user_id} style={{ "--len": widthOf(name + number), "--half": halfOf(name + number) } as CSSProperties}><span dir="auto" translate="no">{name}</span>{number}</Link>
        <div className="friend-one">{children}</div>
      </div>
      {picture && <ArrowRight className="friend-go" aria-hidden />}
    </li>
  );
}
