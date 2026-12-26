// The ways a call to Spotify can fail. Safe to import in the browser.
export type SpotifyProblem = "reconnect" | "not_allowed" | "quota" | "slow_down" | "down" | "other";

/** What a person reads. Never show Spotify's own error text. */
export const SPOTIFY_MESSAGES: Record<SpotifyProblem, string> = {
  reconnect: "Your connection to Spotify has ended. Connect again to continue.",
  not_allowed: "Spotify refused this. The likely causes: your Spotify account is not invited to this app, the owner of the app has no Premium, or the app lacks a permission.",
  quota: "This is temporarily unavailable, because the app has used up its requests to Spotify. Try again later.",
  slow_down: "Spotify is getting too many requests right now. Wait a moment and try again.",
  down: "Spotify has problems of its own right now. Try again in a moment.",
  other: "Spotify did not answer as expected. Try again in a moment.",
};

/** For a list that could not be shown because our own database did not answer. It never reads as if nothing was saved. */
const UNREAD = "Not all of your saved lists can be read right now. Nothing is lost. Try again in a moment.";

const DIGEST = "spotify:";

export class SpotifyAPIError extends Error {
  // Next.js hides the message of a server error from the browser in production, but passes on a digest that is already set.
  readonly digest: string;

  constructor(
    readonly problem: SpotifyProblem,
    /** Spotify's own status, 0 when there was no answer. */
    readonly status: number,
    /** Spotify's machine-readable reason, such as PREMIUM_REQUIRED. */
    readonly reason: string | null = null,
    readonly retryAfterSeconds: number = 0,
  ) {
    super(SPOTIFY_MESSAGES[problem]);
    this.name = "SpotifyAPIError";
    this.digest = DIGEST + problem;
  }
}

/** The sentence for an error that reached an error page, or null when it did not come from Spotify. */
export function spotifyMessageFromDigest(digest: string | undefined): string | null {
  const problem = digest?.startsWith(DIGEST) ? digest.slice(DIGEST.length) : "";
  return Object.hasOwn(SPOTIFY_MESSAGES, problem) ? SPOTIFY_MESSAGES[problem as SpotifyProblem] : null;
}

/** The sentence for whatever kept a list from being shown. */
export const whyMissing = (error: unknown) => (error instanceof SpotifyAPIError ? SPOTIFY_MESSAGES[error.problem] : UNREAD);

/** Decides on status and reason only: the message text can change at any time. */
export async function spotifyErrorFrom(response: Response): Promise<SpotifyAPIError> {
  const body = await response.json().catch(() => null);
  const reason = [body?.error?.reason, body?.reason].find((value) => typeof value === "string") ?? null;
  const problem: SpotifyProblem =
    response.status === 401 ? "reconnect"
    : response.status === 403 ? "not_allowed"
    : response.status >= 500 ? "down"
    : response.status !== 429 ? "other"
    : reason === "QUOTA_EXCEEDED" ? "quota"
    : "slow_down";
  return new SpotifyAPIError(problem, response.status, reason, Math.max(0, Number(response.headers.get("retry-after")) || 0));
}

/** What our own API routes answer when Spotify said no. */
export interface SpotifyProblemBody {
  error: string;
  problem: SpotifyProblem;
  reason: string | null;
  retryAfterSeconds: number;
}

/** In the browser: the sentence to show for a failed answer from our own API. Sends the person to the start page when Spotify must be connected again. */
export async function readProblem(response: Response): Promise<string> {
  const body: Partial<SpotifyProblemBody> | null = await response.json().catch(() => null);
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full page load, so that nothing of the lists stays in memory
  if (body?.problem === "reconnect") window.location.assign("/?error=session_ended");
  return body?.error ?? SPOTIFY_MESSAGES.other;
}
