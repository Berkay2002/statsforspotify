import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Cover } from "./cover";
import { Explicit } from "./band-picture";
import { SpotifyIcon } from "@/components/spotify-logo";
import { widthOf } from "@/lib/stats/bands";
import { movementText, type Movement } from "@/lib/stats/changes";
import { BAND, bendOf } from "@/lib/stats/moves";

export interface RankRowItem {
  id: string; name: string; by?: string | null; imageUrl: string | null; spotifyUrl: string; explicit?: boolean;
  rank: number; previousRank: number | null; movement: Movement | null;
}

/**
 * One place on a list: a large figure to count down by, the name, and its band, which starts with the old rank at that height
 * and ends today with the cover. The end leads to Spotify. `ink` is for the largest moves only. Goes in an <ol className="rank-rows">.
 */
export function RankRow({ item, href, ink, note, style }: { item: RankRowItem; href: string; ink?: number; note?: ReactNode; style?: CSSProperties }) {
  const { rank, previousRank, movement, name, by } = item, { from, to } = bendOf(item);
  const starts = movement === "new" || movement === "back", moved = movement && movement !== "same";
  return (
    <li className={`rank-row ${moved && ink ? `ink-${ink}` : "unprinted"}`} value={rank} style={{ ...style, "--len": widthOf(name), "--from": from, "--to": to } as CSSProperties}>
      <span className="rank-row-rank" aria-hidden>{rank}</span>
      <Link href={href} className="rank-row-text">
        <span className="rank-row-name" dir="auto" translate="no">{name}</span>
        {(by || note) && <span className="rank-row-by">{item.explicit && <Explicit />}<span>{by && <bdi>{by}</bdi>}{by && note && ", "}{note}</span></span>}
        {movement && <span className="sr-only">{movementText(rank, previousRank, movement)}</span>}
      </Link>
      <span className="rank-row-band" aria-hidden>
        {movement === "back" && <span className="rank-row-before" />}
        {starts && <span className="rank-row-gap" />}
        {movement && <span className="rank-row-was">{movement === "new" ? "New" : movement === "back" ? "Back" : movement === "same" ? `still ${rank}` : `was ${previousRank}`}</span>}
        {!starts && <svg viewBox="0 0 100 60" preserveAspectRatio="none"><path d={`M0 ${from}C50 ${from} 50 ${to} 100 ${to}V${to + BAND}C50 ${to + BAND} 50 ${from + BAND} 0 ${from + BAND}Z`} /></svg>}
      </span>
      <a className="rank-row-picture" href={item.spotifyUrl} target="_blank" rel="noreferrer" aria-label={`Open Spotify: ${name}`}><span className="rank-row-end"><SpotifyIcon /></span><Cover src={item.imageUrl} eager={rank < 8} sizes="72px" /></a>
    </li>
  );
}

/** The last line of a list that goes on: the next places open below it. */
export function MoreRows({ from, to, children }: { from: number; to: number; children: ReactNode }) {
  return (
    <details className="more-rows">
      <summary><svg viewBox="0 0 24 24" aria-hidden><path d="M12 3V20M4 12.5L12 20.5L20 12.5" /></svg>Show {from} to {to}</summary>
      {children}
    </details>
  );
}
