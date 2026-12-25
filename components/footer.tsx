import Link from "next/link";
import { APP_NAME } from "@/lib/constants";

export function Footer() {
  return (
    <footer className="flex flex-wrap items-center gap-x-6 gap-y-2 px-(--gutter) pt-12 pb-[calc(2rem+env(safe-area-inset-bottom,0px))]">
      <nav aria-label="Footer" className="-mx-2 flex flex-wrap lg:-mx-4">
        <Link href="/privacy" className="nav-link">Privacy</Link>
        <Link href="/terms" className="nav-link">Terms</Link>
        <a href="https://github.com/Berkay2002/statsforspotify" className="nav-link">Source code</a>
      </nav>
      <p className="text-muted-foreground">{APP_NAME} is not affiliated with, endorsed by or sponsored by Spotify AB.</p>
    </footer>
  );
}
