import Link from "next/link";
import type { ReactNode } from "react";
import { Cover } from "@/components/bands/cover";
import { MoreRows, RankRow } from "@/components/bands/rank-row";
import { PageHeading } from "@/components/page-heading";
import { EmptyBands } from "@/components/ui/empty-bands";
import { signsOf } from "@/lib/stats/bands";
import { isNow, when } from "@/lib/stats/facts";
import type { Kind, SavedItem } from "@/lib/stats/friends";
import "./friends.css";

const DEPTH = 10;

/** Whose page it is. When you two have the same number one, its picture stands at the edge of the screen. */
export function FriendHead({ name, both, same, tabs }: { name: string; both: string; same?: SavedItem & { href: string }; tabs?: ReactNode }) {
  return (
    <div className="friend-head friend-own">
      <div translate="no"><PageHeading title={name} tabs={tabs && <div className="contents" translate="yes">{tabs}</div>} /></div>
      {same && <Link href={same.href} className="friend-same"><Cover src={same.imageUrl} eager sizes="128px" /><span><span dir="auto" translate="no" data-signs={signsOf(same.name)}>{same.name}</span><span className="sr-only">, number one {both}</span></span></Link>}
    </div>
  );
}

/** Nothing to see: what there is to say, large, the way on in the lane under it, and lanes to the foot of the screen. For a page in `friend-fill`. */
export function Still({ children, note, action }: { children: ReactNode; note?: ReactNode; action: ReactNode }) {
  return <><EmptyBands action={action}><span>{children}{note && <small className="friend-note">{note}</small>}</span></EmptyBands><Lanes /></>;
}

/** Whole lanes where the page leaves room for them, and nothing where it doesn't. */
export const Lanes = () => <div className="friend-lanes" aria-hidden><i /></div>;

/** Their list below the top ten, as your own list has it, with your place under the name when you have it too. */
export function FurtherDown({ kind, list, at, theirs, yours, other, hrefOf, proven }: { kind: Kind; list: string; at: string; theirs: SavedItem[]; yours: SavedItem[]; other: string | null; hrefOf: (id: string) => string; proven: string[] }) {
  const items = theirs.slice(DEPTH), mine = new Map(yours.map(({ id, rank }) => [id, rank]));
  const rows = (some: SavedItem[]) => (
    <ol className="rank-rows" start={some[0].rank}>
      {some.map((item) => {
        const own = mine.get(item.id);
        return (
          <RankRow
            key={item.id} item={{ ...item, previousRank: null, movement: null }} href={hrefOf(item.id)}
            note={own && <>{other ?? (kind === "artist" ? "Yours" : "yours")} {own}{proven.includes(item.id) && <span className="sr-only">. Who had it first</span>}</>}
          />
        );
      })}
    </ol>
  );
  if (!items.length) return null;
  return (
    <section className="page-part two-further" aria-labelledby="further">
      <h2 id="further" className="friend-title">Number {items[0].rank}{items.length > 1 && " and on"}, {isNow(at) ? "today" : when(at)}<span className="sr-only">, {list}</span></h2>
      {rows(items.slice(0, 10))}
      {items.length > 10 && <MoreRows label={`Show 21 to ${items.at(-1)!.rank}`}>{rows(items.slice(10))}</MoreRows>}
    </section>
  );
}
