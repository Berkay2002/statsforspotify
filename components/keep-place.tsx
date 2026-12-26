"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const KEY = "place"; // in the browser's own entry for this visit to the page
const STILL_MS = 150; // without a scroll event: the scrolling has ended
const HOLD_MS = 2000; // the page may still change its height
const COMES_MS = 8000; // longer than we wait for Spotify
const FOOT = 24; // px: a page at its end grows and shrinks by less when the floating bar shows and hides its labels
let loading = true; // until this has stood on a page once

/** Keeps where a page stands, for the way back to it and for a reload. The browser does this itself, but only looks once: a page that comes a moment later is still too short then, or still the page that was left. */
export function KeepPlace() {
  const path = usePathname(), search = useSearchParams(), page = [path, search.get("item"), search.get("user_id")].join(); // the tabs only change the rest, and leave the place alone
  const goesBack = useRef(false), last = useRef(page), frame = useRef(0); // a frame while the page is being put back in its place
  const own = useRef<Record<string, unknown>>({});
  const keep = () => {
    // A link to a part of the page makes an entry without what Next keeps there, and Next would not find the way back to it
    const place = Math.max(0, Math.round(scrollY)), state = history.state?.__NA ? history.state : { ...own.current, ...history.state };
    if (!frame.current && state.__NA && (state !== history.state || state[KEY] !== place)) history.replaceState({ ...state, [KEY]: place }, "");
    if (history.state?.__NA) own.current = history.state;
  };
  // Next leaves a new page where the old one stood when its top is on the screen, also when that is under the bar or half-way down
  useEffect(() => {
    if (last.current !== page && !goesBack.current && scrollY && document.querySelector(".page")!.lastElementChild!.getBoundingClientRect().top >= 0) scrollTo({ top: 0, behavior: "instant" });
    last.current = page;
    goesBack.current = false;
  }, [page]);
  useEffect(() => {
    let still = 0;
    const stop = () => { cancelAnimationFrame(frame.current); frame.current = 0; };
    const putBack = (place: unknown) => {
      stop();
      clearTimeout(still); // what was scrolled belongs to the page that was left
      if (typeof place !== "number") return;
      let until = performance.now() + COMES_MS, there = false;
      const look = () => {
        const room = document.documentElement.scrollHeight - innerHeight;
        if (room >= place - 1) {
          if (Math.abs(scrollY - place) > (there && place > room - FOOT ? FOOT : 1)) scrollTo({ top: place, behavior: "instant" });
          if (!there) until = performance.now() + HOLD_MS;
          there = true;
        }
        frame.current = performance.now() < until ? requestAnimationFrame(look) : 0;
      };
      look();
    };
    const onClick = (event: MouseEvent) => {
      if ((event.target as Element).closest?.("a[href]")) { stop(); keep(); }
      goesBack.current = false;
    };
    const onBack = ({ state }: PopStateEvent) => { goesBack.current = true; putBack(state?.[KEY]); };
    const onScroll = () => { clearTimeout(still); still = window.setTimeout(keep, STILL_MS); };
    const hands = ["wheel", "touchstart", "pointerdown", "keydown"] as const; // whoever moves the page decides
    if (!loading || !("moved" in window)) putBack(history.state?.[KEY]); // a reload, or back from a page without this; `moved` comes from app/layout.tsx
    loading = false;
    addEventListener("click", onClick, true);
    addEventListener("popstate", onBack);
    addEventListener("scroll", onScroll, { passive: true });
    hands.forEach((name) => addEventListener(name, stop, { passive: true }));
    return () => {
      stop();
      clearTimeout(still);
      removeEventListener("click", onClick, true);
      removeEventListener("popstate", onBack);
      removeEventListener("scroll", onScroll);
      hands.forEach((name) => removeEventListener(name, stop));
    };
  }, []);
  useEffect(keep); // Next empties the entry when it asks for the page again
  return null;
}
