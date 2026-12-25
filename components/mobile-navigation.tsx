"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Disc3, Ellipsis, House, Mic2, Moon, Music, Settings, Sun, UserPlus } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type Item = { title: string; icon: LucideIcon; href: string };

const tabs: Item[] = [
  { title: "Overview", icon: House, href: "/dashboard" },
  { title: "Artists", icon: Mic2, href: "/dashboard/artists" },
  { title: "Songs", icon: Music, href: "/dashboard/tracks" },
  { title: "Albums", icon: Disc3, href: "/dashboard/albums" },
];

const more: Item[] = [
  { title: "Friends", icon: UserPlus, href: "/dashboard/friends" },
  { title: "Settings", icon: Settings, href: "/profile" },
];

const matches = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + "/");

const TAB =
  "press press-tab relative z-10 flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-[min(0.6875rem,3.4vw)] font-medium";

const MENU_ITEM = "press flex min-h-12 w-full items-center gap-3 rounded-xl px-3 font-medium active:bg-page/60";

/** Apple's tabBarMinimizeBehavior(.onScrollDown): true while scrolling down, false the moment the user scrolls up or reaches the top.
 *  Listens in the capture phase so it works for the app's <main> scroller, not just the window. */
function useScrollingDown() {
  const [down, setDown] = useState(false);
  useEffect(() => {
    let last = 0;
    const onScroll = (e: Event) => {
      const el = e.target instanceof Element ? e.target : document.scrollingElement;
      const y = el?.scrollTop ?? 0;
      if (y <= 0 || y < last - 4) setDown(false);
      else if (y > last + 4 && y > 80) setDown(true);
      last = y;
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", onScroll, { capture: true });
  }, []);
  return down;
}

function Glyph({ icon: Icon, active }: { icon: LucideIcon; active: boolean }) {
  return (
    <Icon
      size={24}
      strokeWidth={active ? 2 : 1.8}
      fill={active ? "currentColor" : "none"}
      fillOpacity={0.18}
      className="h-6 w-6"
    />
  );
}

/** Floating glass tab bar. The end of a band hangs in from its top edge, over the page you are on. */
export function MobileNavigation({ className }: { className?: string }) {
  const pathname = usePathname();
  const minimized = useScrollingDown();
  const label = (text: string) => (
    <span
      className={cn(
        "overflow-hidden transition-[max-height,opacity] duration-200 motion-reduce:transition-none",
        minimized ? "max-h-0 opacity-0" : "max-h-4 opacity-100",
      )}
    >
      {text}
    </span>
  );
  // Distance from the viewport bottom to the top of the bar, measured when the menu opens. null = closed.
  const [menuBottom, setMenuBottom] = useState<number | null>(null);
  const open = menuBottom !== null;
  const toggleMenu = () => {
    if (open) return setMenuBottom(null);
    const nav = document.getElementById("bottom-nav");
    setMenuBottom(nav ? window.innerHeight - nav.getBoundingClientRect().top + 8 : 92);
  };

  const n = tabs.length + 1;
  const moreActive = more.some((t) => matches(pathname, t.href));
  // Longest matching href wins so /dashboard/artists doesn't light up Overview.
  const active = moreActive
    ? n - 1
    : tabs.reduce((best, t, i) => {
        return matches(pathname, t.href) && (best < 0 || t.href.length > tabs[best].href.length) ? i : best;
      }, -1);

  return (
    <>
      <nav
        aria-label="Primary"
        className={cn("pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]", className)}
      >
        <div
          id="bottom-nav"
          className="glass pointer-events-auto relative mx-auto flex max-w-md items-stretch overflow-hidden rounded-[1.375rem] px-1.5 py-1"
        >
          {active >= 0 && (
            <span aria-hidden className="tab-mark" style={{ width: `calc((100% - 0.75rem) / ${n})`, transform: `translateX(${active * 100}%)` }} />
          )}
          {tabs.map((t, i) => {
            const isActive = i === active;
            return (
              <Link
                key={t.href}
                href={t.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(TAB, isActive ? "text-foreground" : "text-muted-foreground")}
              >
                <Glyph icon={t.icon} active={isActive} />
                {label(t.title)}
              </Link>
            );
          })}
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={toggleMenu}
            className={cn(TAB, moreActive || open ? "text-foreground" : "text-muted-foreground")}
          >
            <Glyph icon={Ellipsis} active={moreActive} />
            {label("More")}
          </button>
        </div>
      </nav>
      {open && <MorePopover bottom={menuBottom} onClose={() => setMenuBottom(null)} pathname={pathname} />}
    </>
  );
}

/** Glass menu rising from the "More" tab. Portalled to body so it blurs page content, not the bar. */
function MorePopover({ bottom, onClose, pathname }: { bottom: number; onClose: () => void; pathname: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const menu = useRef<HTMLDivElement>(null);
  const dark = resolvedTheme === "dark";
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    menu.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true });
    return () => opener?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-50 md:hidden">
      <div className="absolute inset-0" onClick={onClose} />
      <div className="absolute inset-x-4 mx-auto flex max-w-md justify-end" style={{ bottom }}>
        <div ref={menu} role="menu" aria-label="More" className="glass animate-pop-up w-60 origin-bottom-right rounded-[1.375rem] p-2">
          {more.map((t) => {
            const isActive = matches(pathname, t.href);
            return (
              <Link
                key={t.href}
                href={t.href}
                role="menuitem"
                onClick={onClose}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  MENU_ITEM,
                  isActive && "underline decoration-primary decoration-4 underline-offset-4",
                )}
              >
                <Glyph icon={t.icon} active={isActive} />
                {t.title}
              </Link>
            );
          })}
          <button type="button" role="menuitem" className={MENU_ITEM} onClick={() => setTheme(dark ? "light" : "dark")}>
            <Glyph icon={dark ? Sun : Moon} active={false} />
            {dark ? "Light mode" : "Dark mode"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
