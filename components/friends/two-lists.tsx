import type { CSSProperties, ReactNode } from "react";
import { Cover } from "@/components/bands/cover";
import { MoreRows, RankRow } from "@/components/bands/rank-row";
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
        {same && <a href={open(kind, same.id)} target="_blank" rel="noreferrer"><Cover src={same.imageUrl} eager sizes="256px" /><span><span dir="auto" translate="no">{same.name}</span><span className="sr-only">, number one {both}. Open Spotify</span></span></a>}
      </div>
      {tabs && <div className="friend-tabs">{tabs}</div>}
    </header>
  );
}

/** Why there is no list to see, as a band of its own, and what can be done about it as the next. */
export function Still({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <div className="friend-still"><p>{children}</p>{action && <div>{action}</div>}</div>;
}

/** Their list below the top ten, as your own list has it, with your place under the name when you have it too. */
export function FurtherDown({ kind, name: owner, at, theirs, yours, other, hrefOf, proven }: { kind: Kind; name: string; at: string; theirs: SavedItem[]; yours: SavedItem[]; other: string | null; hrefOf: (id: string) => string; proven: string[] }) {
  const items = theirs.slice(DEPTH), mine = new Map(yours.map(({ id, rank }) => [id, rank]));
  const rows = (some: SavedItem[]) => (
    <ol className="rank-rows" start={some[0].rank}>
      {some.map((item) => {
        const own = mine.get(item.id);
        return (
          <RankRow
            key={item.id} item={{ ...item, spotifyUrl: open(kind, item.id), previousRank: null, movement: null }} href={hrefOf(item.id)}
            note={own && <>{other ?? (kind === "artist" ? "Yours" : "yours")} {own}{proven.includes(item.id) && <span className="sr-only">. Who had it first</span>}</>}
          />
        );
      })}
    </ol>
  );
  if (!items.length) return null;
  return (
    <section className="two-further" aria-labelledby="further">
      <h2 id="further" className="friend-title">{items[0].rank}{items.length > 1 && ` to ${items.at(-1)!.rank}`}{isNow(at) ? " today" : `, ${when(at)}`}<span className="sr-only">, {owner}’s list</span></h2>
      {rows(items.slice(0, 10))}
      {items.length > 10 && <MoreRows label={`Show 21 to ${items.at(-1)!.rank}`}>{rows(items.slice(10))}</MoreRows>}
    </section>
  );
}
