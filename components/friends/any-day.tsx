"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TabLinks, type TabLink } from "@/components/page-heading";
import type { TimeRange } from "@/lib/spotify/types";
import { halfOf, widthOf } from "@/lib/stats/bands";
import { isNow, when } from "@/lib/stats/facts";
import { shareInks, sharedOf, throughPath, type Kind } from "@/lib/stats/friends";
import { closestDay, inCommon, type Days } from "@/lib/stats/friends-time";
import { statsDetailHref } from "@/lib/stats/navigation";

/** The two sides of a band and how far they have met, each on its way from where it is to where it belongs. */
interface Moving { now: [number, number, number]; speed: [number, number, number]; goal: [number, number, number]; on: [boolean, boolean] }
const HURRY = 15; // how fast a band finds its place: about a third of a second
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

interface Props {
  data: Days; start: number; kind: Kind; range: TimeRange;
  /** Whose lists they are; `other` is null when the right one is the viewer's. */
  name: string; other: string | null;
  /** Whose artist pages the names lead to, when the viewer may open them. */
  leftId?: string; rightId?: string;
  /** The address of this page without a day or an item. */
  here: string;
  /** The names where the lists prove who had it first. */
  proven: string[];
  /** Who may stand at the right, when there is a choice. */
  choice: { name: string; href: string }[] | false;
}

/**
 * Their top ten down the left edge and yours down the right, on any day on which both have a saved list. What you share runs through as one
 * band, in ink; the rest stops on its own side. The bands glide to their places on the day under the finger, from wherever they are.
 */
