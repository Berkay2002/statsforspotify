// Loaded into Next.js with NODE_OPTIONS=--require. Server requests to Spotify's picture host go to the stand-in, and every
// other host outside this computer is refused, so a local run can never reach the real Supabase or Spotify.
const base = `http://${process.env.STAND_IN_HOST ?? "localhost"}:${process.env.STAND_IN_PORT ?? 4610}`;
const own = process.env.STAND_IN_HOST;
const real = globalThis.fetch;
const allowed = /^(localhost|127\.0\.0\.1|\[::1\]|fonts\.googleapis\.com|fonts\.gstatic\.com)$/; // Google Fonts: next/font at build time
globalThis.fetch = function (input, init) {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (url.hostname === "i.scdn.co") return real(base + url.pathname, init);
  if (!allowed.test(url.hostname) && url.hostname !== own) { console.error(`[stand-in] BLOCKED ${url.origin}${url.pathname}`); return Promise.reject(new Error(`Blocked by the stand-in: ${url.hostname}`)); }
  return real(input, init);
};
