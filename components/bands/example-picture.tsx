"use client";

import { useState } from "react";
import { BandPicture } from "./band-picture";
import { Field, Select } from "@/components/ui/field";
import { exampleTimeline } from "@/lib/example";
import { day, lifeOf } from "@/lib/stats/bands";

const { dates, items } = exampleTimeline;
const bands = items.map(({ ranks, ...item }) => ({ ...item, places: ranks }));
const columns = dates.map((iso) => ({ key: iso.slice(0, 10), label: <time dateTime={iso.slice(0, 10)}>{day(iso)}</time> }));

/** The invented person's five lists. The page's scroll moves them forward in time; anyone in them can be the one that is followed. */
export function ExamplePicture() {
  const [followed, setFollowed] = useState("marta");
  const { name, ranks } = items.find(({ id }) => id === followed)!;
  return (
    <div className="reel-stage">
      <div className="reel-head">
        <p>An example, with made-up artists</p>
        <Field label="Follow" inline><Select value={followed} onChange={(event) => setFollowed(event.target.value)}>{items.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</Select></Field>
      </div>
      <BandPicture dates={columns} items={bands} followed={followed} eager label="The example list on five dates" />
      <ol className="life" aria-hidden>{ranks.map((rank, i) => <li key={dates[i]}><b>{rank ?? "Off"}</b>{day(dates[i], "short")}</li>)}</ol>
      <p className="sr-only" role="status">{lifeOf(name, dates.map((at, i) => ({ at, rank: ranks[i] })))}</p>
    </div>
  );
}
