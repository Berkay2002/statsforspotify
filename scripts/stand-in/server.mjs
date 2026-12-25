// One local server that plays Supabase (sign-in here, data through PostgREST), the Spotify Web API and Spotify's player script.
// It answers like Spotify's Personal tier: https://developer.spotify.com/reference/web-api/open-api-schema-personal.yaml
// STAND_IN_TIER=business gives back the fields and the follow calls that Personal lacks.
import http from "node:http";
import { createHmac, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { accounts, topItems, byId } from "./history.mjs";

const PORT = Number(process.env.STAND_IN_PORT ?? 4610), REST = process.env.STAND_IN_REST ?? "http://127.0.0.1:4612", SECRET = process.env.STAND_IN_SECRET, BUSINESS = process.env.STAND_IN_TIER === "business";
const b64 = (v) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");
const sign = (claims) => { const body = `${b64({ alg: "HS256", typ: "JWT" })}.${b64(claims)}`; return `${body}.${createHmac("sha256", SECRET).update(body).digest("base64url")}`; };
const claimsOf = (token) => { try { const [h, p, s] = token.split("."); return createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url") === s ? JSON.parse(Buffer.from(p, "base64url")) : null; } catch { return null; } };

const user = (a) => ({ id: a.id, aud: "authenticated", role: "authenticated", email: `${a.key}@example.test`, app_metadata: { provider: "spotify", providers: ["spotify"] }, user_metadata: { name: a.name, full_name: a.name }, created_at: "2025-01-01T00:00:00Z",
  identities: [{ id: a.id, identity_id: a.id, user_id: a.id, provider: "spotify", identity_data: { sub: a.key, name: a.name, full_name: a.name }, created_at: "2025-01-01T00:00:00Z" }] });
const session = (a) => { const exp = Math.floor(Date.now() / 1000) + 7 * 86400; return { access_token: sign({ sub: a.id, role: "authenticated", aud: "authenticated", email: `${a.key}@example.test`, session_id: randomUUID(), exp }), token_type: "bearer", expires_in: 7 * 86400, expires_at: exp, refresh_token: `refresh-${a.key}`, user: user(a) }; };

// Spotify's keys: every sign-in and every renewal gives a new number, and only the newest refresh token of an account works.
let number = 0;
const newKey = (a) => `stand-in-${a.key}~${++number}`;
const refreshTokens = new Map(); // account key -> the refresh token that works
const newRefreshToken = (a) => { const token = `stand-in-refresh-${a.key}~${++number}`; refreshTokens.set(a.key, token); return token; };
const accountOf = (token, start) => accounts.find((a) => a.key === token?.replace(start, "").split("~")[0]);
/**
 * Lets a test change how Spotify treats one account: POST /stand-in/behave {"account":"maja", ...}, with
 * expire: refuse every key given so far;  rotate: give a new refresh token with each renewal;  business: true or false, the tier for this account only;
 * token / api: {path, status, retryAfter, message, reason, times} fails the token call, or Web API calls whose path starts so;
 * elsewhere: true or false, music on a speaker in the kitchen;  disallows: what the player may not do.  GET ?account=maja counts the calls so far.
 */
const behaviour = new Map();
const behaves = (a) => behaviour.get(a.key) ?? behaviour.set(a.key, { expiredUpTo: 0, renewals: 0, calls: {}, business: BUSINESS }).get(a.key);
const failsNow = (rule, path) => rule && path.startsWith(rule.path ?? "/") && (rule.times === undefined || rule.times-- > 0);
const retryAfter = (rule) => (rule.retryAfter === undefined ? {} : { "retry-after": String(rule.retryAfter) });
const PERSONAL_LACKS = new Set(["genres", "popularity", "followers", "email", "country", "product", "preview_url"]);
const deleted = new Set();
const players = new Map(); // account key -> what is playing
const bearer = (req) => (req.headers.authorization ?? "").replace(/^Bearer /, "");
const body = async (req) => { const parts = []; for await (const p of req) parts.push(p); return Buffer.concat(parts); };

async function handle(req, res) {
  const url = new URL(req.url, `http://localhost:${PORT}`), path = url.pathname;
  const cors = { "access-control-allow-origin": req.headers.origin ?? "*", "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*", vary: "origin" };
  const json = (status, value, extra = {}) => { res.writeHead(status, { "content-type": "application/json", ...cors, ...extra }); res.end(value === undefined ? "" : JSON.stringify(value)); };
  if (req.method === "OPTIONS") return json(204);

  if (path === "/stand-in/behave") {
    const wish = req.method === "POST" ? JSON.parse((await body(req)).toString()) : { account: url.searchParams.get("account") };
    const account = accounts.find((a) => a.key === wish.account), now = behaves(account);
    if (wish.expire) now.expiredUpTo = number;
    if ("elsewhere" in wish) players.set(account.key, wish.elsewhere ? { is_playing: true, item: [...byId.track.values()][3], progress_ms: 1000, at: Date.now(), device: "kitchen" } : { is_playing: false, item: null, progress_ms: 0, at: Date.now() });
    for (const key of ["rotate", "business", "token", "api", "disallows"]) if (key in wish) now[key] = wish[key];
    return json(200, { renewals: now.renewals, calls: now.calls, refreshToken: refreshTokens.get(account.key), follows: [...following(account)] });
  }
  if (path === "/api/token") { // stands in for accounts.spotify.com
    const form = new URLSearchParams((await body(req)).toString()), token = form.get("refresh_token"), account = accountOf(token, "stand-in-refresh-");
    if (req.headers.authorization !== `Basic ${Buffer.from("stand-in-id:stand-in-secret").toString("base64")}`) return json(400, { error: "invalid_client", error_description: "Invalid client" });
    if (!account || form.get("grant_type") !== "refresh_token") return json(400, { error: "invalid_grant", error_description: "Invalid refresh token" });
    const now = behaves(account);
    if (failsNow(now.token, path)) return json(now.token.status, { error: now.token.message, error_description: now.token.message }, retryAfter(now.token));
    if (token !== refreshTokens.get(account.key)) return json(400, { error: "invalid_grant", error_description: "Refresh token revoked" });
    now.renewals++;
    return json(200, { access_token: newKey(account), token_type: "Bearer", expires_in: 3600, scope: "", ...(now.rotate && { refresh_token: newRefreshToken(account) }) });
  }
  if (path === "/auth/v1/authorize") { // Spotify's consent page: choose who you are
    const back = url.searchParams.get("redirect_to");
    const to = (code) => `${back}${back.includes("?") ? "&" : "?"}${code}`;
    if (process.env.STAND_IN_ACCOUNT && !url.searchParams.get("account")) url.searchParams.set("account", process.env.STAND_IN_ACCOUNT); // the preview: straight in, as after Spotify's own page
    if (url.searchParams.get("account")) { res.writeHead(302, { location: to(`code=${url.searchParams.get("account")}`) }); return res.end(); }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return res.end(`<!doctype html><meta name=viewport content="width=device-width"><title>Stand-in sign-in</title><body style="font:16px/1.5 system-ui;max-width:34rem;margin:3rem auto;padding:0 1rem"><h1>Stand-in sign-in</h1><p>This is not Spotify. Choose a made-up account.</p><ul style="padding:0;list-style:none">${accounts.map((a) => `<li style="margin:.6rem 0"><a data-account="${a.key}" href="${to(`code=${a.key}`)}"><b>${a.name}</b></a><br>${a.note}`).join("")}<li style="margin:.6rem 0"><a data-account="cancel" href="${to("error=access_denied&error_description=User+denied+access")}">Cancel, as if you pressed no</a><li style="margin:.6rem 0"><a data-account="not-invited" href="${to("error=server_error&error_code=unexpected_failure&error_description=Error+getting+user+profile+from+external+provider")}">Sign in with an account that is not invited</a></ul>`);
  }
  if (path === "/auth/v1/token") {
    const data = JSON.parse((await body(req)).toString() || "{}");
    const key = data.auth_code ?? data.refresh_token?.replace("refresh-", "");
    const account = accounts.find((a) => a.key === key && !deleted.has(a.key));
    // Like Supabase: the Spotify keys come with the sign-in and never again when the session is renewed.
    const spotifyKeys = account && url.searchParams.get("grant_type") === "pkce" && { provider_token: newKey(account), provider_refresh_token: newRefreshToken(account) };
    return account ? json(200, { ...session(account), ...spotifyKeys }) : json(400, { error: "invalid_grant", error_description: "Invalid sign-in code" });
  }
  if (path.startsWith("/auth/v1/")) {
    const claims = claimsOf(bearer(req)), account = accounts.find((a) => a.id === claims?.sub);
    if (path === "/auth/v1/logout") return json(204);
    if (path === "/auth/v1/user") return account && (await rest(`user_profiles?user_id=eq.${account.id}&select=user_id`)).length ? json(200, user(account)) : json(403, { code: 403, error_code: "user_not_found", msg: "User from sub claim in JWT does not exist" });
    return json(404, { msg: "The stand-in has no such sign-in address" });
  }
  if (path.startsWith("/rest/v1/")) {
    const headers = { ...req.headers }; delete headers.host; delete headers.connection; delete headers["content-length"];
    if (!headers.authorization && headers.apikey) headers.authorization = `Bearer ${headers.apikey}`;
    const data = await body(req);
    const answer = await fetch(REST + path.slice(8) + url.search, { method: req.method, headers, body: data.length ? data : undefined });
    const out = { ...cors }; for (const [k, v] of answer.headers) if (!["transfer-encoding", "content-encoding", "connection", "content-length"].includes(k) && !k.startsWith("access-control")) out[k] = v;
    res.writeHead(answer.status, out); return res.end(Buffer.from(await answer.arrayBuffer()));
  }
  if (path.startsWith("/image/")) { // stands in for i.scdn.co
    const [, kind, n] = path.match(/^\/image\/([ac])(\d+)-/) ?? [];
    if (!kind) return json(404, { error: "no such picture" });
    const file = kind === "c" ? `c${String((n % 48) + 1).padStart(2, "0")}` : `a${String((n % 28) + 1).padStart(2, "0")}`;
    // The 640 px file serves every size; past the last picture the same one comes back mirrored or tinted.
    const lap = Math.floor(n / (kind === "c" ? 48 : 28));
    const data = await readFile(new URL(`./art/${file}${lap ? `-${lap}` : ""}.webp`, import.meta.url)).catch(() => readFile(new URL(`./art/${file}.webp`, import.meta.url)));
    res.writeHead(200, { "content-type": "image/webp", "cache-control": "public, max-age=31536000", ...cors }); return res.end(data);
  }
  if (path === "/spotify-player.js") { res.writeHead(200, { "content-type": "text/javascript", ...cors }); return res.end(`(${playerScript})(${JSON.stringify(`http://localhost:${PORT}`)})`); }
  if (path.startsWith("/v1/")) return spotify(req, res, url, path.slice(3), json);
  return json(404, { error: `The stand-in has nothing at ${path}` });
}
const rest = async (query) => (await fetch(`${REST}/${query}`, { headers: { authorization: `Bearer ${sign({ role: "service_role" })}` } })).json();

async function spotify(req, res, url, path, json) {
  const account = accountOf(bearer(req), "stand-in-"), now = account && behaves(account);
  const fail = (status, message, reason, headers) => json(status, { error: { status, message, reason } }, headers);
  if (!account) return fail(401, "Invalid access token");
  now.calls[`${req.method} ${path}`] = (now.calls[`${req.method} ${path}`] ?? 0) + 1;
  if (Number(bearer(req).split("~")[1]) <= now.expiredUpTo) return fail(401, "The access token expired");
  if (failsNow(now.api, path)) return fail(now.api.status, now.api.message ?? "Made to fail", now.api.reason, retryAfter(now.api));
  if (!now.business) { const whole = json; json = (status, value, extra) => whole(status, value && JSON.parse(JSON.stringify(value, (key, v) => (PERSONAL_LACKS.has(key) ? undefined : v))), extra); }
  if (account.fails) return fail(account.fails, account.fails === 401 ? "The access token expired" : "Service unavailable");
  const state = players.get(account.key) ?? { is_playing: false, item: null, progress_ms: 0, at: Date.now() };
  const progress = () => (state.is_playing ? Math.min(state.item.duration_ms, state.progress_ms + Date.now() - state.at) : state.progress_ms);
  const one = path.match(/^\/(artist|album|track)s\/([^/]+)$/);
  if (path === "/me") return json(200, { id: `standin${account.key}`, account_id: `account${account.key}`, type: "user", uri: `spotify:user:standin${account.key}`, display_name: account.name, email: `${account.key}@example.test`, country: "SE", product: account.key === "noah" ? "free" : "premium", images: account.avatar ? [{ url: `https://i.scdn.co/image/${account.avatar}-640`, width: 640, height: 640 }] : [], external_urls: { spotify: `https://open.spotify.com/user/standin${account.key}` } });
  if (path === "/me/top/artists" || path === "/me/top/tracks") {
    const items = topItems(account, url.searchParams.get("time_range") ?? "medium_term")[path.slice(8)].slice(0, Number(url.searchParams.get("limit") ?? 20));
    return json(200, { items, total: items.length, limit: 50, offset: 0, href: url.href, next: null, previous: null });
  }
  if (one) { const item = byId[one[1]].get(one[2]); return item ? json(200, item) : fail(404, "Non existing id"); }
  if (path === "/me/following" && req.method === "GET" && url.searchParams.get("type") === "artist") {
    const items = [...following(account)].map((uri) => byId.artist.get(uri.split(":").pop())).filter(Boolean);
    return json(200, { artists: { items, next: null, total: items.length, cursors: { after: null }, limit: 50 } });
  }
  const old = now.business && path.startsWith("/me/following");
  if (path === "/me/library/contains" || path === "/me/library" || old) {
    const uris = url.searchParams.get(old ? "ids" : "uris")?.split(",").map((uri) => (old ? `spotify:artist:${uri}` : uri)) ?? [];
    if (!uris.length || uris.some((uri) => !/^spotify:artist:[A-Za-z0-9]{22}$/.test(uri))) return fail(400, "Invalid uris");
    if (path.endsWith("contains")) return json(200, uris.map((uri) => following(account).has(uri)));
    for (const uri of uris) following(account)[req.method === "PUT" ? "add" : "delete"](uri);
    return json(200);
  }
  if (path === "/me/player" && req.method === "GET") return state.item ? json(200, { is_playing: state.is_playing, item: state.item, progress_ms: progress(), currently_playing_type: "track", device: { id: state.device, name: state.device === "kitchen" ? "Kitchen" : "My stats in the browser", type: "Speaker", is_active: true }, actions: { disallows: now.disallows ?? {} } }) : json(204);
  if (path === "/stand-in/premium") return account.key === "noah" ? json(403) : json(200, {}); // the player script knows this by itself
  if (account.key === "noah" && path.startsWith("/me/player")) return fail(403, "Player command failed: Premium required", "PREMIUM_REQUIRED");
  if (path === "/me/player") {
    const [device] = JSON.parse((await body(req)).toString()).device_ids;
    players.set(account.key, { ...state, device, is_playing: true, progress_ms: progress(), at: Date.now() });
    return json(204);
  }
  if (path === "/me/player/play") {
    const data = JSON.parse((await body(req)).toString() || "{}"), device = url.searchParams.get("device_id") ?? state.device;
    if (!device) return fail(404, "Player command failed: No active device found", "NO_ACTIVE_DEVICE");
    const ids = data.uris?.map((u) => u.split(":").pop());
    const list = ids ? ids.map((id) => byId.track.get(id)).filter(Boolean) : data.context_uri ? [...byId.track.values()].filter((t) => [t.album.id, t.artists[0].id].includes(data.context_uri.split(":").pop())) : null;
    players.set(account.key, list ? { is_playing: true, item: list[0], list, device, progress_ms: 0, at: Date.now() } : { ...state, device, is_playing: true, at: Date.now() });
    return json(204);
  }
  if (path === "/me/player/pause") { players.set(account.key, { ...state, is_playing: false, progress_ms: progress() }); return json(204); }
  if (path === "/me/player/seek") { players.set(account.key, { ...state, progress_ms: Number(url.searchParams.get("position_ms")), at: Date.now() }); return json(204); }
  if (path === "/me/player/next" || path === "/me/player/previous") { const list = state.list?.length > 1 ? state.list : topItems(account, "short_term").tracks, i = list.findIndex((t) => t.id === state.item?.id); players.set(account.key, { ...state, list, item: list[(i + (path.endsWith("next") ? 1 : list.length - 1)) % list.length], progress_ms: 0, at: Date.now() }); return json(204); }
  return fail(404, `The stand-in has nothing at ${path}`);
}
const follows = new Map();
const following = (account) => follows.get(account.key) ?? follows.set(account.key, new Set()).get(account.key);

/** Runs in the browser in place of https://sdk.scdn.co/spotify-player.js. It makes no sound, and like a phone it refuses
 * music unless activateElement() was called in the click itself. window.__standInPlayer.emit("autoplay_failed") plays a fault. */
function playerScript(base) {
  const report = (now) => ({
    paused: !now.is_playing, position: now.progress_ms, duration: now.item.duration_ms, disallows: now.actions.disallows,
    track_window: { current_track: { ...now.item, explicit: undefined, popularity: undefined }, next_tracks: [], previous_tracks: [] },
  });
  class Player {
    constructor(options) { this.options = options; this.listeners = {}; this.volume = options.volume ?? 1; window.__standInPlayer = this; }
    addListener(name, callback) { (this.listeners[name] ??= []).push(callback); return true; }
    removeListener(name) { delete this.listeners[name]; }
    emit(name, value) { for (const callback of this.listeners[name] ?? []) callback(value); }
    async call(method, path) {
      this.key ??= await new Promise((done) => this.options.getOAuthToken(done));
      const answer = await fetch(`${base}/v1${path}`, { method, headers: { Authorization: `Bearer ${this.key}` } });
      if (answer.status === 401) { this.disconnect(); this.emit("authentication_error", { message: "Authentication failed" }); }
      return answer;
    }
    async getCurrentState() { const answer = await this.call("GET", "/me/player"); if (answer.status !== 200) return null; const now = await answer.json(); return now.device.id === this.id ? report(now) : null; }
    async tell() {
      const state = await this.getCurrentState(), key = state && `${state.track_window.current_track.id}${state.paused}`;
      if (key === this.last || !this.timer) return;
      if (state && !state.paused && !this.activated) { await this.call("PUT", "/me/player/pause"); return this.emit("autoplay_failed"); }
      this.last = key; this.emit("player_state_changed", state);
    }
    async connect() {
      this.key = null; this.last = null;
      const { status } = await this.call("GET", "/stand-in/premium");
      if (status === 403) this.emit("account_error", { message: "Premium required" });
      if (status !== 200) return false;
      this.id = `browser-${Math.random().toString(36).slice(2)}`; this.timer = setInterval(() => this.tell(), 500);
      setTimeout(() => this.emit("ready", { device_id: this.id }), 50); return true;
    }
    disconnect() { clearInterval(this.timer); this.timer = null; }
    async act(method, path) { await this.call(method, `/me/player${path}`); this.last = null; await this.tell(); }
    pause() { return this.act("PUT", "/pause"); } resume() { return this.act("PUT", "/play"); }
    async togglePlay() { return (await this.getCurrentState())?.paused ? this.resume() : this.pause(); }
    nextTrack() { return this.act("POST", "/next"); } previousTrack() { return this.act("POST", "/previous"); }
    seek(ms) { return this.act("PUT", `/seek?position_ms=${Math.round(ms)}`); }
    async setVolume(v) { this.volume = v; } async getVolume() { return this.volume; } async activateElement() { if (window.event?.isTrusted) this.activated = true; } // after any wait there is no event left
  }
  window.Spotify = { Player }; window.onSpotifyWebPlaybackSDKReady?.();
}

if (process.argv.includes("--anon-key")) console.log(sign({ role: "anon", iss: "stand-in" }));
else http.createServer((req, res) => handle(req, res).catch((error) => { console.error(error); if (!res.headersSent) res.writeHead(500); res.end(); })).listen(PORT, process.env.STAND_IN_HOST ?? "127.0.0.1", () => console.log(`Stand-in on http://localhost:${PORT}`));
