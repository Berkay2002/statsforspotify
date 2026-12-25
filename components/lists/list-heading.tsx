import "./lists.css";
import type { CSSProperties, ReactNode } from "react";
import { TabLinks } from "@/components/page-heading";
import { PERIODS } from "@/lib/spotify/time-range";
import type { TimeRange } from "@/lib/spotify/types";
import { widthOf } from "@/lib/stats/bands";

/** The name of a list page, very large, with its period beside it on a computer and below it on a phone. */
export function ListHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="list-heading">
      <h1 style={{ "--len": widthOf(title) } as CSSProperties}>{title}</h1>
      {children && <div className="list-tabs">{children}</div>}
    </header>
  );
}

/** The room of the tabs while the page loads, so that nothing moves when they come. */
export function TabsRoom() {
  return <div className="tabs invisible" aria-hidden>{PERIODS.map(({ value, short }) => <span key={value} className="tab">{short}</span>)}</div>;
}

/** For a page whose address only has the period. */
export function PeriodTabs({ path, range }: { path: string; range: TimeRange }) {
  return <TabLinks label="Period" tabs={PERIODS.map(({ value, short, long }) => ({ href: `${path}?time_range=${value}`, title: short, spoken: long, current: value === range }))} />;
}
