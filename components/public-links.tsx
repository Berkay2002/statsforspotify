"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [{ href: "/privacy", label: "Privacy" }, { href: "/terms", label: "Terms" }];

/** In the public bar on a computer. A phone has them in the footer. */
export function PublicLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="Primary" className="hidden md:flex">
      {links.map(({ href, label }) => <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className="nav-link">{label}</Link>)}
    </nav>
  );
}
