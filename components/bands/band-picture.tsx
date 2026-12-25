import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Cover } from "./cover";
import { SpotifyLogo } from "@/components/spotify-stats-logo";
import { assignInks, bandPath, halfOf, lanes, widthOf, type Place } from "@/lib/stats/bands";

export interface BandItem {
  id: string;
  name: string;
  by?: string | null;
  imageUrl: string | null;
  /** One place per date, oldest first. */
  places: Place[];
  /** Leads to Spotify from the last date the item is on. */
  spotifyUrl?: string;
  /** The rest is for the last date only. */
  href?: string;
  explicit?: boolean;
  /** What happened: the short words, and the rest of the sentence. */
  note?: { short: string; rest: string };
}
export interface BandDate {
  key: string;
  label: ReactNode;
  /** A sentence under the picture. */
  story?: ReactNode;
}
const css = (vars: Record<`--${string}`, string | number>) => vars as CSSProperties;

/**
 * The top of the list as broad bands through time, on as many dates as it is given, with the latest at the right.
 * It is one wide picture: whoever holds it decides which part is seen (see `.pan` in bands.css).
 */
export function BandPicture({ dates, items, depth = 10, open, covers = "all", eager, inks = assignInks(items), news, movedOnly }: {
  dates: BandDate[]; items: BandItem[]; depth?: number;
  /** An ink for each id, when the same artist is on other pictures of the page too. */
  inks?: Map<string, number>;
  /** The id of the one band that goes over all the others, whole and unmixed. */
  news?: string;
  /** Ink is for those that moved. The ones that kept their place wait unprinted, unless nobody moved. */
  movedOnly?: boolean;
  /** The bands come in from before the first date, instead of starting there. */
  open?: boolean;
  covers?: "all" | "last" | "none"; eager?: boolean;
}) {
  const still = (item: BandItem) => item.places.every((place) => place === item.places[0]);
  const quiet = movedOnly && !items.every(still);
  const inkOf = (item: BandItem) => (quiet && still(item) ? "unprinted" : `ink-${inks.get(item.id) ?? 1}`);
  const lane = lanes(depth), last = dates.length - 1;
  return (
    <div className="pan" style={css({ "--n": dates.length })}>
      <svg className="pan-bands" viewBox={`0 0 ${dates.length * 1000} 1000`} preserveAspectRatio="none" aria-hidden>
        {/* What stood still lies under the inks, so that it never dulls them */}
        {[items.filter((item) => quiet && still(item)), items.filter((item) => !quiet || !still(item)).sort((a, b) => +(a.id === news) - +(b.id === news))].map((layer, i) => (
          <g key={i}>{layer.map((item) => <path key={item.id} data-band={item.id} className={`${inkOf(item)}${item.id === news ? " news" : ""}`} d={bandPath(item.places, depth, open)} />)}</g>
        ))}
      </svg>
      {dates.map((date, i) => {
        // Names in a column share a size where they can: a short name never outgrows the one above it.
        let above = 0;
        const column = items.flatMap((item) => (item.places[i] != null && item.places[i]! <= depth ? [{ item, rank: item.places[i]! }] : [])).sort((a, b) => a.rank - b.rank);
        return (
          <div className="col" key={date.key} style={css({ "--i": i })}>
            <p className="col-date" id={`${date.key}-date`}>{date.label}</p>
            <ol className="col-list" aria-labelledby={`${date.key}-date`}>
              {column.map(({ item, rank }) => {
                const width = (above = Math.max(widthOf(item.name), Math.min(13, above - 0.5)));
                const now = i === last, seen = item.places.findLastIndex((place) => place != null && place <= depth) === i, picture = covers === "all" || (covers === "last" && now);
                return (
                  <li key={item.id} data-band={item.id} value={rank} className={`lane ${inkOf(item)}${picture ? " lane-cover" : ""}${picture && now && item.spotifyUrl ? " lane-link" : ""}${rank <= 3 && /\s/.test(item.name) ? " lane-tall" : ""}${widthOf(item.name) > 16 ? " lane-long" : ""}${rank <= 4 && widthOf(item.name) > 18 ? " lane-two" : ""}${now && (item.by || item.note) ? " lane-noted" : ""}`} style={css({ "--top": lane[rank - 1].top, "--share": lane[rank - 1].height, "--len": width, "--half": halfOf(item.name) })}>
                    <LaneText href={now ? item.href : undefined}>
                      <span className="lane-name" dir="auto" translate="no">{item.name}</span>
                      {now && (item.by || item.note) && (
                        <span className="lane-note">
                          {item.explicit && <Explicit />}
                          {item.by && <span className="lane-by" dir="auto">{item.by}</span>}
                          {item.note && <span className="lane-move">{item.note.short}<span className={item.by ? "lane-rest" : undefined}>{item.note.rest}</span></span>}
                        </span>
                      )}
                    </LaneText>
                    {picture && (seen && item.spotifyUrl
                      ? <a className="lane-picture" href={item.spotifyUrl} target="_blank" rel="noreferrer" aria-label={`Open Spotify: ${item.name}`}>{now && <SpotifyIcon />}<Cover src={item.imageUrl} eager={eager && now} /></a>
                      : <span className="lane-picture"><Cover src={item.imageUrl} eager={eager && now} /></span>)}
                  </li>
                );
              })}
            </ol>
            {date.story && <p className="col-story">{date.story}</p>}
          </div>
        );
      })}
    </div>
  );
}

function LaneText({ href, children }: { href?: string; children: ReactNode }) {
  return href ? <Link href={href} className="lane-text">{children}</Link> : <span className="lane-text">{children}</span>;
}

/** Says where the picture beside it leads. */
export function SpotifyIcon() {
  return <SpotifyLogo showWordmark={false} className="spotify-icon" aria-hidden />;
}

export function Explicit() {
  return <span className="explicit"><span aria-hidden>E</span><span className="sr-only">Explicit</span></span>;
}
