"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AudioLines, Disc3, Ellipsis, House, Mic2, Moon, Music, Settings, Sun, UserPlus } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { LinkPending } from "@/components/link-pending";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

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
    const onScroll = (event: Event) => {
      if (!(event.target instanceof Element && event.target.closest("main"))) return; // the player can scroll inside itself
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
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";

  const n = tabs.length + 1;
  const moreActive = more.some((t) => matches(pathname, t.href));
  // Longest matching href wins so /dashboard/artists doesn't light up Overview.
  const active = moreActive
    ? n - 1
    : tabs.reduce((best, t, i) => {
        return matches(pathname, t.href) && (best < 0 || t.href.length > tabs[best].href.length) ? i : best;
      }, -1);

  return (
    <nav aria-label="Primary" className={className}>
      <div id="bottom-nav" className="floating-bar" data-scrolling={scrolling || undefined}>
        {active >= 0 && <span aria-hidden className="tab-mark" style={{ width: `${100 / n}%`, transform: `translateX(${active * 100}%)` }} />}
        {tabs.map((t, i) => (
          <Link key={t.href} href={t.href} aria-current={i === active ? "page" : undefined} className="floating-tab">
            <Glyph icon={t.icon} active={i === active} /><span>{t.title}</span><LinkPending />
          </Link>
        ))}
        <DropdownMenu>
          <DropdownMenuTrigger className="floating-tab" data-current={moreActive || undefined}><Glyph icon={Ellipsis} active={moreActive} /><span>More</span></DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="end" sideOffset={12} className="menu-up">
            {more.map((t) => (
              <DropdownMenuItem key={t.href} asChild>
                <Link href={t.href} aria-current={matches(pathname, t.href) ? "page" : undefined}><Glyph icon={t.icon} active={matches(pathname, t.href)} />{t.title}</Link>
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem onSelect={(event) => { event.preventDefault(); setTheme(dark ? "light" : "dark"); }}>
              <Glyph icon={dark ? Sun : Moon} active={false} />{dark ? "Light mode" : "Dark mode"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </nav>
  );
}
