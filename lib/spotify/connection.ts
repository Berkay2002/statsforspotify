import { cookies, headers } from "next/headers";
import { isPast } from "@/lib/stats/past";
import { everyPage } from "@/lib/stats/timeline";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { SpotifyAPIError } from "./errors";
import { orGiveUp, renewKey, type ConnectionStore } from "./renew";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

const KEY_COOKIE = "spotify-key";
const REFUSED = "invalid_grant"; // in last_error: Spotify refused the stored refresh token
const SIGN_IN_KEY_SECONDS = 3500; // Spotify's hour, minus the time that the sign-in took

/** Keeps the key from sign-in for its one hour, where scripts in the page cannot read it. Only works in a route handler or an action. */
export async function rememberSignInKey(key: string | null | undefined): Promise<void> {
  const jar = await cookies();
  if (!key) return void jar.delete(KEY_COOKIE);
  jar.set(KEY_COOKIE, key, {
    httpOnly: true,
    secure: (await headers()).get("x-forwarded-proto")?.startsWith("https") ?? true,
    sameSite: "lax",
    path: "/",
    maxAge: SIGN_IN_KEY_SECONDS,
  });
}

/** Signs out here and at Supabase, and forgets the Spotify key. */
export async function endSession(supabase: SupabaseServerClient): Promise<void> {
  (await cookies()).delete(KEY_COOKIE);
  await supabase.auth.signOut();
}

/** Row level security leaves only the person's own row in sight, so these need no user id. */
function connectionStore(supabase: SupabaseServerClient): ConnectionStore {
  const table = () => supabase.from("spotify_connections");
  return {
    async read() {
      const { data, error } = await table().select("refresh_token, last_error").maybeSingle();
      if (error) {
        console.error("[Spotify] Reading the connection failed:", error.code);
        throw new SpotifyAPIError("other", 0);
      }
      // Only our own mark counts: the nightly job also ends a connection when it used a token that was replaced a moment before.
      return data && data.last_error !== REFUSED ? data.refresh_token : null;
    },
    async replace(used, next) {
      const { error } = await table().update({ refresh_token: next, status: "connected", last_error: null }).eq("refresh_token", used);
      if (error) console.error("[Spotify] Saving the new refresh token failed:", error.code);
      return !error;
    },
    async revoke(used) {
      const { error } = await table().update({ status: "revoked", last_error: REFUSED }).eq("refresh_token", used);
      if (error) console.error("[Spotify] Marking the connection as ended failed:", error.code);
    },
  };
}

/**
 * The person's access key for Spotify: the one from sign-in for its first hour, then a renewed one.
 * Renewing needs SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET. Without them the person must connect again.
 * After `signal` nobody waits for a new key any longer, but it is still received and saved: the old one may no longer work.
 */
export async function getAccessToken(signal: AbortSignal, rejected?: string): Promise<string> {
  const supabase = await createClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new SpotifyAPIError("reconnect", 401);

  // Sessions from before the cookie existed still carry the key themselves.
  const key = (await cookies()).get(KEY_COOKIE)?.value ?? session.provider_token;
  if (key && key !== rejected) return key;

  const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret } = process.env;
  if (!id || !secret) throw new SpotifyAPIError("reconnect", 401);
  const renewing = renewKey(connectionStore(supabase), { id, secret }, rejected);
  after(renewing.catch(() => {})); // the server stays awake for it when the page has long been sent
  return (await orGiveUp(renewing, signal)).value;
}

type Outcome = { error: { code: string } | null };

/** Deletes our key to the person's Spotify account, so that nothing can be collected any more. Fine to repeat. */
export async function removeConnection(supabase: SupabaseServerClient, userId: string): Promise<Outcome> {
  const { error } = await supabase.from("spotify_connections").delete().eq("user_id", userId);
  if (error) return { error };
  // A row that the database's rules keep out of reach stays where it is, without an error.
  return { error: (await isDisconnected(supabase, userId)) ? null : { code: "the row is still there" } };
}

export async function isDisconnected(supabase: SupabaseServerClient, userId: string): Promise<boolean> {
  const { data, error } = await supabase.from("spotify_connections").select("user_id").eq("user_id", userId).maybeSingle();
  return !error && data === null;
}

const LISTS_PER_BATCH = 50; // the database stops a command after 8 seconds, and this many take one or two
const TIME_PER_REQUEST_MS = 5_000;

/**
 * Deletes saved lists for a few seconds. A long history takes longer than one request may, so call it again until it
 * says done. Rankings go with their snapshot.
 */
export async function deleteSavedLists(supabase: SupabaseServerClient, userId: string): Promise<Outcome & { done: boolean }> {
  const stopAt = Date.now() + TIME_PER_REQUEST_MS;
  let deleted = 0;
  do {
    const { data, error } = await supabase.from("snapshots").select("id").eq("user_id", userId).limit(LISTS_PER_BATCH);
    if (error) return { error, done: false };
    if (data.length === 0) {
      const hours = await supabase.from("artist_listening_stats").delete().eq("user_id", userId);
      return { error: hours.error, done: !hours.error };
    }
    const removed = await supabase.from("snapshots").delete({ count: "exact" }).in("id", data.map(({ id }) => id));
    if (removed.error) return { error: removed.error, done: false };
    deleted += removed.count ?? 0; // 0 when another request, from before a reload, took the same ones
  } while (Date.now() < stopAt);
  // Without this the page would ask for ever if the database let nothing be deleted.
  return { error: deleted > 0 ? null : { code: "no list was deleted" }, done: false };
}

/** The same for the lists from the person's own file. Those that Spotify ranked stay. */
export async function deletePastLists(supabase: SupabaseServerClient, userId: string): Promise<Outcome & { done: boolean }> {
  const stopAt = Date.now() + TIME_PER_REQUEST_MS;
  try {
    const all = await everyPage((from, to) => supabase.from("snapshots").select("id, created_at").eq("user_id", userId).order("created_at").order("id").range(from, to));
    const past = all.filter(({ created_at }) => isPast(created_at)).map(({ id }) => id);
    while (past.length && Date.now() < stopAt) {
      const { error } = await supabase.from("snapshots").delete().eq("user_id", userId).in("id", past.splice(0, LISTS_PER_BATCH));
      if (error) return { error, done: false };
    }
    return { error: null, done: !past.length };
  } catch (error) {
    return { error: { code: (error as { code?: string }).code ?? "unread" }, done: false };
  }
}
