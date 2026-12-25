"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AudioLines, Disc3, Ellipsis, House, Mic2, Moon, Music, Settings, Sun, UserPlus } from "lucide-react";
import type { LucideIcon } from "lucide-react";

type Item = { title: string; icon: LucideIcon; href: string };

const tabs: Item[] = [
  { title: "Overview", icon: House, href: "/dashboard" },
  { title: "Artists", icon: Mic2, href: "/dashboard/artists" },
  { title: "Songs", icon: Music, href: "/dashboard/tracks" },
  { title: "Albums", icon: Disc3, href: "/dashboard/albums" },
];

const more: Item[] = [
  { title: "Genres", icon: AudioLines, href: "/dashboard/genres" },
  { title: "Friends", icon: UserPlus, href: "/dashboard/friends" },
  { title: "Settings", icon: Settings, href: "/profile" },
];

const matches = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + "/");

/** The labels give way while the page is moving and are back as soon as it stops. */
function useScrolling() {
  const [scrolling, setScrolling] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const onScroll = () => {
      setScrolling(true);
      clearTimeout(timer);
      timer = setTimeout(() => setScrolling(false), 250);
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true }); // <main> scrolls, not the window
    return () => { clearTimeout(timer); document.removeEventListener("scroll", onScroll, { capture: true }); };
  }, []);
  return scrolling;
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

/** The floating bar on a phone. The end of a band hangs in from its top edge, over the page you are on. */
export function MobileNavigation({ className }: { className?: string }) {
  const pathname = usePathname();
  const scrolling = useScrolling();
  // From the bottom of the screen to the top of the bar, or of the player on it: nothing may lie over its cover. Measured when the menu opens. null = closed.
  const [menuBottom, setMenuBottom] = useState<number | null>(null);
  const open = menuBottom !== null;
  const toggleMenu = () => {
    if (open) return setMenuBottom(null);
    const below = document.querySelector(".dock .player-place") ?? document.getElementById("bottom-nav");
    setMenuBottom(below ? Math.min(window.innerHeight - below.getBoundingClientRect().top + 8, window.innerHeight - 240) : 92); // 240: a player with all its names may leave no room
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
      <nav aria-label="Primary" className={className}>
        <div id="bottom-nav" className="floating-bar" data-scrolling={scrolling || undefined}>
          {active >= 0 && <span aria-hidden className="tab-mark" style={{ width: `${100 / n}%`, transform: `translateX(${active * 100}%)` }} />}
          {tabs.map((t, i) => (
            <Link key={t.href} href={t.href} aria-current={i === active ? "page" : undefined} className="floating-tab">
              <Glyph icon={t.icon} active={i === active} /><span>{t.title}</span>
            </Link>
          ))}
          <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={toggleMenu} className="floating-tab" data-current={moreActive || undefined}>
            <Glyph icon={Ellipsis} active={moreActive} /><span>More</span>
          </button>
        </div>
      </nav>
      {open && <MorePopover bottom={menuBottom} onClose={() => setMenuBottom(null)} pathname={pathname} />}
    </>
  );
}

/** The rest of the pages, just above the "More" tab. */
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
        <div ref={menu} role="menu" aria-label="More" className="menu menu-up overflow-y-auto" style={{ maxHeight: `calc(100dvh - ${bottom}px - 0.5rem)` }}>
          {more.map((t) => {
            const isActive = matches(pathname, t.href);
            return (
              <Link
                key={t.href}
                href={t.href}
                role="menuitem"
                onClick={onClose}
                aria-current={isActive ? "page" : undefined}
                className="menu-item"
              >
                <Glyph icon={t.icon} active={isActive} />
                {t.title}
              </Link>
            );
          })}
          <button type="button" role="menuitem" className="menu-item" onClick={() => setTheme(dark ? "light" : "dark")}>
            <Glyph icon={dark ? Sun : Moon} active={false} />
            {dark ? "Light mode" : "Dark mode"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
