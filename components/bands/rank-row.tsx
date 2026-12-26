import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { LinkPending } from "@/components/link-pending";
import { Cover } from "./cover";
import { Explicit } from "./band-picture";
import { halfOf, signsOf } from "@/lib/stats/bands";
import { moveWord, type Movement } from "@/lib/stats/changes";

export { MoreRows } from "./more-rows";

export interface RankRowItem {
  id: string; name: string; by?: string | null; imageUrl: string | null; explicit?: boolean;
  rank: number; previousRank: number | null; movement: Movement | null;
}

/**
 * One place on a list: the picture, the figure, the name, and right after it "Up 3", only where something moved.
 * `since` is the day of the list it is compared with, for whoever hears the page. `large` is for a list so short that its rows grow. `note` stands under the name. Picture and words lead to its own page. Goes in an <ol className="rank-rows">.
 */
export function RankRow({ item, href, since, large, note }: { item: RankRowItem; href: string; since?: string; large?: boolean; note?: ReactNode }) {
  const { rank, previousRank, movement, name, by } = item, move = moveWord(rank, previousRank, movement), half = halfOf(move ? `${name} ${move}` : name);
  // What moved is part of the text of the name, so that it follows the last word on whichever line that is. A name that a small phone may cut has it on a line of its own
  const moved = move && <span className="rank-row-move" dir="ltr" translate="yes" aria-hidden>{move}</span>, under = half > 18;
  return (
    <li className="rank-row" value={rank} style={{ "--half": half } as CSSProperties}>
      <Link className="rank-row-picture" href={href} prefetch={false} tabIndex={-1} aria-hidden><Cover src={item.imageUrl} eager={rank < 10} sizes={large ? "300px" : "72px"} /><LinkPending /></Link>
      <Link href={href} className="rank-row-text">
        <span className="rank-row-rank" aria-hidden>{rank}</span>
        <span className="rank-row-name" dir={moved && !under ? undefined : "auto"} translate="no" data-signs={signsOf(name)}><span dir="auto">{name}</span>{moved && !under && <> {moved}</>}</span>
        {under && moved}
        {(by || note) && <span className="rank-row-by">{item.explicit && <Explicit />}<span>{by && <bdi>{by}</bdi>}{note && <span>{by && ", "}{note}</span>}</span></span>}
        {move && <span className="sr-only">{since ? `${move} since ${since}` : move}</span>}
        <LinkPending />
      </Link>
    </li>
  );
}
