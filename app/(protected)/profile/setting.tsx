import type { ReactNode } from "react";

/** One line: what it is about, and its answers or what you can do. The heading takes the focus when what had it is gone. */
export function Setting({ id, title, children }: { id: string; title: ReactNode; children: ReactNode }) {
  return <section aria-labelledby={id} className="setting"><h2 id={id} tabIndex={-1}>{title}</h2>{children}</section>;
}
