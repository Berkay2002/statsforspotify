"use client";

import { useEffect } from "react";

const KEY = "place"; // in the browser's own entry for this visit to the page
const ENOUGH_MS = 2000;

/** The way back to where a link was pressed. The browser does this itself, but only looks once: a page that comes a moment after the press on Back is still too short then, or still the page that was left. */
export function KeepPlace() {
  useEffect(() => {
    let frame = 0;
    const stop = () => cancelAnimationFrame(frame);
    const onClick = (event: MouseEvent) => {
      if ((event.target as Element).closest?.("a[href]")) history.replaceState({ ...history.state, [KEY]: Math.round(scrollY) }, "");
    };
    const onBack = ({ state }: PopStateEvent) => {
      stop();
      const place = state?.[KEY], until = performance.now() + ENOUGH_MS;
      if (typeof place !== "number") return;
      const look = () => {
        const room = document.documentElement.scrollHeight - innerHeight;
        if (room >= place - 1 && Math.abs(scrollY - place) > 1) scrollTo({ top: place, behavior: "instant" });
        if (performance.now() < until) frame = requestAnimationFrame(look);
      };
      look();
    };
    const hands = ["wheel", "touchstart", "pointerdown", "keydown"] as const; // whoever moves the page decides
    addEventListener("click", onClick, true);
    addEventListener("popstate", onBack);
    hands.forEach((name) => addEventListener(name, stop, { passive: true }));
    return () => {
      stop();
      removeEventListener("click", onClick, true);
      removeEventListener("popstate", onBack);
      hands.forEach((name) => removeEventListener(name, stop));
    };
  }, []);
  return null;
}
