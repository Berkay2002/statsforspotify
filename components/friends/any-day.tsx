"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { BandPicture } from "@/components/bands/band-picture";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TabLinks, type TabLink } from "@/components/page-heading";
import type { TimeRange } from "@/lib/spotify/types";
import { halfOf, signsOf, widthOf } from "@/lib/stats/bands";
import { isNow, when } from "@/lib/stats/facts";
import { bendsOf, clearOf, layersOf, shareInks, sharedOf, throughPath, type Kind } from "@/lib/stats/friends";
import { closestDay, commonOf, dayIndex, type Days } from "@/lib/stats/friends-time";
import { statsDetailHref } from "@/lib/stats/navigation";

/** Where a band stands: its lanes at the left and at the right, below zero where it is not, and how far its bend is moved on a phone and on a computer (bendsOf), in tenths of the drawing. */
type Stand = readonly [left: number, right: number, near: number, wide: number];
/** A band on its way from where it is to where it belongs. */
interface Moving { now: [...Stand]; speed: [...Stand]; goal: Stand } // the first two change on the way: never the days’ own
const HURRY = 24; // how fast a band finds its place: about a fifth of a second
const NEAR = 2; // lanes. Further than that nobody follows it, and it would run over all the names on its way
const SONG = 440; // thousandths of the picture: how far a song's lane goes on a phone, so that its name is whole (--flat in friends.css)
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

interface Choice { name: string; href: string; current: boolean }
interface Props {
  data: Days; kind: Kind; range: TimeRange;
  /** Whose lists they are; `other` is null when the right one is the viewer's. `list` is what the left one is called. */
  name: string; list: string; other: string | null;
  /** Whose artist pages the names lead to, when the viewer may open them. */
  leftId?: string; rightId?: string;
  /** The address of this page without a day or an item. */
  here: string;
  /** The names where the lists prove who had it first. */
  proven: string[];
  /** Who may stand at the right, when there is a choice. */
  choice: Choice[] | false;
}

/**
 * Their top ten down the left edge and yours down the right, on any day on which both have a saved list. What you share runs through as one
 * band, in ink; the rest stops on its own side. From day to day the shared bands glide to their places, whole and on top; everything else, and a
 * day on which one of them is far away, is there at once.
 */