export function AnyDay({ data: { names, days, newest }, start, kind, range, name, other, leftId, rightId, here, proven, choice }: Props) {
  const depth = useMemo(() => Math.max(...days.map(({ left, right }) => Math.max(left.length, right.length))), [days]);
  const closest = useMemo(() => closestDay(days), [days]);
  const look = (index: number, inksBefore?: ReadonlyMap<string, number>) => {
    const { left, right } = days[index], shared = sharedOf(left.map(String), right.map(String));
    return { index, inks: shareInks(shared, inksBefore), on: [...new Set([...left, ...right])] };
  };
  const [{ index, inks, on }, setLook] = useState(() => look(start));
  const [others, setOthers] = useState<number[]>([]); // on their way out
  const [moved, setMoved] = useState(false);
  const root = useRef<HTMLDivElement>(null), bands = useRef(new Map<number, Moving>()), frame = useRef(0), latest = useRef(index);
  const today = days.length - 1, { left, right } = days[index], alone = days.every((one) => !one.right.length);

  const placeOf = (lane: number) => `translateY(calc(${(lane / depth).toFixed(4)} * var(--h)))`;
  /** Where a name belongs on a day: beneath the picture when it isn't there. */
  const goalOf = (item: number, day: number): Pick<Moving, "goal" | "on"> => {
    const [a, b] = [days[day].left.indexOf(item), days[day].right.indexOf(item)];
    return { goal: [a < 0 ? depth : a, b < 0 ? depth : b, a < 0 || b < 0 ? 0 : 1], on: [a >= 0, b >= 0] };
  };
  const paint = () => {
    for (const element of root.current?.querySelectorAll<SVGPathElement | HTMLLIElement>("[data-name]") ?? []) {
      const band = bands.current.get(Number(element.dataset.name)), side = element.dataset.side;
      if (!band) continue;
      const [a, b, joined] = band.now, here = (n: 0 | 1) => band.on[n] || band.now[n] < depth - 0.01;
      if (side === undefined) element.setAttribute("d", here(0) || here(1) ? throughPath({ left: here(0) ? a : null, right: here(1) ? b : null, joined }, depth) : "");
      else {
        element.style.transform = placeOf(band.now[Number(side) as 0 | 1]);
        element.style.visibility = here(Number(side) as 0 | 1) ? "" : "hidden";
      }
    }
  };
  const run = () => {
    let last = performance.now();
    cancelAnimationFrame(frame.current);
    const step = (time: number) => {
      const seconds = Math.min(0.05, Math.max(0, time - last) / 1000), left = Math.exp(-HURRY * seconds);
      last = time;
      let busy = false;
      for (const band of bands.current.values()) for (const n of [0, 1, 2] as const) {
        // A spring without a bounce, solved exactly, so that a slow frame can't throw it off
        const away = band.now[n] - band.goal[n], pull = band.speed[n] + HURRY * away;
        band.now[n] = band.goal[n] + (away + pull * seconds) * left;
        band.speed[n] = (band.speed[n] - HURRY * pull * seconds) * left;
        if (Math.abs(band.now[n] - band.goal[n]) < 0.002 && Math.abs(band.speed[n]) < 0.02) [band.now[n], band.speed[n]] = [band.goal[n], 0]; else busy = true;
      }
      paint();
      if (busy) frame.current = requestAnimationFrame(step);
      else {
        for (const [item, { on }] of bands.current) if (!on[0] && !on[1]) bands.current.delete(item);
        setOthers([]);
      }
    };
    frame.current = requestAnimationFrame(step);
  };

  const go = (day: number) => {
    if (day === latest.current) return;
    if (!bands.current.size) for (const item of on) { const { goal, on } = goalOf(item, index); bands.current.set(item, { goal, on, now: [...goal], speed: [0, 0, 0] }); }
    latest.current = day;
    const next = look(day, inks), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const item of next.on) if (!bands.current.has(item)) bands.current.set(item, { ...goalOf(item, day), now: [depth, depth, 0], speed: [0, 0, 0] });
    for (const [item, band] of bands.current) {
      Object.assign(band, goalOf(item, day));
      if (still) [band.now, band.speed] = [[...band.goal], [0, 0, 0]];
    }
    setMoved(true);
    setLook(next);
    setOthers(still ? [] : [...bands.current.keys()].filter((item) => !next.on.includes(item)));
    if (!still) run();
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

  const ink = (item: number) => (inks.has(String(item)) ? `ink-${inks.get(String(item))}` : "unprinted");
  const all = [...on, ...others.filter((item) => !on.includes(item))];
  const path = (item: number) => { const { goal: [a, b, joined], on } = goalOf(item, index); return throughPath({ left: on[0] || !on[1] ? a : null, right: on[1] ? b : null, joined }, depth); };
  const side = (ids: number[], n: 0 | 1) => (
    <ol className={n ? "two-side two-yours" : "two-side"} aria-label={n ? (other ? `${other}’s list` : "Your list") : `${name}’s list`}>
      {[...ids, ...(moved ? all.filter((item) => !ids.includes(item)) : [])].map((item) => {
        const { id, name: title, by } = names[item], lane = ids.indexOf(item), there = lane >= 0, shared = left.includes(item) && right.includes(item);
        const back = shared ? (n ? left : right).indexOf(item) + 1 : 0, first = shared && proven.includes(id);
        return (
          <li
            key={item} data-name={item} data-side={n} value={there ? lane + 1 : undefined} inert={!there} aria-hidden={!there || undefined}
            className={`two-lane ${ink(item)}`} style={{ transform: placeOf(there ? lane : depth), "--len": widthOf(title), "--half": halfOf(title) } as CSSProperties}
          >
            <span className="two-rank" aria-hidden>{there && lane + 1}</span>
            <Link className="two-text" prefetch={false} href={first ? `${here}&item=${id}` : statsDetailHref(kind, id, range, n ? rightId : leftId)}>
              <span className="two-name" dir="auto" translate="no">{title}</span>
              {by && <span className="two-by" dir="auto">{by}</span>}
              {back > 0 && <span className="sr-only">, {n ? `number ${back} on ${other ? `${name}’s` : "theirs"}` : `number ${back} on ${other ? `${other}’s` : "yours"}`}{first && ". Who had it first"}</span>}
            </Link>
          </li>
        );
      })}
    </ol>
  );
  // How far below the top of the page's content the lanes begin, for the strip that covers whole lanes only
  useBeforePaint(() => {
    const time = root.current!.parentElement!, page = time.closest(".page")!, lanes = time.querySelector(".two-lanes")!;
    const observer = new ResizeObserver(() => time.style.setProperty("--above", `${lanes.getBoundingClientRect().top - page.getBoundingClientRect().top}px`));
    for (let part = time.previousElementSibling; part; part = part.previousElementSibling) observer.observe(part); // only what stands above: nothing here changes its size
    return () => observer.disconnect();
  }, []);
  const shared = inCommon(days[index]);
  const date = (at: string | null) => index === today && at && !isNow(at) && <span className="two-date">{when(at)}</span>;
  const head = (whose: string, at: string | null) => <p className="two-whose"><span>{whose}</span>{date(at)}</p>;
  return (
    <div className="two-time" style={{ "--depth": depth } as CSSProperties}>
      <div ref={root} className={alone ? "two two-alone" : "two"}>
        <div className="two-heads">{head(`${name}’s list`, newest[0])}{!alone && <p className="two-shared">{shared || "None"} in common</p>}{choice ? <Beside choice={choice} whose={alone ? "Compare" : other ? `${other}’s` : "Yours"}>{!alone && date(newest[1])}</Beside> : !alone && head("Yours", newest[1])}</div>
        <div className="two-lanes">
          {/* Unprinted first, then ink, the first ink on top. Always solid: a band may move, but never fade or show another through */}
          <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden>
            {all.toSorted((a, b) => (inks.get(String(b)) ?? 9) - (inks.get(String(a)) ?? 9)).map((item) => <path key={item} data-name={item} className={ink(item)} d={path(item)} />)}
          </svg>
          {side(left, 0)}
          {side(right, 1)}
        </div>
      </div>
      {today > 0 && <DayControl days={days} now={newest.every((at) => !at || isNow(at))} index={index} closest={closest} here={here} onDay={go} />}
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
function Beside({ choice, whose, children }: { choice: { name: string; href: string }[]; whose: string; children: ReactNode }) {
  const withDay = useDay();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="two-choice" suppressHydrationWarning aria-label={`${whose}. Choose another list`}><span className="two-whose"><span>{whose}</span>{children}</span><ChevronDown aria-hidden /></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {choice.map(({ name, href }) => <DropdownMenuItem key={href} asChild><Link href={withDay(href)} replace scroll={false} prefetch={false}><span dir="auto" translate="no">{name}</span></Link></DropdownMenuItem>)}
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

/** Takes the picture to any day: drag the grip, press the track, use the arrow keys, or follow the links. */
function DayControl({ days, now, index, closest, here, onDay }: { days: Days["days"]; now: boolean; index: number; closest: ReturnType<typeof closestDay>; here: string; onDay: (day: number) => void }) {
  const [held, setHeld] = useState<number | null>(null); // where the finger holds the grip
  const from = useRef(0); // how far from the middle of the grip the finger took it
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
  const letGo = () => setHeld(null);
  const link = (day: number, text: string) => (
    <a href={day === today ? here : `${here}&day=${days[day].day}`} className="friend-word" aria-current={index === day || undefined} onClick={(event) => { if (!event.metaKey && !event.ctrlKey) { event.preventDefault(); onDay(day); if (day === today) track.current!.querySelector("input")!.focus({ preventScroll: true }); } }}>{text}</a>
  );
  return (
    <>
      <div className="day" style={{ "--x": at } as CSSProperties} data-held={held !== null || undefined}>
        <div
          ref={track} className="day-track" style={{ "--n": fields.length } as CSSProperties}
          onPointerDown={(event) => { if (event.button) return; event.currentTarget.setPointerCapture(event.pointerId); take(event); follow(event); }}
          onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) follow(event); }}
          onPointerUp={letGo} onPointerCancel={letGo} onLostPointerCapture={letGo}
        >
          {fields.map(({ x, end }, i) => <span key={x} className="day-field" data-first={!i || undefined} data-last={i === fields.length - 1 || undefined} style={{ "--from": x, "--to": end } as CSSProperties} />)}
          {fields.map(({ x, text }, i) => <span key={x} className="day-name" data-first={!i || undefined} style={{ "--from": x, "--every": [8, 1, 2, 1, 4, 1, 2, 1][i % 8] } as CSSProperties}>{text}</span>)}
          {closest && <span className="day-mark" aria-hidden data-late={places[closest.index] > 0.5 || undefined} style={{ "--from": places[closest.index] } as CSSProperties}>Most in common</span>}
          <span className="day-grip" aria-hidden><ChevronLeft viewBox="6 4 12 16" data-off={!index || undefined} /><span>{on}{year && <small>{year}</small>}</span><ChevronRight viewBox="6 4 12 16" data-off={index === today || undefined} /></span>
          <input type="range" min={0} max={today} value={index} onChange={(event) => onDay(Number(event.target.value))} aria-label="Day" aria-valuetext={`${says(index)}, ${inCommon(days[index])} in common`} />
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
