import type { ReactNode } from "react";

/**
 * Bands that lie unprinted and get their ink up to a straight edge, which stands at --edge of the screen while the page scrolls past it. The way back takes it off again.
 * Two solid copies of the same drawing: the printed one covers the other, and is cut at the edge. Nothing moves and nothing fades.
 * With reduced motion, or in a browser without scroll timelines, everything is printed from the start. Only for pictures that are looked at: a band that isn't printed yet can't be pressed.
 */
export function Printed({ children }: { children: ReactNode }) {
  return (
    <div className="printed">
      <div className="printed-under" aria-hidden inert>{children}</div>
      <div className="printed-ink">{children}</div>
    </div>
  );
}
