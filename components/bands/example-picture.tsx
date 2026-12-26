"use client";

import { useState } from "react";
import { WholePicture, type Keep } from "./band-picture";
import { exampleTimeline } from "@/lib/example";
import { BROAD, day, lifeOf } from "@/lib/stats/bands";

const { dates, items } = exampleTimeline, last = dates.length - 1;
// Nobody knows where they were outside these ten, so a band begins and ends with a cut
const history = items.map(({ id, ranks }) => ({ id, places: ranks }));
const bands = items.map(({ ranks, ...item }) => ({ ...item, places: [ranks[0] ?? undefined, ranks[last] ?? undefined] }));
const ends = [dates[0], dates[last]].map((iso) => ({ key: iso.slice(0, 10), label: <time dateTime={iso.slice(0, 10)}>{day(iso)}</time> }));

// The slope of the picture the owner chose, and the followed band never thinner than there: 34 px on a phone and 78 px on a computer
const keep: Keep = [[0.75, 0.37, 0.06], [0.55, 0.55, 0.06], [0.8, 0.8, 0.06]];

/** The invented person's first list beside the last. Any band can be pressed. */
export function ExamplePicture() {
  const [followed, setFollowed] = useState("marta");
  const { name, ranks } = items.find(({ id }) => id === followed)!;
  return (
    <>
      <WholePicture eager stands={BROAD} widths={[7.8, 15.5, 24]} keep={keep} dates={ends} items={bands} history={history} followed={followed} onFollow={setFollowed} />
      <p className="sr-only" role="status">{lifeOf(name, dates.map((at, i) => ({ at, rank: ranks[i] })))}</p>
    </>
  );
}
