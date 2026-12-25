import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { Toaster } from "@/components/ui/toast";
import { getCurrentUser } from "@/lib/spotify/api";
import { ErrorBoundary } from "@/components/error-boundary";
import { MobileNavigation } from "@/components/mobile-navigation";
import { TopNavigation } from "@/components/top-navigation";
import { FloatingPlayer } from "@/components/ui/floating-player";
import { InstallPrompt } from "@/components/install-prompt";

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  // Fetch Spotify profile with avatar and handle auth errors
  let spotifyProfile;
  
  try {
    spotifyProfile = await getCurrentUser();
  } catch (error) {
    // The layout still renders, without the name and picture from Spotify. The dashboard's own layout asks for a new connection.
    console.error("[Protected Layout] Failed to fetch Spotify profile:", error);
  }

  const userInfo = {
    name: spotifyProfile?.display_name || user.user_metadata?.full_name || user.user_metadata?.name || "User",
    email: user.email || "",
    avatarUrl: spotifyProfile?.images?.[0]?.url,
  };

  return (
    <ErrorBoundary>
        <div className="flex h-dvh flex-col overflow-hidden">
          <a href="#main" className="cut skip">Skip to the content</a>
          <TopNavigation user={userInfo} />
          <main id="main" tabIndex={-1} className="outline-none min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
            {/* Room for the floating tab bar on phones */}
            <div className="page">{children}</div>
          </main>
          <MobileNavigation className="md:hidden" />
          <InstallPrompt />
          <FloatingPlayer />
          <Toaster />
        </div>
    </ErrorBoundary>
  );
}
