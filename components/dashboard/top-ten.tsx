"use client";

import Link from "next/link";
import { startTransition, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { BandPicture, type BandDate, type BandItem } from "@/components/bands/band-picture";
import { RankHistory } from "@/components/bands/rank-history";
import { LinkPending } from "@/components/link-pending";
import type { Point } from "@/lib/stats/history";

const KEY = "followed"; // in the browser's own entry for this visit to the page

/** The top ten, and below it everything saved about the one that is followed. Pressing another band follows that one instead, and pressing the followed one again, or its name below, opens its own page. Whoever comes back from there finds the same one followed. With only one list saved there is nothing to follow, and each band is the link. */
export function TopTen({ dates, items, main, histories, credit }: { dates: BandDate[]; items: BandItem[]; main?: string; histories: Record<string, Point[]>; credit: ReactNode }) {
  const [chosen, setChosen] = useState<string>(), [drawn, setDrawn] = useState<string>(), followed = chosen ?? main, below = drawn ?? main;
  // The band answers a press at once, its history is drawn right after
  const follow = (id: string) => { setChosen(id); startTransition(() => setDrawn(id)); };
  // Before the first paint, both at once
  useLayoutEffect(() => {
    const kept = history.state?.[KEY];
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the server cannot know it
    if (items.some(({ id }) => id === kept)) { setChosen(kept); setDrawn(kept); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- only on the way in
  useEffect(() => { if (chosen && history.state?.[KEY] !== chosen) history.replaceState({ ...history.state, [KEY]: chosen }, ""); }); // again when Next has emptied the entry
  const one = items.find(({ id }) => id === below), points = histories[below ?? ""] ?? [];
  const more = Object.values(histories).some(({ length }) => length > 1);
  return (
    <>
      <div className="since">{credit}<BandPicture eager dates={dates} items={items} followed={followed} onFollow={more ? follow : undefined} /></div>
      {more && one?.href && (
        <section className="follow-part" aria-labelledby="follow-title">
          <h2 id="follow-title" className="page-subtitle" dir="auto"><Link href={one.href} className="title-link">{one.name}<LinkPending /></Link></h2>
          {points.length > 1 && <RankHistory key={one.id} name={one.name} points={points} />}
        </section>
      )}
    </>
  );
}
