import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/spotify/api";
import { rememberSignInKey } from "@/lib/spotify/connection";
import { getProfileAvatarUpdate } from "@/lib/spotify/profile-avatar";
import { signInProblem, type SignInProblem } from "@/lib/auth/messages";
import { isFriendPage, safeNextPath } from "@/lib/auth/next-path";
import type { Session } from "@supabase/supabase-js";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** The address the visitor sees, also behind Vercel's proxy and with "next start" on http://localhost. */
function siteOrigin(request: Request): string {
  const forwardedHost = request.headers.get("x-forwarded-host");
  if (process.env.NODE_ENV === "development" || !forwardedHost) return new URL(request.url).origin;
  return `${request.headers.get("x-forwarded-proto")?.split(",")[0] || "https"}://${forwardedHost}`;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const origin = siteOrigin(request);
  const backToStart = (problem: SignInProblem) => NextResponse.redirect(`${origin}/?error=${problem}`);

  // If this is a login action, redirect to Spotify OAuth
  if (searchParams.get("action") === "login") {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "spotify",
      options: {
        redirectTo: `${origin}/auth/callback`,
        scopes: "user-read-email user-top-read user-follow-read user-follow-modify user-modify-playback-state user-read-playback-state",
      },
    });
    if (error || !data.url) {
      console.error("[Auth Callback] Sign-in could not start:", error?.message);
      return backToStart("failed");
    }
    return NextResponse.redirect(data.url);
  }

  const code = searchParams.get("code");
  if (!code) {
    const problem = signInProblem(searchParams);
    console.error("[Auth Callback] Sign-in did not work:", problem);
    return backToStart(problem);
  }

  const supabase = await createClient();
  const { data: { session }, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !session) {
    console.error("[Auth Callback] The sign-in code was not accepted:", error?.message);
    return backToStart("failed");
  }

  // Supabase puts both Spotify keys in a cookie that every script in the page can read. Keep the access key where scripts
  // cannot reach it and the refresh token in the database, then save the session once more without them.
  await rememberSignInKey(session.provider_token);
  await saveConnection(supabase, session);

  // The person is signed in by now, so nothing below may stop them.
  try {
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    });
    if (sessionError) console.error("[Auth Callback] The session still holds the Spotify keys:", sessionError.message);
    await syncProfile(supabase, session.user.id);
  } catch (syncError) {
    console.error("[Auth Callback] Failed to finish the sign-in:", syncError);
  }

  const jar = await cookies(), asked = jar.get("after-sign-in")?.value ?? null;
  if (asked) jar.delete({ name: "after-sign-in", path: "/auth/callback" });
  return NextResponse.redirect(`${origin}${safeNextPath(searchParams.get("next") ?? (asked && isFriendPage(asked) ? asked : null))}`);
}

/** The refresh token lets the nightly job collect lists, and lets us renew the access key after its first hour. */
async function saveConnection(supabase: SupabaseServerClient, session: Session) {
  if (!session.provider_refresh_token) {
    console.error("[Auth Callback] No refresh token found in session");
    return;
  }
  const { error } = await supabase.from("spotify_connections").upsert(
    {
      user_id: session.user.id,
      refresh_token: session.provider_refresh_token,
      scope_version: 2, // 2 may read and steer what plays (user-read-playback-state, user-modify-playback-state)
      status: "connected",
      connected_at: new Date().toISOString(),
      last_error: null,
    },
    { onConflict: "user_id" },
  );
  // Only the code: the details of a database error can repeat the row, with the token in it.
  if (error) console.error("[Auth Callback] Failed to store the Spotify connection:", error.code);
}

/** Updates name and picture from Spotify. The discriminator stays as it is. */
async function syncProfile(supabase: SupabaseServerClient, userId: string) {
  const { data: identities } = await supabase.auth.getUserIdentities();
  const identity = identities?.identities.find(({ provider }) => provider === "spotify")?.identity_data;
  if (!identity) return;

  const spotifyProfile = await getCurrentUser().catch(() => null);
  const avatarUrl = getProfileAvatarUpdate(spotifyProfile, identity);

  const { data: updated, error } = await supabase
    .from("user_profiles")
    .update({
      spotify_user_name: identity.sub, // the username, not the id
      display_name: identity.name || identity.full_name || "User",
      updated_at: new Date().toISOString(),
      ...(avatarUrl !== undefined && { avatar_url: avatarUrl }),
      ...(spotifyProfile && { spotify_user_id: spotifyProfile.id }),
    })
    .eq("user_id", userId)
    .select("user_id");
  // A row that the database's rules keep out of reach is left as it was, without an error.
  if (error || updated.length === 0) console.error("[Auth Callback] Failed to update user profile:", error?.code ?? "no row changed");
}
