"use client";

import type { ReactNode } from "react";

/** The last line of a list that goes on: the rest opens below it, and the keyboard goes on from its first row. */
export function MoreRows({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="more-rows" onToggle={({ currentTarget: more }) => more.open && more.querySelector<HTMLElement>("li a")?.focus()}>
      <summary><svg viewBox="0 0 24 24" aria-hidden><path d="M12 3V20M4 12.5L12 20.5L20 12.5" /></svg>{label}</summary>
      {children}
    </details>
  );
}
