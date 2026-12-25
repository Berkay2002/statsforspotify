"use client";

import type { ReactNode } from "react";

/** Tells the page how much room the notices and the player take above the floating bar, or at the bottom of a computer's screen: --player. */
function takeRoom(dock: HTMLElement | null) {
  if (!dock) return;
  const page = document.documentElement;
  const measure = () => {
    const parts = ([...dock.children] as HTMLElement[]).filter((part) => part.offsetHeight), bar = parts.find((part) => part.querySelector("#bottom-nav")), player = parts.find((part) => part.matches(".player-place"));
    // Beside the bar, the player takes no room of its own. A computer's notices hang above the dock, so theirs is a negative place
    const above = (bar ? bar.offsetTop : dock.offsetHeight) - Math.min(...parts.map((part) => part.offsetTop));
    page.style.setProperty("--player", `${parts.length ? Math.max(0, Math.round(above)) : 0}px`);
    if (!player) return;
    page.style.setProperty("--player-room", `${window.innerHeight - (dock.offsetHeight - player.offsetTop - player.offsetHeight)}px`); // on a phone: from the top of the screen to its foot
    if (player.contains(document.activeElement)) document.activeElement!.scrollIntoView({ block: "nearest" }); // with less room the button in use may have gone out of sight
  };
  const sizes = new ResizeObserver(measure);
  const watch = () => { sizes.disconnect(); for (const part of dock.children) sizes.observe(part); measure(); };
  const parts = new MutationObserver(watch);
  parts.observe(dock, { childList: true });
  watch();
  window.addEventListener("resize", measure);
  return () => {
    parts.disconnect();
    sizes.disconnect();
    window.removeEventListener("resize", measure);
    page.style.removeProperty("--player");
    page.style.removeProperty("--player-room");
  };
}

/** Holds everything that floats, in one pile, so that nothing in it covers anything else in it. */
export function Dock({ children }: { children: ReactNode }) {
  return <div ref={takeRoom} className="dock">{children}</div>;
}
