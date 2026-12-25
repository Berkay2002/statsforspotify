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
