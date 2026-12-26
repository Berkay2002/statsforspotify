import Link from "next/link";
import type { CSSProperties } from "react";
import { Explicit } from "@/components/bands/band-picture";
import { Cover } from "@/components/bands/cover";
import { LinkPending } from "@/components/link-pending";
import { halfOf, signsOf, widthOf } from "@/lib/stats/bands";
import { moveWord } from "@/lib/stats/changes";
import type { ListItem } from "@/lib/stats/lists";

/** The first place on a list: a huge figure, the name and the largest picture on the page, from the edge of the screen. */
export function NumberOne({ item, href, since, alone, imageUrl }: { item: ListItem; href: string; since?: string; alone: boolean; imageUrl?: string | null }) {
  // A name with a slash may break there before it breaks inside a word
  const { name, by, movement, previousRank } = item, move = moveWord(1, previousRank, movement);
  return (
    <ol className="lead-place">
      <li className="lead unprinted" style={{ "--len": widthOf(name), "--half": halfOf(name) } as CSSProperties}>
        <span className="lead-rank" aria-hidden>1</span>
        <Link href={href} className="lead-text">
          <span className="lead-name" dir="auto" translate="no" data-signs={signsOf(name)}>{name.replace(/\/(?=\S)/g, "/\u200b")}</span>
          {by && <span className="lead-by">{item.explicit && <Explicit />}<span><bdi>{by}</bdi></span></span>}
          {move && <span className="lead-move" aria-hidden>{move}</span>}
          {move && <span className="sr-only">{since ? `${move} since ${since}` : move}</span>}
          <LinkPending />
        </Link>
        <Link className="lead-picture" href={href} prefetch={false} tabIndex={-1} aria-hidden><Cover src={imageUrl ?? item.imageUrl} eager sizes={alone ? "100vw" : "(min-width: 1100px) 34vw, (min-width: 768px) 68vw, 60vw"} /><LinkPending /></Link>
      </li>
    </ol>
  );
}
