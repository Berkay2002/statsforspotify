import Link from "next/link";
import type { CSSProperties } from "react";
import { Cover } from "@/components/bands/cover";
import { PlayButton } from "@/components/play-button";
import { halfOf, signsOf, widthOf } from "@/lib/stats/bands";
import type { Kind, SavedItem } from "@/lib/stats/friends";
import "./friends.css";

/** What stands high on theirs and never stood on any list of yours: large covers from edge to edge. */
export function NewToYou({ kind, items, theirHref }: { kind: Kind; items: SavedItem[]; theirHref: (id: string) => string }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="new-to-you" className="fresh">
      <h2 id="new-to-you" className="friend-title">New to you</h2>
      <ul data-n={items.length} style={{ "--len": Math.max(...items.map(({ name }) => widthOf(name))), "--half": Math.max(...items.map(({ name }) => halfOf(name))) } as CSSProperties}>
        {items.map(({ id, name, by, imageUrl }) => (
          <li key={id}>
            <Link href={theirHref(id)} prefetch={false} tabIndex={-1} aria-hidden><Cover src={imageUrl} sizes={items.length > 2 ? "34vw" : "(min-width: 768px) 34vw, 50vw"} /></Link>
            <div>
              <Link href={theirHref(id)} prefetch={false} className="fresh-name"><span dir="auto" translate="no" data-signs={signsOf(name)}>{name}</span>{by && <span className="two-by" dir="auto" data-signs={signsOf(by)}>{by}</span>}</Link>
              <p className="friend-play"><PlayButton what={`spotify:${kind}:${id}`} name={name} url={`https://open.spotify.com/${kind}/${id}`} /></p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
