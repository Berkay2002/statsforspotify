import type { ReactNode } from "react";

/** Something went wrong: a band with a gap, what happened, and a way on. */
export function Notice({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div role="alert" className="notice">
      <svg viewBox="0 0 1000 60" preserveAspectRatio="none" aria-hidden><path d="M0 0H560L520 60H0ZM600 0H1000V60H560Z" /></svg>
      <div className="notice-text">{children}</div>
      {action}
    </div>
  );
}

/** Spotify did not answer, but a saved list still stands below: why, in one calm line, and in it the way to try again. `children` says from when the list is where nothing else does. */
export function CalmNotice({ problem, href, children }: { problem: string; href: string; children?: ReactNode }) {
  const [why, again = "Try again."] = problem.split(/ (?=Try again|Wait a)/);
  return <p role="alert" className="page-line">{why} {children} <a href={href} className="text-link">{again}</a></p>;
}
