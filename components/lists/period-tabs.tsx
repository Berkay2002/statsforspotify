import { TabLinks } from "@/components/page-heading";
import { PERIODS } from "@/lib/spotify/time-range";
import type { TimeRange } from "@/lib/spotify/types";

/** The room of the tabs while the page loads, so that nothing moves when they come. */
export function TabsRoom({ titles = PERIODS.map(({ short }) => short) }: { titles?: string[] }) {
  return <div className="tabs invisible" aria-hidden>{titles.map((title) => <span key={title} className="tab">{title}</span>)}</div>;
}

/** For a page whose address only has the period. */
export function PeriodTabs({ path, range }: { path: string; range: TimeRange }) {
  return <TabLinks label="Period" tabs={PERIODS.map(({ value, short, long }) => ({ href: `${path}?time_range=${value}`, title: short, spoken: long, current: value === range }))} />;
}
