import Link from "next/link";
import { Mark } from "@/components/mark";
import { CookieConsent } from "@/components/ui/cookies";

export function Footer() {
  return (
    <footer className="px-(--gutter) pt-12 pb-[calc(2rem+env(safe-area-inset-bottom,0px))]">
      <div className="flex flex-col gap-10 md:flex-row md:items-end md:justify-between">
        <div className="max-w-md">
          <p className="flex items-center gap-2.5 text-lg font-semibold tracking-tight"><Mark className="size-7" /> Stats for Spotify</p>
          <p className="mt-3 text-muted-foreground">An independent project. Not affiliated with, endorsed by or sponsored by Spotify AB.</p>
        </div>
        <nav aria-label="Footer" className="-mx-3 flex flex-wrap">
          <Link href="/privacy" className="nav-link">Privacy</Link>
          <Link href="/terms" className="nav-link">Terms</Link>
          <a href="https://github.com/Berkay2002/statsforspotify" className="nav-link">Source code</a>
        </nav>
      </div>
      <CookieConsent />
    </footer>
  );
}
