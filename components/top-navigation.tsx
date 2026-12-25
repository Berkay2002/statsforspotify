"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Mark } from "@/components/mark";
import { UserMenu, type UserInfo } from "@/components/user-menu";
import { cn } from "@/lib/utils";

const routes = [
  { title: "Overview", href: "/dashboard" },
  { title: "Artists", href: "/dashboard/artists" },
  { title: "Songs", href: "/dashboard/tracks" },
  { title: "Albums", href: "/dashboard/albums" },
  { title: "Genres", href: "/dashboard/genres" },
  { title: "Friends", href: "/dashboard/friends" },
];

/** The bar on a computer. Phones have MobileNavigation instead. */
export function TopNavigation({ user, className }: { user: UserInfo; className?: string }) {
  const pathname = usePathname();
  const current = routes.findLast((route) => pathname === route.href || pathname.startsWith(`${route.href}/`));
  return (
    <header className={cn("h-(--bar) shrink-0 items-stretch justify-between gap-4 px-(--gutter)", className)}>
      <Link href="/dashboard" className="press flex items-center gap-2.5 text-lg font-semibold tracking-tight">
        <Mark className="size-7" />
        <span className="hidden lg:inline">Stats for Spotify</span><span className="sr-only lg:hidden">Stats for Spotify</span>
      </Link>
      <nav aria-label="Primary" className="flex">
        {routes.map((route) => (
          <Link key={route.href} href={route.href} aria-current={route === current ? "page" : undefined} className="nav-link lg:px-4">{route.title}</Link>
        ))}
      </nav>
      <UserMenu user={user} />
    </header>
  );
}
