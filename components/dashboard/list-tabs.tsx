"use client";

import Link, { useLinkStatus } from "next/link";
import type { ReactNode } from "react";

/** The choice waits quietly for the new list instead of emptying the page. */
function Pending({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  return <span data-pending={pending || undefined} className="tab-label">{children}</span>;
}

export function ListTabs({ label, tabs }: { label: string; tabs: { href: string; title: string; spoken?: string; current: boolean }[] }) {
  return (
    <nav aria-label={label} className="flex">
      {tabs.map((tab) => (
        <Link key={tab.href} href={tab.href} replace scroll={false} prefetch={false} aria-current={tab.current ? "true" : undefined} aria-label={tab.spoken} className="nav-link list-tab">
          <Pending>{tab.title}</Pending>
        </Link>
      ))}
    </nav>
  );
}
