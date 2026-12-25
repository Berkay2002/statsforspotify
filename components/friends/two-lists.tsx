import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Cover } from "@/components/bands/cover";
import { SpotifyIcon } from "@/components/spotify-logo";
import { halfOf, widthOf } from "@/lib/stats/bands";
import { isNow, when } from "@/lib/stats/facts";
import type { Kind, SavedItem } from "@/lib/stats/friends";
import "./friends.css";

const DEPTH = 10;
const open = (kind: Kind, id: string) => `https://open.spotify.com/${kind}/${id}`;

const lengthOf = (name: string) => ({ "--len": widthOf(name), "--half": halfOf(name) }) as CSSProperties;

/** Whose page it is. When you two have the same number one, its picture stands beside the name, with its own name under it. */
export function FriendHead({ name, both, kind, same, tabs }: { name: string; both: string; kind: Kind; same?: SavedItem; tabs?: ReactNode }) {
  return (
    <header className="friend-head">
      <div className={same ? "friend-who friend-same" : "friend-who"}>
        <h1 style={lengthOf(name)} dir="auto" translate="no">{name}</h1>
        {same && <a href={open(kind, same.id)} target="_blank" rel="noreferrer"><Cover src={same.imageUrl} eager sizes="256px" /><span><SpotifyIcon /><span dir="auto" translate="no">{same.name}</span><span className="sr-only">, number one {both}. Open Spotify</span></span></a>}
      </div>
      {tabs && <div className="friend-tabs">{tabs}</div>}
    </header>
  );
}

/** Why there is no list to see, as a band of its own, and what can be done about it as the next. */
export function Still({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <div className="friend-still"><p>{children}</p>{action && <div>{action}</div>}</div>;
}

/** Their list below the top ten, with your own place at the end when you have it too. Then the name leads to who had it first. */
export function FurtherDown({ kind, name: owner, at, theirs, yours, other, theirHref, itemHref }: { kind: Kind; name: string; at: string; theirs: SavedItem[]; yours: SavedItem[]; other: string | null; theirHref: (id: string) => string; itemHref: (id: string) => string }) {
  const items = theirs.slice(DEPTH), mine = new Map(yours.map(({ id, rank }) => [id, rank]));
  const rows = (some: SavedItem[]) => (
    <ol className="two-rows" start={some[0].rank}>
      {some.map(({ id, name, by, imageUrl, rank }) => {
        const own = mine.get(id);
        return (
          <li key={id} value={rank}>
            <a href={open(kind, id)} target="_blank" rel="noreferrer" aria-label={`Open Spotify: ${name}`}><Cover src={imageUrl} sizes="80px" /><SpotifyIcon /></a>
            <b aria-hidden>{rank}</b>
            <Link prefetch={false} href={own ? itemHref(id) : theirHref(id)}>
              <span className="two-row-name" dir="auto" translate="no">{name}</span>
              {by && <span className="two-by" dir="auto">{by}</span>}
              {own && <span className="sr-only">, number {own} on {other ? `${other}’s` : "yours"}. Who had it first</span>}
            </Link>
            {own && <span aria-hidden className="two-own">{other ?? "Yours"} {own}</span>}
          </li>
        );
      })}
    </ol>
  );
  if (!items.length) return null;
  return (
    <section className="two-further" aria-labelledby="further">
      <h2 id="further" className="friend-title">{items[0].rank}{items.length > 1 && ` to ${items.at(-1)!.rank}`}{isNow(at) ? " today" : `, ${when(at)}`}<span className="sr-only">, {owner}’s list</span></h2>
      {rows(items.slice(0, 10))}
      {items.length > 10 && <details className="more-rows"><summary className="friend-word">Show 21 to {items.at(-1)!.rank}</summary>{rows(items.slice(10))}</details>}
    </section>
  );
}
