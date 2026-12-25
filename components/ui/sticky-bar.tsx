import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The title and the controls of the pages that have not been rebuilt on PageHeading yet. It scrolls away: the top bar is what stays. */
export function StickyBar({ leading, className, children }: { leading?: ReactNode; className?: string; children: ReactNode }) {
  return <div className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-3", className)}>{leading}<div className="flex flex-wrap items-center gap-3">{children}</div></div>;
}
