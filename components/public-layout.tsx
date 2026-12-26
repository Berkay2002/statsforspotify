import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Footer } from "@/components/footer";
import { Mark } from "@/components/mark";
import { PublicLinks, PublicMenu } from "@/components/public-links";
import { ThemeSwitch } from "@/components/theme-switch";
import { APP_NAME } from "@/lib/constants";

interface PublicLayoutProps {
  children: React.ReactNode;
  /** The start page, where the bar leads to its parts. Every other page has the way home there. */
  start?: boolean;
  /** A page that itself has the way home needs no second one in the bar. */
  home?: boolean;
}

export const CONNECT = "/auth/callback?action=login";

export function PublicLayout({ children, start = false, home = true }: PublicLayoutProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="cut skip">Skip to the content</a>
      <header className="top-bar sticky top-0 z-40">
        <Link href="/" className="brand"><Mark /><span>{APP_NAME}</span></Link>
        <div className="flex items-stretch">
          {start ? <PublicLinks /> : home && <Link href="/" className="nav-link gap-2"><ArrowLeft className="size-5" aria-hidden /> Home</Link>}
          <ThemeSwitch />
          {start && <PublicMenu />}
        </div>
      </header>
      <main id="main" className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
