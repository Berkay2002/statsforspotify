"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LinkPending } from "@/components/link-pending";
import { Mark } from "@/components/mark";
import { UserMenu, type UserInfo } from "@/components/user-menu";
import { APP_NAME } from "@/lib/constants";

const routes = [
  { title: "Overview", href: "/dashboard" },
  { title: "Artists", href: "/dashboard/artists" },
  { title: "Songs", href: "/dashboard/tracks" },
  { title: "Albums", href: "/dashboard/albums" },
  { title: "Genres", href: "/dashboard/genres" },
  { title: "Friends", href: "/dashboard/friends" },
];

/** The bar at the top, a strip of its own above everything that scrolls. The pages are in it on a computer, and in MobileNavigation on a phone. */
export function TopNavigation({ user }: { user: UserInfo }) {
  const pathname = usePathname();
  const current = routes.findLast((route) => pathname === route.href || pathname.startsWith(`${route.href}/`));
  return (
    <header className="top-bar">
      <Link href="/dashboard" className="brand"><Mark /><span>{APP_NAME}</span></Link>
      <nav aria-label="Primary" className="hidden flex-wrap md:flex">
        {routes.map((route) => <Link key={route.href} href={route.href} aria-current={route === current ? "page" : undefined} className="nav-link">{route.title}<LinkPending /></Link>)}
      </nav>
      <UserMenu user={user} />
    </header>
  );
}
