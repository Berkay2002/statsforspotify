import "./lists.css";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Cover } from "@/components/bands/cover";
import { LinkPending } from "@/components/link-pending";
import type { Genre } from "@/lib/stats/genres";
import { widthOf } from "@/lib/stats/bands";
import { statsDetailHref } from "@/lib/stats/navigation";
import type { TimeRange } from "@/lib/spotify/types";

/** One genre: its name, and its artists as pictures, so that their number is seen and not read. Goes in an <ol className="genre-rows">. */
export function GenreRow({ genre: { name, artists }, range, eager, large }: { genre: Genre; range: TimeRange; eager?: boolean; large?: boolean }) {
  return (
    <li className="genre" style={{ "--word": Math.max(...name.split(/[\s-]+/).map(widthOf)), "--own": artists.length } as CSSProperties}>
      <div className="genre-text">
        <h2 className="genre-name" dir="auto" translate="no">{name}</h2>
        <p className="genre-by">{artists.map((artist) => artist.name).join(", ")}</p>
      </div>
      <div className="genre-artists">
        {artists.map((artist) => (
          <Link key={artist.id} href={statsDetailHref("artist", artist.id, range)} aria-label={artist.name} title={artist.name}><Cover src={artist.imageUrl} eager={eager} sizes={large ? "(min-width: 1100px) 640px, 100vw" : "100px"} /><LinkPending /></Link>
        ))}
      </div>
    </li>
  );
}
