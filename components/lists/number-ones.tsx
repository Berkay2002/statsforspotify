import { ChevronDown } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { halfOf, widthOf } from "@/lib/stats/bands";
import { monthsOf } from "@/lib/stats/history";
import { statsDetailHref } from "@/lib/stats/navigation";
import { dayWithYear, stripOf, type Reign, type Strip as StripOf } from "@/lib/stats/number-ones";
import type { TimeRange } from "@/lib/spotify/types";

/** Ink 1 for whoever is number one now, ink 2 for the other one who has been it for longest. The rest stay unprinted, and leave two inks for the list below. */
export function inkReigns(reigns: Reign[], now: Date): Map<string, number> {
  const held = new Map<string, number>();
  for (const { id, start, end } of stripOf(reigns, now).parts) held.set(id, (held.get(id) ?? 0) + end - start);
  const current = reigns.at(-1)!.id, other = [...held.keys()].filter((id) => id !== current).sort((a, b) => held.get(b)! - held.get(a)!)[0];
  return new Map([[current, 1], ...(other ? [[other, 2] as const] : [])]);
}

/** The top of the list through the last year: one lane from edge to edge, where each new number one comes up over the one before. Pressing it tells the dates. */
export function NumberOnes({ reigns, inks, range, now }: { reigns: Reign[]; inks: ReadonlyMap<string, number>; range: TimeRange; now: Date }) {
  const { parts } = stripOf(reigns, now);
  const when = ({ from, to, until }: Reign) => (until === null ? `${dayWithYear(from, now)} to today` : from === to ? `On ${dayWithYear(from, now)}` : `${dayWithYear(from, now)} to ${dayWithYear(to, now)}`);
  return (
    <details className="ones">
      <summary>
        <h2 className="ones-title">Your number ones <ChevronDown aria-hidden /></h2>
        {/* A phone has room for about five names, so with more of them it starts half a year ago */}
        <Strip className="ones-narrow" {...stripOf(reigns, now, parts.length > 5 ? 182 : 365)} now={now} inks={inks} gap={135} />
        <Strip className="ones-wide" {...stripOf(reigns, now)} now={now} inks={inks} gap={62} />
      </summary>
      <ol>{parts.map((part) => <li key={part.from}><Link href={statsDetailHref("artist", part.id, range)} dir="auto">{part.name}</Link><span>{when(part)}</span></li>)}</ol>
    </details>
  );
}

function Strip({ parts, start, now, inks, gap, className }: StripOf & { now: Date; inks: ReadonlyMap<string, number>; gap: number; className: string }) {
  const months = monthsOf([{ at: start, rank: 1 }, { at: now.toISOString(), rank: 1 }], gap);
  return (
    <div className={className} aria-hidden>
      <div className="ones-strip">
        {parts.map((part, i) => (
          <div key={part.from} className={`one ${inks.has(part.id) ? `ink-${inks.get(part.id)}` : "unprinted"}`} style={{ "--start": part.start, "--end": part.end, "--len": widthOf(part.name), "--half": halfOf(part.name) } as CSSProperties}>
            {i > 0 && <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 100C60 100 40 0 100 0V100Z" /><path d="M0 100C60 100 40 0 100 0" /></svg>}
            <span dir="auto">{part.name}</span>
          </div>
        ))}
      </div>
      <div className="ones-months">{months.map(({ x, text }) => <span key={x} style={{ left: `${x / 10}%` }}>{text}</span>)}</div>
    </div>
  );
}
