import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/spotify/api";
import { SpotifyAPIError } from "@/lib/spotify/errors";

// Not in the layout above: the profile must stay open without Spotify, because that is where a person deletes their data.
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const problem = await getCurrentUser().then(() => null, (error) => error instanceof SpotifyAPIError ? error.problem : null);
  if (problem === "reconnect") redirect("/?error=session_ended");

  return children;
}
