import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Footer } from "@/components/footer";
import { Mark } from "@/components/mark";
import { PublicMenu } from "@/components/public-menu";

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
      <header className="sticky top-0 z-40 flex h-(--bar) items-center justify-between bg-background pr-[calc(var(--gutter)-0.75rem)] pl-(--gutter) pt-[env(safe-area-inset-top,0px)]">
        <Link href="/" className="press flex h-12 items-center gap-2.5 text-lg font-semibold tracking-tight">
          <Mark className="size-7" />
          Stats for Spotify
        </Link>
        {showBackButton ? (
          <Link href={backHref} className="press flex h-12 items-center gap-2 px-3 font-medium">
            <ArrowLeft className="size-5" aria-hidden /> Start
          </Link>
        ) : (
          <PublicMenu connect={CONNECT} />
        )}
      </header>
      <main id="main" className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
