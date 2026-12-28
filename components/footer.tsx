import Link from "next/link";
import { APP_NAME } from "@/lib/constants";

/** Who is behind the app and how to write to them: in the footer, the privacy policy and the terms. */
export const RunBy = () => <>{APP_NAME} is run by Berkay Orhan, sole trader. Luntgatan 16, 602 19 Norrköping, Sweden. <a href="mailto:orhan@berkay.se" className="underline underline-offset-4">orhan@berkay.se</a></>;

export function Footer() {
  return (
    <footer className="flex flex-wrap items-center gap-x-6 gap-y-2 px-(--gutter) pt-12 pb-[calc(2rem+env(safe-area-inset-bottom,0px))]">
      <nav aria-label="Footer" className="-mx-2 flex flex-wrap lg:-mx-4">
        <Link href="/privacy" className="nav-link">Privacy</Link>
        <Link href="/terms" className="nav-link">Terms</Link>
        <a href="https://github.com/Berkay2002/statsforspotify" className="nav-link">Source code</a>
      </nav>
      <p className="text-muted-foreground">{APP_NAME} is not affiliated with, endorsed by or sponsored by Spotify AB.</p>
      <p className="basis-full text-muted-foreground"><RunBy /></p>
    </footer>
  );
}
