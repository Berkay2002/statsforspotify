"use client";

import { ChevronDown } from "lucide-react";
import { useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";

/**
 * The window that a wide band picture is seen through. It scrolls sideways by itself, starting at today; the buttons do the same.
 * One name can be followed: its band keeps its ink, the others go back to unprinted, and its `story` is told.
 */
export function Reel({ label, everyone, names, children, slots }: { label: string; everyone: string; names: { id: string; name: string; story: string }[]; children: ReactNode; slots?: ReactNode }) {
  const view = useRef<HTMLDivElement>(null);
  const [end, setEnd] = useState<"today" | "first" | null>("today");
  const [followed, setFollowed] = useState("");
  const ready = useSyncExternalStore(() => () => {}, () => true, () => false);
  const step = (direction: 1 | -1) => {
    const column = view.current?.querySelector(".col");
    if (column) view.current!.scrollBy({ left: direction * column.getBoundingClientRect().width, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  };
  const press = (event: MouseEvent) => {
    const target = event.target as Element, id = target.closest("a") ? null : target.closest("[data-band]")?.getAttribute("data-band");
    if (id) setFollowed(id === followed ? "" : id);
  };
  return (
    <div className="band-stage" data-following={followed ? "" : undefined}>
      {followed && <style>{`[data-following] [data-band="${CSS.escape(followed)}"]{--follow:var(--ink);color:var(--on-ink)}`}</style>}
      <div
        ref={view} className="reel-view" role="region" aria-label={label} tabIndex={0} onClick={press}
        onScroll={(event) => {
          // The row is laid out from the right, so today is 0 and older dates are negative.
          const { scrollLeft, scrollWidth, clientWidth } = event.currentTarget;
          setEnd(scrollLeft > -8 ? "today" : -scrollLeft > scrollWidth - clientWidth - 8 ? "first" : null);
        }}
      >
        {children}
      </div>
      {slots}
      <div className="reel-tools">
        {ready && (
          <>
            <label className="cut follow">
              <span>Follow</span>
              <select value={followed} onChange={(event) => setFollowed(event.target.value)}>
                <option value="">{everyone}</option>
                {names.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
              <ChevronDown aria-hidden />
            </label>
            <span className="reel-buttons">
              <button type="button" className="cut" onClick={() => step(-1)} disabled={end === "first"}>Earlier</button>
              <button type="button" className="cut" onClick={() => step(1)} disabled={end === "today"}>Later</button>
            </span>
          </>
        )}
      </div>
      <p className="reel-story" role="status">{names.find(({ id }) => id === followed)?.story}</p>
    </div>
  );
}
