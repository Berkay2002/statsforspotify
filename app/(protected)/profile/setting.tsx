import type { ReactNode } from "react";

/** One line: what it is about, and its answers or what you can do. */
export function Setting({ id, title, className = "", children }: { id: string; title: ReactNode; className?: string; children: ReactNode }) {
  return <section aria-labelledby={id} className={`setting ${className}`}><h2 id={id}>{title}</h2>{children}</section>;
}
