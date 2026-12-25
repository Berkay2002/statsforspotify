import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { SpotifyAPIError, type SpotifyProblemBody } from "@/lib/spotify/errors";
import { isTimeRange } from "@/lib/spotify/time-range";

async function getAuthContext() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  return { user, supabase };
}

/**
 * Validates that the user is authenticated
 * @returns User object if authenticated, null otherwise
 */
export async function validateAuth() {
  const authContext = await getAuthContext();
  return authContext?.user ?? null;
}

/**
 * Gets the authenticated user and Supabase client
 * @returns Object with user and supabase client, or null if not authenticated
 */
export async function authenticateUser() {
  return getAuthContext();
}

/**
 * The answer for anything a route caught: which problem Spotify had, or a general error.
 * The text of other errors stays in the log.
 */
export function handleAPIError(error: unknown): NextResponse {
  if (error instanceof SpotifyAPIError) {
    if (error.problem !== "reconnect") console.error("[Spotify]", error.problem, error.status, error.reason ?? "");
    const body: SpotifyProblemBody = {
      error: error.message,
      problem: error.problem,
      reason: error.reason,
      retryAfterSeconds: error.retryAfterSeconds,
    };
    // Spotify's own faults are a 502 from us, so that they can be told from faults of this app.
    return NextResponse.json(body, { status: error.problem === "down" || (error.problem === "other" && error.status !== 404) ? 502 : error.status });
  }
  console.error("API Error:", error);
  return serverErrorResponse();
}

/**
 * Creates an unauthorized response
 */
export function unauthorizedResponse() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

/**
 * Creates a bad request response
 */
export function badRequestResponse(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

/**
 * Creates a not found response
 */
export function notFoundResponse(message: string) {
  return NextResponse.json({ error: message }, { status: 404 });
}

/**
 * Creates an internal server error response
 */
export function serverErrorResponse(message: string = "Internal server error") {
  return NextResponse.json({ error: message }, { status: 500 });
}

/**
 * Validates item type (artist, track, or album)
 */
export function validateItemType(type: string | null): type is "artist" | "track" | "album" {
  return type !== null && ["artist", "track", "album"].includes(type);
}

/**
 * Validates time range
 */
export function validateTimeRange(timeRange: string | null): timeRange is "short_term" | "medium_term" | "long_term" {
  return isTimeRange(timeRange);
}
