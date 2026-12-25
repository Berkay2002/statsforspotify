"use client";

import Link, { useLinkStatus } from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { widthOf } from "@/lib/stats/bands";

export interface TabLink { href: string; title: string; spoken?: string; current: boolean; /** There is nothing to see there: it can be read, but not pressed. */ none?: string }

/** The choice waits quietly for the new page instead of emptying this one. */
function Pending({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  return <span data-pending={pending || undefined} className="tab-label">{children}</span>;
}

/** A row of links that look like one choice. A thick line marks the current one. */
export function TabLinks({ label, tabs }: { label: string; tabs: TabLink[] }) {
  return (
    <nav aria-label={label} className="tabs">
      {tabs.map((tab) => tab.none && !tab.current
        ? <span key={tab.title} role="link" aria-disabled="true" aria-label={`${tab.spoken ?? tab.title}, ${tab.none}`} className="tab"><s className="tab-label">{tab.title}</s></span>
        : <Link key={tab.title} href={tab.href} replace scroll={false} prefetch={false} aria-current={tab.current ? "true" : undefined} aria-label={tab.spoken} className="tab"><Pending>{tab.title}</Pending></Link>)}
    </nav>
  );
}

/** The top of a page: what the list is about and its period if it has any, then the page's news or name, then a line about it. */
export function PageHeading({ title, tabs, children }: { title: string; tabs?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-heading">
      {tabs && <div className="page-tabs">{tabs}</div>}
      <h1 style={{ "--len": widthOf(title) } as CSSProperties}>{title}</h1>
      {children && <div className="page-line">{children}</div>}
    </header>
  );
}
