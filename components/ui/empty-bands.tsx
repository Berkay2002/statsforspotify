import type { ReactNode } from "react";

/** Lanes that nobody is printed on yet, with what belongs there and the way to get it. */
export function EmptyBands({ children, action }: { children?: ReactNode; action?: ReactNode }) {
  return <div className="empty-bands">{children && <p>{children}</p>}<div>{action}</div><span /><span /><span /></div>;
}

/** The same lanes while a page is being fetched. They stand still: nothing pretends to be content. */
export function LoadingBands({ lanes = 10 }: { lanes?: number }) {
  return <div role="status" aria-label="Loading" aria-busy="true" className="empty-bands loading-bands">{Array.from({ length: lanes }, (_, i) => <span key={i} />)}</div>;
}

/** Beside what stands there while a page is being fetched: without JavaScript the page itself can never take that place. */
export function NeedsJavaScript() {
  return <noscript><style>{"[aria-busy=true]{display:none}"}</style><p className="page-note">This page needs JavaScript. <a href="/dashboard" className="text-link">Your overview</a> opens without it.</p></noscript>;
}
