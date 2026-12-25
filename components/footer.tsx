import Link from "next/link";
import { Mark } from "@/components/mark";
import { ThemeSwitch } from "@/components/theme-switch";
import { APP_NAME } from "@/lib/constants";
import { CookieConsent } from "@/components/ui/cookies";

export function Footer() {
  return (
    <footer className="grid gap-6 px-(--gutter) pt-16 pb-[calc(2rem+env(safe-area-inset-bottom,0px))]">
      <CookieConsent />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <nav aria-label="Footer" className="-mx-2.5 flex flex-wrap">
          <Link href="/privacy" className="nav-link">Privacy</Link>
          <Link href="/terms" className="nav-link">Terms</Link>
          <a href="https://github.com/Berkay2002/statsforspotify" className="nav-link">Source code</a>
          <ThemeSwitch />
        </nav>
        <p className="text-muted-foreground">Not affiliated with, endorsed by or sponsored by Spotify AB.</p>
      </div>
    </footer>
  );
}
