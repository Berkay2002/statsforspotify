"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StickyBar } from "@/components/ui/sticky-bar";
import type { TimeRange } from "@/lib/spotify/types";
import type { ReactNode } from "react";

const ranges: { value: TimeRange; label: string }[] = [
  { value: "short_term", label: "4 weeks" },
  { value: "medium_term", label: "6 months" },
  { value: "long_term", label: "Year" },
];

/** The three periods. Must sit inside a <Tabs>. */
export function TimeRangeTabsList({ className }: { className?: string }) {
  return <TabsList aria-label="Period" className={className}>{ranges.map((r) => <TabsTrigger key={r.value} value={r.value} aria-controls={undefined}>{r.label}</TabsTrigger>)}</TabsList>;
}

interface TimeRangeTabsProps {
  value: TimeRange;
  onValueChange: (value: TimeRange) => void;
  className?: string;
  /** Page title block shown at the left of the bar. */
  leading?: ReactNode;
  rightContent?: ReactNode;
  /** Float the bar at the top of the scroller. Off when a parent already provides a sticky bar. */
  sticky?: boolean;
  children: ReactNode;
}

export function TimeRangeTabs({
  value,
  onValueChange,
  className,
  leading,
  rightContent,
  sticky = true,
  children,
}: TimeRangeTabsProps) {
  // Toolbar order: secondary control first, the range picker anchored at the far right.
  const row = (
    <>
      {rightContent ? <div className="shrink-0">{rightContent}</div> : null}
      <TimeRangeTabsList />
    </>
  );
  return (
    <Tabs value={value} onValueChange={(v) => onValueChange(v as TimeRange)} className={className}>
      {sticky ? (
        <StickyBar leading={leading}>{row}</StickyBar>
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-3">{row}</div>
      )}
      {children}
    </Tabs>
  );
}
