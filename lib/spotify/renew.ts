import { SpotifyAPIError, spotifyErrorFrom } from "./errors";
import { SPOTIFY_TOKEN_URL } from "./config";

export interface AccessKey {
  value: string;
  expiresAt: number;
}

/** The refresh token as the database keeps it for one person. */
export interface ConnectionStore {
  read(): Promise<string | null>;
  /** Saves `next` and marks the connection as working, but only where `used` is still the stored one. Answers false when the database did not take it. */
  replace(used: string, next: string): Promise<boolean>;
  /** Marks the connection as ended, but only where `used` is still the stored one. The token stays, so that a late `replace` still finds it. */
  revoke(used: string): Promise<void>;
}

export interface ClientCredentials {
  id: string;
  secret: string;
}

const MARGIN_SECONDS = 60; // so that a key does not run out on its way to Spotify
const ASK_AGAIN_MS = 10_000;
const SAVE_WAITS_MS = [250, 500, 1000, 2000];

// shortcut: one entry per refresh token for as long as the server process lives, clear old ones if there are ever thousands of users.
// Next builds pages and routes apart, each with a copy of this file: on the process itself they share what is asked, and one does not use up the token of the other.
const shared = globalThis as { spotifyKeys?: Map<string, Promise<AccessKey>> };
const keys = (shared.spotifyKeys ??= new Map());

/** Stops waiting at the signal, but not the work itself. */
export function orGiveUp<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const giveUp = () => reject(new SpotifyAPIError("down", 0));
    if (signal.aborted) giveUp();
    signal.addEventListener("abort", giveUp, { once: true });
    work.then(resolve, reject);
  });
}

/** A new access key from the stored refresh token. `rejected` is a key that Spotify has just refused. */
export async function renewKey(store: ConnectionStore, credentials: ClientCredentials, rejected?: string): Promise<AccessKey> {
  const token = await store.read();
  if (!token) throw new SpotifyAPIError("reconnect", 401);
  return keyFor(token, store, credentials, rejected);
}

async function keyFor(token: string, store: ConnectionStore, credentials: ClientCredentials, rejected?: string): Promise<AccessKey> {
  const known = keys.get(token);
  const key = await known;
  if (key && key.value !== rejected && key.expiresAt > Date.now()) return key;
  // Another request asked for a new key while this one waited: use that one.
  if (keys.get(token) !== known) return keyFor(token, store, credentials, rejected);

  const asked = askSpotify(token, store, credentials);
  keys.set(token, asked);
  const forget = () => { if (keys.get(token) === asked) keys.delete(token); };
  asked.catch(forget);
  // A question that got lost on its way must not hold up the next request. It is never broken off: its answer may hold the only refresh token that still works.
  const late = setTimeout(forget, ASK_AGAIN_MS);
  void asked.finally(() => clearTimeout(late)).catch(() => {});
  return asked;
}

async function askSpotify(token: string, store: ConnectionStore, credentials: ClientCredentials): Promise<AccessKey> {
  const response = await fetch(SPOTIFY_TOKEN_URL, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${credentials.id}:${credentials.secret}`).toString("base64")}` },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: token }),
    cache: "no-store",
  }).catch(() => { throw new SpotifyAPIError("down", 0); });

  if (response.status === 429 || response.status >= 500) throw await spotifyErrorFrom(response);
  const data = await response.json().catch(() => null);
  if (response.ok && !data) throw new SpotifyAPIError("down", 0); // the answer broke off half-way

  if (response.ok && typeof data?.access_token === "string") {
    const key = { value: data.access_token, expiresAt: Date.now() + ((Number(data.expires_in) || 3600) - MARGIN_SECONDS) * 1000 };
    if (typeof data.refresh_token === "string" && data.refresh_token !== token) {
      keys.set(data.refresh_token, Promise.resolve(key));
      // Spotify no longer takes the old one: if this is not saved, the person must connect again.
      let saved = await store.replace(token, data.refresh_token);
      for (const wait of SAVE_WAITS_MS) {
        if (saved) break;
        await new Promise((resolve) => setTimeout(resolve, wait));
        saved = await store.replace(token, data.refresh_token);
      }
    }
    return key;
  }

  if (data?.error === "invalid_grant") {
    // Another server, or the nightly collector, may have used this token and be saving its replacement at this moment.
    for (const wait of SAVE_WAITS_MS) {
      await new Promise((resolve) => setTimeout(resolve, wait));
      const stored = await store.read();
      if (!stored) break; // disconnected, or already marked as ended
      if (stored !== token) return keyFor(stored, store, credentials);
    }
    await store.revoke(token);
  } else {
    console.error("[Spotify] Renewing the key failed:", response.status, "- check SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET");
  }
  throw new SpotifyAPIError("reconnect", 401);
}
