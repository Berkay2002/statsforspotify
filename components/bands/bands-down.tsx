import type { CSSProperties } from "react";
import { BandShapes, inkOf, lanesOf, type BandDate, type BandItem } from "./band-picture";
import { Cover } from "./cover";
import { chooseInks, halfOf, widthOf, type Placed } from "@/lib/stats/bands";

/**
 * The top of the list with time running down the page: one column for each rank, number 1 at the left, and every date a stop with its date beside it.
 * The bands come in cut straight at the top and end today, each with its cover. It is the same drawing as BandPicture, turned over its diagonal.
 * Whoever is followed is broad, on top, and named also where the columns are too narrow for the other names. A lower `depth` makes them broader on a phone.
 */
export function BandsDown({ dates, items, followed, depth = 10, history, eager }: { dates: BandDate[]; items: BandItem[]; followed?: string; depth?: number; history?: Placed[]; eager?: boolean }) {
  const inks = inkOf(items, chooseInks(history ?? items, followed), followed), last = dates.length - 1, rows = lanesOf(items, inks, dates.length, depth);
  return (
    <div className="bands bands-down" style={{ "--n": dates.length } as CSSProperties}>
      <div className="pan-down">
        <BandShapes down inks={inks} dates={dates.length} laneOf={rows.laneOf} widths={[22, 12, 5.5]} lane={rows.lane} />
        {dates.map((date, i) => (
          <div className="stop" key={date.key} style={{ "--i": i } as CSSProperties} data-first={i === 0 || undefined}>
            <p className="stop-date">{date.label}</p>
            <ol>
              {items.filter((item) => rows.laneOf(item)[i]).sort((a, b) => rows.rowOf(a)[i]! - rows.rowOf(b)[i]!).map((item) => {
                const rank = item.places[i], { top, height } = rows.laneOf(item)[i]!;
                return (
                  <li key={item.id} value={rank ?? undefined} className={`post ${inks.ink(item)}${item === inks.main ? " post-broad" : ""}`} style={{ "--top": top, "--share": height, "--len": widthOf(item.name), "--half": halfOf(item.name) } as CSSProperties}>
                    <span className="post-rank" aria-hidden>{rank ?? "Out"}</span>
                    <span className="post-name" dir="auto" translate="no">{item.name}</span>
                    {i === last && <Cover src={item.imageUrl} eager={eager} sizes="(min-width: 1000px) 20vw, 30vw" />}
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
