import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/spotify/api";
import { SpotifyAPIError } from "@/lib/spotify/errors";

// Not in the layout above: the profile must stay open without Spotify, because that is where a person deletes their data.
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Beside the page, so that the page does not wait for Spotify
  return <><Suspense><Connection /></Suspense>{children}</>;
}

/** Shows nothing, and leads to the start page when Spotify must be connected again. */
async function Connection() {
  const problem = await getCurrentUser().then(() => null, (error) => error instanceof SpotifyAPIError ? error.problem : null);
  if (problem === "reconnect") redirect("/?error=session_ended");
  return null;
}
