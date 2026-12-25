"use client";

import { useState, type CSSProperties, type FocusEvent } from "react";
import { BandColumns, BandShapes, inkOf } from "./band-picture";
import { exampleTimeline } from "@/lib/example";
import { bandPath, CROSSING, day, lanes, lifeOf } from "@/lib/stats/bands";

const { dates, items } = exampleTimeline, last = dates.length - 1;
const bands = items.map(({ ranks, ...item }) => ({ ...item, places: ranks }));
const columns = dates.map((iso) => ({ key: iso.slice(0, 10), label: <time dateTime={iso.slice(0, 10)}>{day(iso)}</time> }));

/** Tabbing to a name on the last date brings that date into view first. */
const show = ({ target }: FocusEvent) => { if (target.matches(":focus-visible") && target.getBoundingClientRect().left >= innerWidth) target.closest(".reel")?.scrollIntoView({ block: "end" }); };

/**
 * The invented person's lists. It starts with the first date beside the last, one crossing between them. Scrolling stretches that
 * crossing until the months in between show, and then goes through them: `--opening` in app/(public)/start.css. Any band can be pressed.
 */
export function ExamplePicture() {
  const [followed, setFollowed] = useState("marta");
  const { name, ranks } = items.find(({ id }) => id === followed)!;
  const inks = inkOf(bands, followed), lanesAt = dates.map((_, i) => lanes(10, ranks[i])), ends = [lanesAt[0], lanesAt[last]];
  return (
    <div className="bands" style={{ "--n": dates.length } as CSSProperties} onFocus={show}>
      <p className="reel-note">Made-up artists</p>
      <div className="pan">
        <BandShapes className="reel-first" inks={inks} dates={1} shape={({ places }) => bandPath([places[0]], ends)} />
        <BandShapes className="reel-last" inks={inks} from={CROSSING} dates={1 - CROSSING} shape={({ places }) => bandPath([places[last]], [ends[1]])} />
        <BandShapes className="reel-between" inks={inks} from={1} dates={last - 1 + CROSSING} shape={({ places }) => bandPath(places, lanesAt)} />
        <BandShapes className="reel-between reel-straight" inks={inks} from={1} dates={CROSSING} shape={({ places }) => bandPath([places[0], places[last]], ends)} />
        <BandColumns eager dates={columns} items={bands} inks={inks} lanesAt={lanesAt} onFollow={setFollowed} />
      </div>
      <p className="sr-only" role="status">{lifeOf(name, dates.map((at, i) => ({ at, rank: ranks[i] })))}</p>
    </div>
  );
}
