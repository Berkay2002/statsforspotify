import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Footer } from "@/components/footer";
import { Mark } from "@/components/mark";
import { PublicLinks, PublicMenu } from "@/components/public-links";
import { ThemeSwitch } from "@/components/theme-switch";
import { APP_NAME } from "@/lib/constants";

interface PublicLayoutProps {
  children: React.ReactNode;
  showBackButton?: boolean;
  backHref?: string;
}

export const CONNECT = "/auth/callback?action=login";

export function PublicLayout({ children, showBackButton = false, backHref = "/" }: PublicLayoutProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="cut skip">Skip to the content</a>
      <header className="top-bar sticky top-0 z-40">
        <Link href="/" className="brand"><Mark /><span>{APP_NAME}</span></Link>
        <div className="flex items-stretch">
          {showBackButton && (
            <Link href={backHref} className="nav-link gap-2">
              <ArrowLeft className="size-5" aria-hidden /> Start
            </Link>
          )}
          <PublicLinks />
          <ThemeSwitch />
          <PublicMenu />
        </div>
      </header>
      <main id="main" className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
