import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { Toaster } from "@/components/ui/toast";
import { getCurrentUser } from "@/lib/spotify/api";
import { MobileNavigation } from "@/components/mobile-navigation";
import { TopNavigation } from "@/components/top-navigation";
import { FloatingPlayer } from "@/components/ui/floating-player";
import { InstallPrompt } from "@/components/install-prompt";
import { APP_NAME } from "@/lib/constants";
import { ConnectionNotice } from "@/components/connection-notice";
import { Dock } from "@/components/dock";
import { KeepPlace } from "@/components/keep-place";
import { SpotifyPlayerProvider } from "@/lib/spotify/player-context";
import { reconnectBefore } from "@/lib/spotify/connection-end";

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

  // Nothing here waits for Spotify: the frame stands while it is asked, and also when it does not answer. The dashboard's own layout asks for a new connection.
  const spotify = getCurrentUser().then(({ display_name, images }) => ({ name: display_name, avatarUrl: images?.[0]?.url }), (error: unknown) => {
    console.error("[Protected Layout] Failed to fetch Spotify profile:", error);
    return null;
  });

  const [{ data: connection }, { data: firstList }] = await Promise.all([
    supabase.from("spotify_connections").select("connected_at").eq("user_id", user.id).maybeSingle(),
    supabase.from("snapshots").select("created_at").eq("user_id", user.id).order("created_at").limit(1),
  ]);
  // In the first week the same one is nearly always on top, so a loading list promises no "Your number ones" (lists.css)
  const isNew = firstList && !(Date.parse(firstList[0]?.created_at ?? "") < new Date().getTime() - 7 * 86_400_000);
  const connectedAt = connection?.connected_at;
  const connectionEnds = connectedAt ? reconnectBefore(connectedAt) : null;

  const userInfo = {
    name: user.user_metadata?.full_name || user.user_metadata?.name || "User",
    email: user.email || "",
    spotify,
  };

  return (
    <SpotifyPlayerProvider>
    <div className="frame">
      <KeepPlace />
      <a href="#main" className="cut skip">Skip to the content</a>
      <TopNavigation user={userInfo} />
      <main id="main" tabIndex={-1}>
        {/* Room for the floating tab bar on phones */}
        <div className="page" data-new={isNew || undefined}>
          <noscript><p className="needs-script">{APP_NAME} needs JavaScript here. Turn it on and reload the page.</p></noscript>
          {children}
        </div>
      </main>
      <Dock>
        {connectionEnds && connectionEnds > new Date() && <ConnectionNotice ends={connectionEnds.toISOString()} />}
        <InstallPrompt />
        <FloatingPlayer />
        <MobileNavigation className="md:hidden" />
      </Dock>
      <Toaster />
    </div>
    </SpotifyPlayerProvider>
  );
}
