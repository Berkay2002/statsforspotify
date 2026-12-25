const ID = /^[A-Za-z0-9]{22}$/;
const URI = /^spotify:(track|album|artist|playlist|episode|show):[A-Za-z0-9]{22}$/;

export function isSpotifyId(value: unknown): value is string {
  return typeof value === "string" && ID.test(value);
}

/** The type in a Spotify URI ("spotify:track:ID"), or null when it is not one. */
export function spotifyUriType(value: unknown): string | null {
  return typeof value === "string" ? URI.exec(value)?.[1] ?? null : null;
}

/** The normal web address of an item. It opens the Spotify app where that is installed. */
export function spotifyUrl(uri: string): string | null {
  return spotifyUriType(uri) && `https://open.spotify.com/${uri.split(":").slice(1).join("/")}`;
}
