import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Fragment, type CSSProperties } from "react";
import { LinkPending } from "@/components/link-pending";
import { SpotifyCredit } from "@/components/spotify-logo";
import { widthOf } from "@/lib/stats/bands";
import { statsDetailHref, type StatsItemType } from "@/lib/stats/navigation";
import { dayWithYear, inkReigns, labelsOf, monthsText, namedInside, shortStays, stripOf, type Part, type Reign } from "@/lib/stats/number-ones";
import type { TimeRange } from "@/lib/spotify/types";

/** The strip in every room for words: how many hundredths of its width one unit of type takes at the least, and the margin of the page. lists.css shows the one that fits the screen and the reader's text size. */
const ROOMS = [["ones-tight", 2.5, 3], ["ones-small", 1.35, 5.5], ["ones-phone", 1, 4.5], ["ones-tablet", 0.52, 5.5]] as const;
/** On a computer the names stand inside their pieces. From how many rem on: each is a strip of its own, because the wider it is, the more names fit, and only a name brings an ink. */
const WIDE = [62, 75, 90];

/** The widest of the stand-in's 328 names takes 0.417 of its size per letter of `widthOf`. */
const EM = 0.42;

/** How wide a name with its months is, in per cent of the strip: the sizes of .one-name and .one-months in lists.css. */
const labelWidth = (part: Part, now: Date, unit: number) => Math.min(unit > 2 ? 92 : 62, Math.max(widthOf(part.name) * EM * 5, monthsText(part, now).length * 0.52 * 3.6) * unit);

/** What a piece needs on a computer to hold its name and its months, in rem: the sizes of .ones-wide in lists.css. A shorter piece has neither. */
const needOf = (part: Part, now: Date) => Math.max(widthOf(part.name) * EM * 1.375, monthsText(part, now).length * 0.5) + 1.25;

/** The top of the list through the last year: one strip from edge to edge, with an ink for each of the four who were there the longest and have room for their name. Pressing it tells all the names and dates. */
export function NumberOnes({ kind, reigns, range, now }: { kind: StatsItemType; reigns: Reign[]; range: TimeRange; now: Date }) {
  const parts = stripOf(reigns, now), short = shortStays(parts), long = parts.filter((part) => !short.has(part)), first = (reign: Reign) => dayWithYear(reign.from, now);
  const when = (reign: Reign) => (reign.until === null ? (monthsText(reign, now) === "Today" ? "Today" : `${first(reign)} to today`) : reign.from === reign.to ? first(reign) : `${first(reign)} to ${dayWithYear(reign.to, now)}`);
  const strip = (className: string, unit?: number, edge = 0, wide = 0) => {
    const labels = unit ? labelsOf(long, (part) => labelWidth(part, now, unit), edge) : undefined;
    const inks = inkReigns(parts, labels ? [...labels.keys()] : namedInside(parts, (part) => needOf(part, now), wide).filter((part) => !short.has(part)));
    return (
      <div key={className} className={`ones-strip ${className}`} style={{ "--least": unit } as CSSProperties}>
        {parts.map((part, i) => {
          const label = labels?.get(part), months = monthsText(part, now), pause = part.start - (parts[i - 1]?.end ?? 0);
          return (
            <Fragment key={part.from}>
              {pause > 0.01 && <span className="one-none" style={{ flexGrow: pause }} />}
              {short.has(part) ? <span className="one-short" style={{ flexGrow: part.end - part.start }} /> : <div className={`one ${inks.has(part.id) ? `ink-${inks.get(part.id)}` : "unprinted"}`} data-label={label && (label.below ? "below" : "above")}
                style={{ flexGrow: part.end - part.start, "--off": label && label.at - part.start, "--need": needOf(part, now) } as CSSProperties}>
                {(label || !labels) && <span className="one-label"><span className="one-name" dir="auto">{part.name}</span><span className="one-months">{months}</span></span>}
              </div>}
            </Fragment>
          );
        })}
        {parts.at(-1)!.end < 99.99 && <span className="one-none" style={{ flexGrow: 100 - parts.at(-1)!.end }} />}
      </div>
    );
  };
  return (
    <section className="ones">
      <details>
        <summary>
          <h2 className="ones-title">Your number ones <ChevronDown aria-hidden /></h2>
          <div aria-hidden>{ROOMS.map(([name, unit, edge]) => strip(name, unit, edge))}{WIDE.map((wide) => strip(`ones-wide ones-from-${wide}`, undefined, 0, wide))}</div>
        </summary>
        <ol>{parts.map((part) => <li key={part.from}><Link href={statsDetailHref(kind, part.id, range)} dir="auto">{part.name}<LinkPending /></Link><span>{when(part)}</span></li>)}</ol>
      </details>
      <SpotifyCredit />
    </section>
  );
}
