import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Cover } from "@/components/bands/cover";
import { SpotifyCredit, SpotifyIcon } from "@/components/spotify-logo";
import { halfOf, lanes, widthOf } from "@/lib/stats/bands";
import { shareInks, sharedOf, throughPath, type Kind, type SavedItem } from "@/lib/stats/friends";
import "./friends.css";

const DEPTH = 10;
const open = (kind: Kind, id: string) => `https://open.spotify.com/${kind}/${id}`;

interface Lists { kind: Kind; name: string; theirs: SavedItem[]; yours: SavedItem[]; theirHref: (id: string) => string; yourHref: (id: string) => string }

/**
 * Their top ten down the left edge and yours down the right. What you share runs through as one band, in ink; the rest stops
 * on its own side, or runs on to the edge when you have no list. The same number one is one broad band with its name written once.
 */
export function TwoLists({ kind, name, theirs, yours, theirHref, yourHref }: Lists) {
  const left = theirs.slice(0, DEPTH), right = yours.slice(0, DEPTH);
  const shared = sharedOf(left, right), inks = shareInks(shared);
  const same = !!left[0] && left[0].id === right[0]?.id, lane = lanes(DEPTH, same ? 1 : null);
  const through = new Map(shared.map(({ id, places }) => [id, places]));
  const ink = (id: string) => (inks.has(id) ? `ink-${inks.get(id)}` : "unprinted");
  const path = (id: string, places: [number?, number?]) => <path key={id} className={ink(id)} d={throughPath(places, lane)} />;
  const side = (items: SavedItem[], theirSide: boolean) => (
    <ol className={theirSide ? "two-side" : "two-side two-yours"} aria-label={theirSide ? `${name}’s list` : "Your list"}>
      {items.map((item) => {
        const { top, height } = lane[item.rank - 1], one = same && item.rank === 1, places = through.get(item.id);
        const style = { "--top": top, "--share": height, "--len": widthOf(item.name), "--half": halfOf(item.name) } as CSSProperties;
        return (
          <li key={item.id} value={item.rank} className={`two-lane ${ink(item.id)}${one ? " two-one" : ""}`} style={style}>
            <span className="two-rank" aria-hidden>{item.rank}</span>
            {one && theirSide && <a className="two-picture" href={open(kind, item.id)} target="_blank" rel="noreferrer" aria-label={`Open Spotify: ${item.name}`}><Cover src={item.imageUrl} eager sizes="140px" /><SpotifyIcon /></a>}
            {one && !theirSide
              ? <span className="sr-only">{item.name}, the same as {name}</span>
              : <Link className="two-text" href={(theirSide ? theirHref : yourHref)(item.id)}>
                  <span className="two-name" dir="auto" translate="no">{item.name}</span>
                  {item.by && <span className="two-by" dir="auto">{item.by}</span>}
                  {places && <span className="sr-only">, {theirSide ? `number ${places[1]} on yours` : `number ${places[0]} on theirs`}</span>}
                </Link>}
          </li>
        );
      })}
    </ol>
  );
  return (
    <div className={right.length ? "two" : "two two-alone"}>
      <div className="two-heads"><p dir="auto" translate="no">{name}</p><SpotifyCredit /><p>{right.length > 0 && "You"}</p></div>
      <div className="two-lanes">
        <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden>
          <g>
            {left.filter(({ id }) => !through.has(id)).map(({ id, rank }) => path(id, [rank, undefined]))}
            {right.filter(({ id }) => !through.has(id)).map(({ id, rank }) => path(id, [undefined, rank]))}
            {shared.filter(({ id }) => !inks.has(id)).map(({ id, places }) => path(id, places))}
          </g>
          <g>{shared.filter(({ id }) => inks.has(id)).map(({ id, places }) => path(id, places))}</g>
        </svg>
        {side(left, true)}
        {side(right, false)}
      </div>
    </div>
  );
}

/** From their place at the left to yours at the right. */
const BENDS = { up: "M0 12C55 12 45 0 100 0V10C45 10 55 22 0 22Z", down: "M0 0C55 0 45 12 100 12V22C45 22 55 10 0 10Z", same: "M0 6H100V16H0Z" };

/** Their list below the top ten, with your place at the other edge when you have it too. */
export function FurtherDown({ kind, name: owner, theirs, yours, theirHref }: Omit<Lists, "yourHref">) {
  const items = theirs.slice(DEPTH), mine = new Map(yours.map(({ id, rank }) => [id, rank]));
  const rows = (some: SavedItem[]) => (
    <ol className="two-rows" start={some[0].rank}>
      {some.map(({ id, name, by, imageUrl, rank }) => {
        const own = mine.get(id);
        return (
          <li key={id} value={rank}>
            <b aria-hidden>{rank}</b>
            <a href={open(kind, id)} target="_blank" rel="noreferrer" aria-label={`Open Spotify: ${name}`}><Cover src={imageUrl} sizes="80px" /><SpotifyIcon /></a>
            <Link href={theirHref(id)}>
              <span className="two-row-name" dir="auto" translate="no">{name}</span>
              {by && <span className="two-by" dir="auto">{by}</span>}
              {own && <span className="sr-only">, number {own} on yours</span>}
            </Link>
            {own && <><svg aria-hidden viewBox="0 0 100 22" preserveAspectRatio="none"><path d={BENDS[own < rank ? "up" : own > rank ? "down" : "same"]} /></svg><b aria-hidden>{own}</b></>}
          </li>
        );
      })}
    </ol>
  );
  if (!items.length) return null;
  return (
    <section className="two-further" aria-label={`${owner}, number 11 and on`}>
      {rows(items.slice(0, 10))}
      {items.length > 10 && <details className="more-rows"><summary className="friend-word">Show 21 to {items.at(-1)!.rank}</summary>{rows(items.slice(10))}</details>}
    </section>
  );
}

/** Two bands that don't meet: closed, or nobody there yet. What can be done about it is the first of them. */
export function Apart({ action }: { action?: ReactNode }) {
  return <div className="apart">{action ? <div>{action}</div> : <i />}<i /></div>;
}
