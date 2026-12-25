import type { CSSProperties, ReactNode } from "react";
import { Cover } from "@/components/bands/cover";
import { PlayButton } from "@/components/play-button";
import { halfOf, lifeOf, widthOf } from "@/lib/stats/bands";
import type { DetailItem } from "@/lib/stats/detail";
import type { Kind } from "@/lib/stats/friends";
import type { Point } from "@/lib/stats/history";
import { drawTwo } from "@/lib/stats/two-histories";
import "./friends.css";

const INK = { theirs: "ink-1", yours: "ink-2" };

/** One artist or song on two people's lists: who had it first, and both bands through the same months. `yours` is null when there is nobody to compare with. */
export function TwoBands({ kind, item, headline, tabs, names, theirs, yours }: { kind: Kind; item: DetailItem; headline: string; tabs: ReactNode; names: [string, string]; theirs: Point[]; yours: Point[] }) {
  const pictures = [
    ["first-narrow", drawTwo(theirs, yours, 5, 180, names, { wide: 30, tall: 75 })],
    ["first-wide", drawTwo(theirs, yours, 9, 80, names, { wide: 15, tall: 80 })],
  ] as const;
  const at = (x: number, y: number) => ({ "--x": x, "--y": y }) as CSSProperties;
  return (
    <>
      <header className="first-head">
        <Cover src={item.imageUrl} eager sizes="(min-width: 768px) 300px, 34vw" />
        <div>
          <h1 dir="auto" style={{ "--len": widthOf(headline), "--half": halfOf(headline) } as CSSProperties}>{headline}</h1>
          <p className="friend-play"><PlayButton what={`spotify:${kind}:${item.id}`} name={item.name} url={`https://open.spotify.com/${kind}/${item.id}`} /></p>
        </div>
      </header>
      <div className="friend-tabs">{tabs}</div>
      <figure className="first">
        {pictures.map(([size, { theirs: a, yours: b, guessed, figures, labels, months }]) => (
          <div key={size} className={size} aria-hidden>
            {months.map(({ x, text }) => <span key={x} className="first-month" data-edge={x === 0 ? "start" : x === 1000 ? "end" : undefined} style={at(x, 0)}>{text}</span>)}
            <div>
              <svg viewBox="0 0 1000 1000" preserveAspectRatio="none">
                <path className="unprinted" d={guessed} />
                {b && <path className={INK.yours} d={b} />}
                {a && <path className={INK.theirs} d={a} />}
              </svg>
              {figures.map(({ whose, x, y, text }) => <span key={whose + x} className="first-figure" style={at(x, y)}>{text}</span>)}
              {labels.map(({ whose, x, y }) => <span key={whose} dir="auto" translate="no" className={`first-name ${INK[whose]}`} style={at(x, y)}>{names[whose === "theirs" ? 0 : 1]}</span>)}
            </div>
          </div>
        ))}
        <figcaption className="sr-only">{[theirs, yours].map((points, i) => points.length > 0 && <p key={i}>{names[i]}: {lifeOf(item.name, points)}</p>)}</figcaption>
      </figure>
    </>
  );
}
