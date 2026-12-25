"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";

const parts = [{ href: "/#artists", label: "Your artists" }, { href: "/#friends", label: "Friends" }];
const pages = [{ href: "/privacy", label: "Privacy" }, { href: "/terms", label: "Terms" }];

/** In the public bar on a computer: the parts of the start page. */
export function PublicLinks() {
  return (
    <nav aria-label="Primary" className="hidden md:flex">
      {parts.map(({ href, label }) => <Link key={href} href={href} className="nav-link">{label}</Link>)}
    </nav>
  );
}

/** The same on a phone, with the pages that a computer has in the footer. The browser opens it and closes it, by a tap outside or Escape. */
export function PublicMenu() {
  const pathname = usePathname(), menu = useRef<HTMLElement>(null);
  return (
    <div className="public-menu md:hidden">
      <button type="button" className="nav-link" popoverTarget="public-menu">Menu</button>
      <nav ref={menu} id="public-menu" popover="auto" aria-label="Menu" className="menu" onClick={() => menu.current?.hidePopover()}>
        {[...parts, ...pages].map(({ href, label }) => <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className="menu-item">{label}</Link>)}
      </nav>
    </div>
  );
}
