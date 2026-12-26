"use client";

import Link from "next/link";
import { useDeferredValue, useState, type ReactNode } from "react";
import { BandPicture, type BandDate, type BandItem } from "@/components/bands/band-picture";
import { RankHistory } from "@/components/bands/rank-history";
import { LinkPending } from "@/components/link-pending";
import type { Point } from "@/lib/stats/history";

/** The top ten, and below it everything saved about the one that is followed. Pressing another band follows that one instead, and pressing the followed one again, or its name below, opens its own page. With only one list saved there is nothing to follow, and each band is the link. */
export function TopTen({ dates, items, main, histories, credit }: { dates: BandDate[]; items: BandItem[]; main?: string; histories: Record<string, Point[]>; credit: ReactNode }) {
  const [followed, setFollowed] = useState(main);
  // The band answers a press at once, its history is drawn right after
  const below = useDeferredValue(followed), one = items.find(({ id }) => id === below), points = histories[below ?? ""] ?? [];
  const more = Object.values(histories).some(({ length }) => length > 1);
  return (
    <>
      <div className="since">{credit}<BandPicture eager dates={dates} items={items} followed={followed} onFollow={more ? setFollowed : undefined} /></div>
      {more && one?.href && (
        <section className="follow-part" aria-labelledby="follow-title">
          <h2 id="follow-title" className="page-subtitle" dir="auto"><Link href={one.href} className="title-link">{one.name}<LinkPending /></Link></h2>
          {points.length > 1 && <RankHistory key={one.id} name={one.name} points={points} />}
        </section>
      )}
    </>
  );
}
