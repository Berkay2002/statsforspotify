"use client"; // so that its drawing comes in one piece, also without JavaScript

import type { CSSProperties, ReactNode } from "react";
import { Cover } from "@/components/bands/cover";
import { HistoryShapes, picturesOf, SCREENS } from "@/components/bands/history-shapes";
import { PlayButton } from "@/components/play-button";
import { halfOf, lifeOf, signsOf, widthOf } from "@/lib/stats/bands";
import type { DetailItem } from "@/lib/stats/detail";
import type { Kind } from "@/lib/stats/friends";
import type { Point } from "@/lib/stats/history";
import "./friends.css";

/** One artist or song on two people's lists: who had it first, and under it a band for each of them through the same months, with the name above it. */
export function TwoBands({ kind, item, headline, tabs, people }: { kind: Kind; item: DetailItem; headline: string; tabs?: ReactNode; people: { name: string; points: Point[] }[] }) {
  return (
    <>
      <header className="first-head">
        <Cover src={item.imageUrl} eager sizes="(min-width: 768px) 300px, 34vw" />
        <div>
          <h1 dir="auto" data-signs={signsOf(headline)} style={{ "--len": widthOf(headline), "--half": halfOf(headline) } as CSSProperties}>{headline}</h1>
          <p className="friend-play"><PlayButton what={`spotify:${kind}:${item.id}`} name={item.name} url={`https://open.spotify.com/${kind}/${item.id}`} /></p>
        </div>
      </header>
      {tabs && <div className="friend-tabs">{tabs}</div>}
      <div className="first">
        {people.map(({ name, points }, i) => (
          <figure key={i} className={`ink-${i + 1}`}>
            <p className="first-name" dir="auto" translate="no" aria-hidden data-signs={signsOf(name)}>{name}</p>
            <div className="history">{SCREENS.map(({ months, shapes }) => <div key={months} className="history-band"><HistoryShapes pictures={picturesOf(points, shapes)} /></div>)}</div>
            <figcaption className="sr-only">{name}: {lifeOf(item.name, points)}</figcaption>
          </figure>
        ))}
      </div>
    </>
  );
}