export function AnyDay({ data: { names, days, newest }, kind, range, name, list, other, leftId, rightId, here, proven, choice }: Props) {
  const depth = useMemo(() => Math.max(...days.map(({ left, right }) => Math.max(left.length, right.length))), [days]);
  const closest = useMemo(() => closestDay(days), [days]);
  /** The widest name of all days, on one line and on two, but for those far wider than nearly all the others. */
  const longest = useMemo(() => {
    const most = (of: (name: string) => number) => {
      const all = names.map(({ name }) => of(name)).sort((a, b) => a - b), usual = all[Math.floor(0.9 * (all.length - 1))];
      return all.findLast((width) => width <= 1.6 * usual) ?? 4;
    };
    return { "--len": most(widthOf), "--half": most(halfOf) };
  }, [names]);
  const look = (index: number, inksBefore?: ReadonlyMap<string, number>) => {
    const { left, right } = days[index], shared = sharedOf(left.map(String), right.map(String));
    return { index, inks: shareInks(shared, inksBefore), on: [...new Set([...left, ...right])] };
  };
  const asked = useSearchParams().get("day"); // the browser's address: on the way back the page itself is still the one of the first day
  const [{ index, inks, on }, setLook] = useState(() => look(dayIndex(days, asked)));
  const [moved, setMoved] = useState(false);
  const root = useRef<HTMLDivElement>(null), bands = useRef(new Map<number, Moving>()), frame = useRef(0), latest = useRef(index);
  const today = days.length - 1, { left, right } = days[index], alone = days.every((one) => !one.right.length);

  const placeOf = (lane: number) => `translateY(calc(${(lane / depth).toFixed(4)} * var(--h)))`;
  const stands = useMemo(() => days.map(({ left, right }) => {
    const both = left.filter((item) => right.includes(item)), places = both.map((item): [number, number] => [left.indexOf(item), right.indexOf(item)]);
    const [near, wide] = [false, true].map((wide) => bendsOf(places, depth, wide)), at = (bends: number[], item: number) => (bends[both.indexOf(item)] ?? 0) / 100;
    return new Map([...new Set([...left, ...right])].map((item): [number, Stand] => [item, [left.indexOf(item), right.indexOf(item), at(near, item), at(wide, item)]]));
  }), [days, depth]);
  const standOf = (item: number, day: number) => stands[day].get(item)!;
  const path = ([a, b, ...bends]: Stand, wide = false) => throughPath(a < 0 ? null : a, b < 0 ? null : b, depth, 100 * bends[+wide], kind === "track" && !wide ? SONG : undefined);
  const paint = () => {
    const names: { lane: HTMLLIElement; side: number; order: number; at: number }[] = [], screen = matchMedia("(min-width: 768px)").matches ? "wide" : "near";
    for (const element of root.current?.querySelectorAll<SVGPathElement | HTMLLIElement>("[data-name]") ?? []) {
      const item = Number(element.dataset.name), places = bands.current.get(item)?.now ?? standOf(item, latest.current);
      if (element instanceof SVGPathElement) { element.setAttribute("d", path(places, element.matches(".wide"))); continue; }
      const side = Number(element.dataset.side);
      element.style.transform = placeOf(places[side]);
      names.push({ lane: element, side, order: Number(element.dataset[screen]), at: places[side] });
    }
    // A name is there whole or not at all: not while a band on its way lies over its lane
    for (const { lane, side, order, at } of names) lane.toggleAttribute("data-under", names.some((other) => other.side === side && other.order < order && Math.abs(other.at - at) < 0.98));
  };
  const run = () => {
    let last = performance.now();
    cancelAnimationFrame(frame.current);
    const step = (time: number) => {
      const seconds = Math.min(0.05, Math.max(0, time - last) / 1000), left = Math.exp(-HURRY * seconds);
      last = time;
      for (const [item, band] of bands.current) {
        for (const n of [0, 1, 2, 3] as const) {
          // A spring without a bounce, solved exactly, so that a slow frame can't throw it off
          const away = band.now[n] - band.goal[n], pull = band.speed[n] + HURRY * away;
          band.now[n] = band.goal[n] + (away + pull * seconds) * left;
          band.speed[n] = (band.speed[n] - HURRY * pull * seconds) * left;
        }
        if ([0, 1, 2, 3].every((n) => Math.abs(band.now[n] - band.goal[n]) < 0.01 && Math.abs(band.speed[n]) < 0.1)) bands.current.delete(item);
      }
      paint();
      if (bands.current.size) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };

  const go = (day: number) => {
    if (day === latest.current) return;
    const both = (at: number) => days[at].left.filter((item) => days[at].right.includes(item)), before = both(latest.current);
    const some = both(day).filter((item) => before.includes(item)).map((item): [number, Moving] => {
      const { now, speed } = bands.current.get(item) ?? { now: [...standOf(item, latest.current)], speed: [0, 0, 0, 0] };
      return [item, { now, speed, goal: standOf(item, day) }];
    });
    const far = ({ now, goal }: Moving) => Math.max(...now.map((at, n) => Math.abs(at - goal[n])));
    const glide = !matchMedia("(prefers-reduced-motion: reduce)").matches && some.every(([, band]) => far(band) <= NEAR);
    bands.current = new Map(glide ? some.filter(([, band]) => far(band) > 0) : []);
    latest.current = day;
    flushSync(() => { setMoved(true); setLook(look(day, inks)); }); // before the next frame, so that every name comes with its own place
    run();
  };
  useBeforePaint(() => { if (moved) paint(); }); // what React has just drawn stands where it belongs; put it back where it is
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // The day is in the address, so that it can be sent to somebody and survives a reload
  useEffect(() => {
    if (!moved) return;
    // What else the entry holds, such as opened rows, stays. Without __NA Next hears of the new address
    const timer = setTimeout(() => history.replaceState({ ...history.state, __NA: undefined }, "", index === today ? here : `${here}&day=${days[index].day}`), 250);
    return () => clearTimeout(timer);
  }, [moved, index, today, here, days]);

  /** What lies on what, on a phone and on a computer: the inks on top, in an order that leaves no splinter, then what is shared without one, and under all of it what stops on its own side. */
  const layers = useMemo(() => {
    const both = on.filter((item) => left.includes(item) && right.includes(item)).sort((a, b) => a - b), inked = both.filter((item) => inks.has(String(item))), rest = both.filter((item) => !inks.has(String(item)));
    return [false, true].map((wide) => [...layersOf(inked.map((item) => { const [a, b, ...bends] = stands[index].get(item)!; return [a, b, 100 * bends[+wide]]; }), depth, wide).map((i) => inked[i]), ...rest]);
  }, [on, left, right, inks, stands, index, depth]);
  const orderOf = (item: number, wide: boolean) => { const at = layers[+wide].indexOf(item); return at < 0 ? depth : at; };
  const ink = (item: number) => (inks.has(String(item)) ? `ink-${inks.get(String(item))}` : "unprinted");
  const words = (item: number) => <><span className="two-name" dir="auto" translate="no" data-signs={signsOf(names[item].name)}>{names[item].name}</span>{names[item].by && <span className="two-by" dir="auto" data-signs={signsOf(names[item].by)}>{names[item].by}</span>}</>;
  /** What the bends of its own band and of those on top take of a lane. */
  const clearFor = (item: number, lane: number, n: 0 | 1) => {
    const [near, wide] = layers.map((order, wide) => order.filter((other) => orderOf(other, !!wide) <= orderOf(item, !!wide)).map((other): [number, number, number] => {
      const [a, b, ...bends] = standOf(other, index), bend = 100 * bends[wide];
      return n ? [b, a, -bend] : [a, b, bend];
    }));
    return { ...clearOf(lane, wide, depth, true), ...(kind === "track" ? { ...clearOf(lane, near, depth, false, SONG, "name"), ...clearOf(lane, near, depth, false, SONG, "by") } : clearOf(lane, near, depth)) };
  };
  const side = (ids: number[], n: 0 | 1) => (
    <ol className={n ? "two-side two-yours" : "two-side"} aria-label={n ? (other ? `${other}’s list` : "Your list") : list}>
      {ids.map((item, lane) => {
        const { id } = names[item], back = (n ? left : right).indexOf(item) + 1, first = back > 0 && proven.includes(id);
        return (
          <li key={item} data-name={item} data-side={n} data-near={orderOf(item, false)} data-wide={orderOf(item, true)} value={lane + 1} className={`two-lane ${ink(item)}`} style={{ transform: placeOf(lane), ...clearFor(item, lane, n) } as CSSProperties}>
            <span className="two-rank" aria-hidden>{lane + 1}</span>
            <Link className="two-text" prefetch={false} href={first ? `${here}&item=${id}` : statsDetailHref(kind, id, range, n ? rightId : leftId)}>
              {words(item)}
              {back > 0 && <span className="sr-only">, {n ? `number ${back} on ${other ? `${name}’s` : "theirs"}` : `number ${back} on ${other ? `${other}’s` : "yours"}`}{first && ". Who had it first"}</span>}
            </Link>
          </li>
        );
      })}
    </ol>
  );
  /** Nobody to compare with: drawn as the overview of a first visit, number one large and every cover at the edge. */
  const one = () => (
    <BandPicture
      eager dates={[{ key: "alone", label: list }]} followed={left.length ? names[left[0]].id : undefined} depth={left.length}
      items={left.map((item, lane) => ({ ...names[item], imageUrl: names[item].imageUrl ?? null, href: statsDetailHref(kind, names[item].id, range, leftId), places: [lane + 1] }))}
    />
  );
  // How far below the top of the page's content the lanes begin, so that they are as high as the rest of the screen lets them be
  useBeforePaint(() => {
    const time = root.current!.parentElement!, page = time.closest(".page")!, lanes = time.querySelector(".two-lanes")!;
    const observer = new ResizeObserver(() => time.style.setProperty("--above", `${lanes.getBoundingClientRect().top - page.getBoundingClientRect().top}px`));
    for (let part = time.previousElementSibling; part; part = part.previousElementSibling) observer.observe(part); // only what stands above: nothing here changes its size
    return () => observer.disconnect();
  }, []);
  const date = (at: string | null) => index === today && at && !isNow(at) && <span className="two-date">{when(at)}</span>;
  const head = (whose: string, at: string | null) => <p className="two-whose"><span data-signs={signsOf(whose)}>{whose}</span>{date(at)}</p>;
  return (
    <div className="two-time" style={{ "--depth": depth, ...longest } as CSSProperties}>
      <div ref={root} className={alone ? "two two-alone" : "two"}>
        <div className="two-heads">{head(list, newest[0])}{!alone && <p className="two-shared">{commonOf(days[index]).replaceAll(" ", "\u00a0")} {"in\u00a0common"}</p>}{choice ? <Beside choice={choice} whose={alone ? "Compare" : other ? `${other}’s` : "Yours"}>{!alone && date(newest[1])}</Beside> : !alone && head("Yours", newest[1])}</div>
        <div className="two-lanes">
          {alone ? one() : (
            <>
              {/* Always solid: a band may move, but never fade or show another through */}
              <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden>
                {/* A phone and a computer have each their own bends and layers: friends.css shows one of them */}
                {["near", "wide"].flatMap((look, wide) => [...on.filter((item) => !layers[0].includes(item)), ...layers[wide].toReversed()].flatMap((item) => (layers[0].includes(item) ? ["gap", ink(item)] : [ink(item)]).map((of) => (
                  <path key={`${item} ${look} ${of === "gap"}`} data-name={item} className={`${look} ${of}`} d={path(standOf(item, index), !!wide)} />
                ))))}
              </svg>
              {side(left, 0)}
              {side(right, 1)}
            </>
          )}
        </div>
      </div>
      {today > 0 && <DayControl days={days} alone={alone} now={newest.every((at) => !at || isNow(at))} index={index} closest={closest} here={here} onDay={go} />}
    </div>
  );
}

/** Another list, period or person keeps the day that has been chosen. AnyDay writes it in the address. */
function useDay() {
  const day = useSearchParams().get("day");
  return (href: string) => (day ? `${href}&day=${encodeURIComponent(day)}` : href);
}

export function DayTabs({ tabs, label }: { tabs: TabLink[]; label: string }) {
  const withDay = useDay();
  return <TabLinks label={label} tabs={tabs.map((tab) => ({ ...tab, href: withDay(tab.href) }))} />;
}

/** Whose list stands at the right: the words are the button. */
function Beside({ choice, whose, children }: { choice: Choice[]; whose: string; children: ReactNode }) {
  const withDay = useDay(), router = useRouter(), [waiting, start] = useTransition(), [next, setNext] = useState(whose), button = useRef<HTMLButtonElement>(null), [gap, setGap] = useState(0); // under the whole line, or it would cut the words on it
  return (
    <DropdownMenu onOpenChange={() => setGap(button.current!.closest(".two-heads")!.getBoundingClientRect().bottom - button.current!.getBoundingClientRect().bottom)}>
      <DropdownMenuTrigger ref={button} className="two-choice" data-pending={waiting || undefined} suppressHydrationWarning aria-label={`${whose}. Choose another list`}><span className="two-whose"><span data-signs={signsOf(waiting ? next : whose)}>{waiting ? next : whose}</span>{!waiting && children}</span><ChevronDown aria-hidden /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={gap}>
        {choice.map(({ name, href, current }) => <DropdownMenuItem key={href} asChild><Link href={withDay(href)} replace scroll={false} prefetch={false} aria-current={current || undefined}
          onNavigate={(event) => { event.preventDefault(); setNext(name); start(() => router.replace(withDay(href), { scroll: false })); }} /* the menu is gone before the list is here, so the button waits */><span dir="auto" translate="no" data-signs={signsOf(name)}>{name}</span></Link></DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const MONTH = 30.44;
/** The months, quarters or years between two days as fields of one broad track, from 0 to 1. */
function fieldsOf(from: number, to: number): { x: number; end: number; text: string }[] {
  const months = (to - from) / 86_400_000 / MONTH, step = months > 40 ? 12 : months > 15 ? 3 : 1;
  const date = new Date(from), edges = [from];
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCMonth(date.getUTCMonth() - (date.getUTCMonth() % step) + step, 1);
  for (; date.getTime() < to; date.setUTCMonth(date.getUTCMonth() + step)) edges.push(date.getTime());
  return edges.map((edge, i) => {
    const middle = new Date(edge), text = step === 12 || (!middle.getUTCMonth() && i) ? String(middle.getUTCFullYear()) : middle.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
    return { x: (edge - from) / (to - from), end: ((edges[i + 1] ?? to) - from) / (to - from), text };
  });
}

/** Which of the months have a name when only every second, fourth or eighth has room. */
const everyOf = (i: number) => [8, 1, 2, 1, 4, 1, 2, 1][i % 8];

/** Takes the picture to any day: drag the grip, press the track or an arrow, use the arrow keys, or follow the links. */
function DayControl({ days, alone, now, index, closest, here, onDay }: { days: Days["days"]; alone: boolean; now: boolean; index: number; closest: ReturnType<typeof closestDay>; here: string; onDay: (day: number) => void }) {
  const [held, setHeld] = useState<number | null>(null); // where the finger holds the grip
  const from = useRef(0); // how far from the middle of the grip the finger took it
  const press = useRef({ x: 0, step: 0 }); // on an arrow, until the finger moves
  const track = useRef<HTMLDivElement>(null), today = days.length - 1;
  const { places, fields } = useMemo(() => {
    const times = days.map(({ day }) => Date.parse(day)), length = times[times.length - 1] - times[0];
    return { places: times.map((time) => (time - times[0]) / length), fields: fieldsOf(times[0], times[times.length - 1]) };
  }, [days]);
  const says = (day: number) => (day < today ? when(days[day].day) : now ? "Today" : "Latest"); // an old list is not today's
  const at = held ?? places[index];
  const [on, year] = index < today ? [new Date(days[index].day).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }), when(days[index].day).match(/\d{4}$/)?.[0]] : [says(index)];
  const take = ({ clientX }: PointerEvent) => {
    const { left, right } = track.current!.querySelector(".day-grip")!.getBoundingClientRect();
    from.current = clientX >= left && clientX <= right ? clientX - (left + right) / 2 : 0;
  };
  const follow = ({ clientX }: PointerEvent) => {
    const { left, width } = track.current!.getBoundingClientRect(), grip = track.current!.querySelector<HTMLElement>(".day-grip")!.offsetWidth;
    const x = Math.min(1, Math.max(0, (clientX - from.current - left - grip / 2) / (width - grip)));
    setHeld(x);
    onDay(places.reduce((best, place, i) => (Math.abs(place - x) <= Math.abs(places[best] - x) ? i : best), 0));
  };
  const letGo = () => { press.current.step = 0; setHeld(null); };
  // The day that is shown has no link to itself, so the keyboard goes on from the strip
  const link = (day: number, text: string) => (index === day ? <span className="friend-word">{text}</span> : (
    <a href={day === today ? here : `${here}&day=${days[day].day}`} className="friend-word" onClick={(event) => { if (!event.metaKey && !event.ctrlKey) { event.preventDefault(); event.currentTarget.closest(".day-jumps")!.previousElementSibling!.querySelector("input")!.focus({ preventScroll: true }); onDay(day); } }}>{text}</a>
  ));
  return (
    <>
      <div className="day" style={{ "--x": at } as CSSProperties} data-held={held !== null || undefined}>
        <div
          ref={track} className="day-track" style={{ "--n": fields.length } as CSSProperties}
          onPointerDown={(event) => {
            if (event.button) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            take(event);
            press.current = { x: event.clientX, step: Number((event.target as Element).closest<HTMLElement>("[data-step]")?.dataset.step ?? 0) };
            if (!press.current.step) follow(event);
          }}
          onPointerMove={(event) => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId) || (press.current.step && Math.abs(event.clientX - press.current.x) < 6)) return;
            press.current.step = 0;
            follow(event);
          }}
          onPointerUp={() => { if (press.current.step) onDay(index + press.current.step); letGo(); }} onPointerCancel={letGo} onLostPointerCapture={letGo}
        >
          {fields.slice(1).map(({ x }, i) => <span key={x} className="day-edge" style={{ "--from": x, "--every": everyOf(i + 1) } as CSSProperties} />)}
          {fields.map(({ x, text }, i) => <span key={x} className="day-name" data-first={!i || undefined} style={{ "--from": x, "--every": everyOf(i) } as CSSProperties}>{text}</span>)}
          <span className="day-grip" aria-hidden>
            {index > 0 && <span className="day-step" data-step={-1}><ChevronLeft viewBox="6 4 12 16" /></span>}
            <span>{on}{year && <small>{year}</small>}</span>
            {index < today && <span className="day-step" data-step={1}><ChevronRight viewBox="6 4 12 16" /></span>}
          </span>
          <input type="range" min={0} max={today} value={index} onChange={(event) => onDay(Number(event.target.value))} aria-label="Day" aria-valuetext={`${says(index)}${alone ? "" : `, ${commonOf(days[index])} in common`}`} />
        </div>
      </div>
      <div className="day-jumps">
        {closest && link(closest.index, `Most in common: ${says(closest.index)}`)}
        {index < today && link(today, says(today))}
      </div>
      <noscript><div className="day-jumps day-plain">{fields.map(({ end, text }) => {
        const day = places.findLastIndex((place) => place <= end);
        return <a key={end} href={`${here}&day=${days[day].day}`} className="friend-word">{text}</a>;
      })}</div></noscript>
    </>
  );
}
