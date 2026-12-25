// The overrides exist for the local stand-in (scripts/stand-in). Production sets none of them.
export const SPOTIFY_API_BASE = process.env.NEXT_PUBLIC_SPOTIFY_API_URL || "https://api.spotify.com/v1";
export const SPOTIFY_TOKEN_URL = process.env.SPOTIFY_TOKEN_URL || "https://accounts.spotify.com/api/token";
