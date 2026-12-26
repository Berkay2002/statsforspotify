"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { focusInPlace } from "@/lib/focus";

const KEY = "rowsOpen"; // in the browser's own entry for this visit to the page

/** The last line of a list that goes on: the rest opens below it, and the keyboard goes on from its first row. Whoever goes back to the page finds it open as they left it. */
export function MoreRows({ label, children }: { label: string; children: ReactNode }) {
  const more = useRef<HTMLDetailsElement>(null), pressed = useRef(false);
  const keep = () => {
    const { open } = more.current!;
    if (!!history.state?.[KEY] !== open) history.replaceState({ ...history.state, [KEY]: open }, "");
  };
  // Before the first paint, because the browser looks for the old place in a page as long as it was
  useLayoutEffect(() => { if (history.state?.[KEY]) more.current!.open = true; }, []);
  useEffect(keep); // another period is another entry, and there it stays open
  const onToggle = () => {
    keep();
    const first = pressed.current && more.current!.open && more.current!.querySelector<HTMLElement>("li a");
    if (first) focusInPlace(first);
    pressed.current = false;
  };
  return (
    <details ref={more} className="more-rows" onToggle={onToggle}>
      <summary onClick={() => { pressed.current = true; }}><svg viewBox="0 0 24 24" aria-hidden><path d="M12 3V20M4 12.5L12 20.5L20 12.5" /></svg>{label}</summary>
      {children}
    </details>
  );
}
