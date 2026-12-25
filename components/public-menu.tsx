"use client";

import { useRef } from "react";
import { Menu, X } from "lucide-react";

const links = [
  { href: "/#periods", label: "Three periods" },
  { href: "/#visit", label: "What you see" },
  { href: "/#data", label: "Your data" },
];

/** Links in the bar on a computer. On a phone a sheet that opens without JavaScript too (the popover attribute). */
export function PublicMenu({ connect }: { connect: string }) {
  const sheet = useRef<HTMLElement>(null);
  return (
    <>
      <nav aria-label="Start page" className="hidden items-center md:flex">
        {links.map((link) => <a key={link.href} href={link.href} className="nav-link">{link.label}</a>)}
        <a href={connect} className="nav-link">Connect</a>
      </nav>
      <button type="button" popoverTarget="menu" className="press flex size-12 items-center justify-center md:hidden" aria-label="Menu">
        <Menu className="size-6" aria-hidden />
      </button>
      <nav ref={sheet} id="menu" popover="auto" aria-label="Menu" className="public-sheet">
        <div className="flex h-(--bar) items-center justify-end pr-1 pt-[env(safe-area-inset-top,0px)]">
          <button type="button" popoverTarget="menu" popoverTargetAction="hide" className="press flex size-12 items-center justify-center" aria-label="Close menu">
            <X className="size-6" aria-hidden />
          </button>
        </div>
        <ul className="font-poster text-5xl">
          {[...links, { href: "/privacy", label: "Privacy" }, { href: "/terms", label: "Terms" }].map((link) => (
            <li key={link.href}>
              <a href={link.href} onClick={() => sheet.current?.hidePopover()} className="flex min-h-16 items-center px-(--gutter)">{link.label}</a>
            </li>
          ))}
        </ul>
        <a href={connect} className="band-button mt-6 w-full justify-between">Connect with Spotify</a>
      </nav>
    </>
  );
}
