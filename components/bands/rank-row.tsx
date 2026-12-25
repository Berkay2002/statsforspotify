import Link from "next/link";
import { Cover } from "./cover";
import { Explicit } from "./band-picture";
import { SpotifyIcon } from "@/components/spotify-logo";
import { movementText, type Movement } from "@/lib/stats/changes";

/** A piece of the band says what happened: from below, from above, straight on, starting here, or broken and back. */
const SHAPES: Record<Movement, string> = {
  up: "M0 13C16 13 14 0 32 0V9C14 9 16 22 0 22Z",
  down: "M0 0C16 0 14 13 32 13V22C14 22 16 9 0 9Z",
  same: "M0 6.5H32V15.5H0Z",
  new: "M16 6.5H32V15.5H16Z",
  back: "M0 6.5H9V15.5H0ZM16 6.5H32V15.5H16Z",
};

export interface RankRowItem {
  id: string; name: string; by?: string | null; imageUrl: string | null; spotifyUrl: string; explicit?: boolean;
  rank: number; previousRank: number | null; movement: Movement | null;
}

/** One place below the top ten: rank, name, what moved with the old rank, and the cover, which leads to Spotify. Goes in an <ol className="rank-rows">. */
export function RankRow({ item, href }: { item: RankRowItem; href: string }) {
  const { rank, previousRank, movement } = item;
  return (
    <li className="rank-row" value={rank}>
      <span className="rank-row-rank" aria-hidden>{rank}</span>
      <Link href={href} className="rank-row-text">
        <span className="rank-row-name" dir="auto" translate="no">{item.name}</span>
        {item.by && <span className="rank-row-by">{item.explicit && <Explicit />}<span dir="auto">{item.by}</span></span>}
        {movement && <span className="sr-only">{movementText(rank, previousRank, movement)}</span>}
      </Link>
      {movement && (
        <span className="rank-row-move" aria-hidden>
          <svg viewBox="0 0 32 22"><path d={SHAPES[movement]} /></svg>
          {movement === "new" ? "New" : movement === "back" ? "Back" : `was ${previousRank}`}
        </span>
      )}
      <a className="rank-row-picture" href={item.spotifyUrl} target="_blank" rel="noreferrer" aria-label={`Open Spotify: ${item.name}`}><SpotifyIcon /><Cover src={item.imageUrl} sizes="56px" /></a>
    </li>
  );
}
