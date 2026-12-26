"use client";

import Link, { useLinkStatus } from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Cover } from "@/components/bands/cover";
import { halfOf, widthOf, wordOf } from "@/lib/stats/bands";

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
        ? <span key={tab.title} role="link" aria-disabled="true" aria-label={`${tab.spoken ?? tab.title}, ${tab.none}`} className="tab"><span className="tab-label">{tab.title}</span></span>
        : <Link key={tab.title} href={tab.href} replace scroll={false} prefetch={false} aria-current={tab.current ? "true" : undefined} aria-label={tab.spoken} className="tab"><Pending>{tab.title}</Pending></Link>)}
    </nav>
  );
}

/** A name longer than this would become small on one line of a phone, so it takes two and keeps its size. */
const ONE_LINE = 13;

/** The name of a page or a person: one size and one height on every page. Its tabs stand beside it on a computer and below it on a phone. */
export function PageHeading({ title, tabs }: { title: string; tabs?: ReactNode }) {
  const len = widthOf(title);
  return (
    <header className="page-heading">
      <h1 dir="auto" style={{ "--len": len > ONE_LINE ? halfOf(title) : len, "--word": wordOf(title) } as CSSProperties}>{title}</h1>
      {tabs && <div className="heading-tabs">{tabs}</div>}
    </header>
  );
}

/** The top of the overview: what the list is about and its period, then the news as a sentence, then a line about it. `about` is whom the news is about when no picture of them stands below. */
export function NewsHeading({ title, tabs, about, children }: { title: string; tabs: ReactNode; about?: { imageUrl: string | null; href: string }; children?: ReactNode }) {
  const heading = <h1 style={{ "--len": widthOf(title), "--word": wordOf(title) } as CSSProperties}>{about ? <Link href={about.href} className="title-link">{title}</Link> : title}</h1>;
  return (
    <header className="news-heading">
      <div className="page-tabs">{tabs}</div>
      {about ? (
        <div className="page-about">
          <Link href={about.href} prefetch={false} tabIndex={-1} aria-hidden><Cover key={about.imageUrl} src={about.imageUrl} eager sizes="160px" /></Link>
          {heading}
        </div>
      ) : heading}
      {children}
    </header>
  );
}
