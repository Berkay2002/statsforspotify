import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Cover } from "./cover";
import { Explicit } from "./band-picture";
import { widthOf } from "@/lib/stats/bands";
import { movementText, moveWord, type Movement } from "@/lib/stats/changes";

export interface RankRowItem {
  id: string; name: string; by?: string | null; imageUrl: string | null; spotifyUrl: string; explicit?: boolean;
  rank: number; previousRank: number | null; movement: Movement | null;
}

/**
 * One place on a list: the picture, which leads to Spotify, the figure, the name, and right after it "Up 3", only where something moved.
 * `ink` is for the largest moves: their row is a band to the edge of the screen. Goes in an <ol className="rank-rows">.
 */
export function RankRow({ item, href, ink, note }: { item: RankRowItem; href: string; ink?: number; note?: ReactNode }) {
  const { rank, previousRank, movement, name, by } = item, move = moveWord(rank, previousRank, movement);
  return (
    <li className={`rank-row${move && ink ? ` ink-${ink}` : ""}`} value={rank} style={{ "--len": widthOf(name), "--move": move ? widthOf(move) : 0 } as CSSProperties}>
      <a className="rank-row-picture" href={item.spotifyUrl} target="_blank" rel="noreferrer" aria-label={`Open Spotify: ${name}`}><Cover src={item.imageUrl} eager={rank < 10} sizes="72px" /></a>
      <Link href={href} className="rank-row-text">
        <span className="rank-row-rank" aria-hidden>{rank}</span>
        <span className="rank-row-name" dir="auto" translate="no">{name}</span>
        {move && <span className="rank-row-move" aria-hidden>{move}</span>}
        {(by || note) && <span className="rank-row-by">{item.explicit && <Explicit />}<span>{by && <bdi>{by}</bdi>}{note && <span className="rank-row-note">{by && ", "}{note}</span>}</span></span>}
        {movement && <span className="sr-only">{movementText(rank, previousRank, movement)}</span>}
      </Link>
    </li>
  );
}

/** The last line of a list that goes on: the rest opens below it. */
export function MoreRows({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="more-rows">
      <summary><svg viewBox="0 0 24 24" aria-hidden><path d="M12 3V20M4 12.5L12 20.5L20 12.5" /></svg>{label}</summary>
      {children}
    </details>
  );
}
