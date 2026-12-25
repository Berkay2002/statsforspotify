import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Cover } from "./cover";
import { SpotifyIcon } from "@/components/spotify-logo";
import { bandPath, chooseInks, halfOf, lanes, widthOf, type Place } from "@/lib/stats/bands";

export interface BandItem {
  id: string;
  name: string;
  imageUrl: string | null;
  /** One place per date, oldest first. */
  places: Place[];
  spotifyUrl?: string;
  /** The rest is only shown on the last date. */
  href?: string;
  by?: string | null;
  explicit?: boolean;
  /** What happened to it: the short words are written, the rest is only spoken, since the old rank is in the picture. */
  move?: { short: string; rest: string };
}
export interface BandDate { key: string; label: ReactNode }

/**
 * The top of the list as broad bands that change places from one date to the next, the latest at the right.
 * One band is followed: its lane is twice as broad, it lies on top, and its cover is the large one.
 * More dates than fit can scroll sideways: then give it a `label`, so that the keyboard reaches it.
 * On a phone it shows one date at a time and the end of the one before, on a computer two whole dates (see `.pan` in bands.css).
 */
export function BandPicture({ dates, items, followed, depth = 10, eager, label }: { dates: BandDate[]; items: BandItem[]; followed?: string; depth?: number; eager?: boolean; label?: string }) {
  const last = dates.length - 1, main = items.find(({ id }) => id === followed);
  const inks = chooseInks(items, followed), lanesAt = dates.map((_, i) => lanes(depth, main?.places[i]));
  const ink = ({ id }: BandItem) => (inks.has(id) ? `ink-${inks.get(id)}` : "unprinted");
  const layers = [items.filter((item) => !inks.has(item.id)), items.filter((item) => inks.has(item.id) && item !== main), main && inks.has(main.id) ? [main] : []];
  return (
    <div className="bands" {...(label && { role: "region", tabIndex: 0, "aria-label": label })} style={{ "--n": dates.length } as CSSProperties}>
      <div className="pan">
        <svg className="pan-bands" viewBox={`0 0 ${dates.length * 1000} 1000`} preserveAspectRatio="none" aria-hidden>
          {layers.map((layer, i) => <g key={i}>{layer.map((item) => <path key={item.id} className={ink(item)} d={bandPath(item.places, lanesAt)} />)}</g>)}
        </svg>
        {dates.map((date, i) => (
          <div className="col" key={date.key} style={{ "--i": i } as CSSProperties} data-last={i === last || undefined} data-first={i === 0 || undefined}>
            <p className="col-date" id={`${date.key}-date`}>{date.label}</p>
            <ol className="col-list" aria-labelledby={`${date.key}-date`}>
              {items.filter((item) => (item.places[i] ?? 99) <= depth).sort((a, b) => a.places[i]! - b.places[i]!).map((item) => {
                const rank = item.places[i]!, lane = lanesAt[i][rank - 1], now = i === last;
                const style = { "--top": lane.top, "--share": lane.height, "--len": widthOf(item.name), "--half": halfOf(item.name) } as CSSProperties;
                return (
                  <li key={item.id} value={rank} className={`lane ${ink(item)}${item === main ? " lane-broad" : ""}${widthOf(item.name) > 32 ? " lane-long" : ""}`} style={style}>
                    <span className="lane-rank" aria-hidden>{rank}</span>
                    <LaneText href={now ? item.href : undefined}>
                      <span className="lane-name" dir="auto" translate="no">{item.name}</span>
                      {now && (item.by || item.move) && (
                        <span className="lane-note">
                          {item.explicit && <Explicit />}
                          {item.by && <span className="lane-by" dir="auto">{item.by}</span>}
                          {item.move && <span className={item.by ? "lane-move" : undefined}>{item.move.short}<span className="sr-only">{item.move.rest}</span></span>}
                        </span>
                      )}
                    </LaneText>
                    {(i > 0 || !last) && (
                      now && item.spotifyUrl
                        ? <a className="lane-picture lane-link" href={item.spotifyUrl} target="_blank" rel="noreferrer" aria-label={`Open Spotify: ${item.name}`}><SpotifyIcon /><Cover src={item.imageUrl} eager={eager} sizes={item === main ? "220px" : "80px"} /></a>
                        : <span className="lane-picture"><Cover src={item.imageUrl} eager={eager} sizes={item === main ? "220px" : "80px"} /></span>
                    )}
                    {!now && <span className="lane-was" aria-hidden>{rank}</span>}
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}

function LaneText({ href, children }: { href?: string; children: ReactNode }) {
  return href ? <Link href={href} className="lane-text">{children}</Link> : <span className="lane-text">{children}</span>;
}

export function Explicit() {
  return <span className="explicit"><span aria-hidden>E</span><span className="sr-only">Explicit</span></span>;
}
