import Link from "next/link";
import { Explicit, SpotifyIcon } from "@/components/bands/band-picture";
import { Cover } from "@/components/bands/cover";
import type { ListItem } from "@/lib/stats/lists";
import type { Movement } from "@/lib/stats/changes";

export type Shape = Movement | "left";

/** How the band arrives says what happened: from below, from above, cut at the start, broken, or stopping short. */
const WIDE: Record<Shape, string> = {
  up: "M0 108C190 108 150 4 340 4H1000V96H340C150 96 190 200 0 200Z",
  down: "M0 -100C190 -100 150 4 340 4H1000V96H340C150 96 190 -8 0 -8Z",
  same: "M0 4H1000V96H0Z",
  new: "M240 4H1000V96H240Z",
  back: "M0 4H110V96H0ZM240 4H1000V96H240Z",
  left: "M0 4H1000V96H0Z",
};
const SMALL: Record<Shape, string> = {
  up: "M0 11C16 11 12 0 28 0V7C12 7 16 18 0 18Z",
  down: "M0 0C16 0 12 11 28 11V18C12 18 16 7 0 7Z",
  same: "M0 5.5H28V12.5H0Z",
  new: "M14 5.5H28V12.5H14Z",
  back: "M0 5.5H8V12.5H0ZM14 5.5H28V12.5H14Z",
  left: "M0 5.5H14V12.5H0Z",
};

export function BandGlyph({ shape }: { shape: Shape }) {
  return <svg viewBox="0 0 28 18" className="band-glyph" aria-hidden><path d={SMALL[shape]} /></svg>;
}

export interface Move {
  item: Pick<ListItem, "id" | "name" | "imageUrl" | "spotifyUrl"> & { by?: string | null; explicit?: boolean };
  shape: Shape; text: { short: string; rest: string }; ink: number; href?: string;
}

export function MoveRow({ item, shape, text, ink, href }: Move) {
  const words = (
    <>
      <span className="move-name" dir="auto" translate="no">{item.name}</span>
      <span className="move-note">{item.explicit && <Explicit />}{item.by && <span className="truncate" dir="auto">{item.by}</span>}<strong>{text.short}<span className={item.by ? "move-rest" : undefined}>{text.rest}</span></strong></span>
    </>
  );
  return (
    <li className={`move ink-${ink} move-${shape}`}>
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden><path d={WIDE[shape]} /></svg>
      {href ? <Link href={href} className="move-text">{words}</Link> : <span className="move-text">{words}</span>}
      <a className="move-picture" href={item.spotifyUrl} target="_blank" rel="noreferrer" aria-label={`Open Spotify: ${item.name}`}><SpotifyIcon /><Cover src={item.imageUrl} /></a>
    </li>
  );
}
