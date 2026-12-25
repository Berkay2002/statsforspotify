import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Explicit } from "@/components/bands/band-picture";
import { Cover } from "@/components/bands/cover";
import { SpotifyIcon } from "@/components/spotify-logo";
import { halfOf, widthOf } from "@/lib/stats/bands";
import { moveWord } from "@/lib/stats/changes";
import type { ListItem } from "@/lib/stats/lists";

/** The first place on a list: a huge figure, the name and the largest picture on the page, from the edge of the screen. */
export function NumberOne({ item, href, since, note, imageUrl }: { item: ListItem; href: string; since?: string; note?: ReactNode; imageUrl?: string | null }) {
  const { name, by, movement, previousRank } = item, move = moveWord(1, previousRank, movement);
  return (
    <ol className="lead-place">
      <li className="lead unprinted" style={{ "--len": widthOf(name), "--half": halfOf(name) } as CSSProperties}>
        <span className="lead-rank" aria-hidden>1</span>
        <Link href={href} className="lead-text">
          <span className="lead-name" dir="auto" translate="no">{name}</span>
          {(by || note) && <span className="lead-by">{item.explicit && <Explicit />}<span>{by && <bdi>{by}</bdi>}{by && note && ", "}{note}</span></span>}
          {move && <span className="lead-move" aria-hidden>{move}</span>}
          {move && <span className="sr-only">{since ? `${move} since ${since}` : move}</span>}
        </Link>
        <a className="lead-picture" href={item.spotifyUrl} target="_blank" rel="noreferrer" aria-label={`Open Spotify: ${name}`}><SpotifyIcon /><Cover src={imageUrl ?? item.imageUrl} eager sizes="(min-width: 1100px) 34vw, (min-width: 768px) 352px, 45vw" /></a>
      </li>
    </ol>
  );
}
