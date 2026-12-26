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

// Next.js asks for pictures with node:https and looks their host up itself.
const [http, https, dns] = ["http", "https", "dns/promises"].map((name) => process.getBuiltinModule(`node:${name}`)), realHttps = https.request, realLookup = dns.lookup;
dns.lookup = (host, ...rest) => (host === "i.scdn.co" ? Promise.resolve([{ address: "1.1.1.1", family: 4 }]) : realLookup(host, ...rest)); // any public address: nothing goes there
https.request = function (input, options, done) {
  const { hostname, pathname } = typeof input === "string" || input instanceof URL ? new URL(input) : { hostname: input.hostname ?? input.host };
  if (hostname === "i.scdn.co" && pathname) return http.request(base + pathname, { signal: options?.signal }, done);
  if (!allowed.test(hostname) && hostname !== own) { console.error(`[stand-in] BLOCKED ${hostname}`); throw new Error(`Blocked by the stand-in: ${hostname}`); }
  return realHttps.apply(this, arguments);
};
