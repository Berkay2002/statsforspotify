// One local server that plays Supabase (sign-in here, data through PostgREST), the Spotify Web API and Spotify's player script.
import http from "node:http";
import { createHmac, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { accounts, topItems, byId } from "./history.mjs";

const PORT = Number(process.env.STAND_IN_PORT ?? 4610), REST = process.env.STAND_IN_REST ?? "http://127.0.0.1:4612", SECRET = process.env.STAND_IN_SECRET;
const b64 = (v) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");
const sign = (claims) => { const body = `${b64({ alg: "HS256", typ: "JWT" })}.${b64(claims)}`; return `${body}.${createHmac("sha256", SECRET).update(body).digest("base64url")}`; };
const claimsOf = (token) => { try { const [h, p, s] = token.split("."); return createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url") === s ? JSON.parse(Buffer.from(p, "base64url")) : null; } catch { return null; } };

const user = (a) => ({ id: a.id, aud: "authenticated", role: "authenticated", email: `${a.key}@example.test`, app_metadata: { provider: "spotify", providers: ["spotify"] }, user_metadata: { name: a.name, full_name: a.name }, created_at: "2025-01-01T00:00:00Z",
  identities: [{ id: a.id, identity_id: a.id, user_id: a.id, provider: "spotify", identity_data: { sub: a.key, name: a.name, full_name: a.name }, created_at: "2025-01-01T00:00:00Z" }] });
const session = (a) => { const exp = Math.floor(Date.now() / 1000) + 7 * 86400; return { access_token: sign({ sub: a.id, role: "authenticated", aud: "authenticated", email: `${a.key}@example.test`, session_id: randomUUID(), exp }), token_type: "bearer", expires_in: 7 * 86400, expires_at: exp, refresh_token: `refresh-${a.key}`, provider_token: `stand-in-${a.key}`, provider_refresh_token: `stand-in-refresh-${a.key}`, user: user(a) }; };
const deleted = new Set();
const players = new Map(); // account key -> what is playing
const bearer = (req) => (req.headers.authorization ?? "").replace(/^Bearer /, "");
const body = async (req) => { const parts = []; for await (const p of req) parts.push(p); return Buffer.concat(parts); };

async function handle(req, res) {
  const url = new URL(req.url, `http://localhost:${PORT}`), path = url.pathname;
  const cors = { "access-control-allow-origin": req.headers.origin ?? "*", "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*", vary: "origin" };
  const json = (status, value, extra = {}) => { res.writeHead(status, { "content-type": "application/json", ...cors, ...extra }); res.end(value === undefined ? "" : JSON.stringify(value)); };
  if (req.method === "OPTIONS") return json(204);

  if (path === "/auth/v1/authorize") { // Spotify's consent page: choose who you are
    const back = url.searchParams.get("redirect_to");
    const to = (code) => `${back}${back.includes("?") ? "&" : "?"}${code}`;
    if (url.searchParams.get("account")) { res.writeHead(302, { location: to(`code=${url.searchParams.get("account")}`) }); return res.end(); }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return res.end(`<!doctype html><meta name=viewport content="width=device-width"><title>Stand-in sign-in</title><body style="font:16px/1.5 system-ui;max-width:34rem;margin:3rem auto;padding:0 1rem"><h1>Stand-in sign-in</h1><p>This is not Spotify. Choose a made-up account.</p><ul style="padding:0;list-style:none">${accounts.map((a) => `<li style="margin:.6rem 0"><a data-account="${a.key}" href="${to(`code=${a.key}`)}"><b>${a.name}</b></a><br>${a.note}`).join("")}<li style="margin:.6rem 0"><a data-account="cancel" href="${to("error=access_denied&error_description=User+denied+access")}">Cancel, as if you pressed no</a></ul>`);
  }
  if (path === "/auth/v1/token") {
    const data = JSON.parse((await body(req)).toString() || "{}");
    const key = data.auth_code ?? data.refresh_token?.replace("refresh-", "");
    const account = accounts.find((a) => a.key === key && !deleted.has(a.key));
    return account ? json(200, session(account)) : json(400, { error: "invalid_grant", error_description: "Invalid sign-in code" });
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
  const account = accounts.find((a) => a.key === bearer(req).replace("stand-in-", ""));
  const fail = (status, message) => json(status, { error: { status, message } });
  if (!account) return fail(401, "Invalid access token");
  if (account.fails) return fail(account.fails, account.fails === 401 ? "The access token expired" : "Service unavailable");
  const state = players.get(account.key) ?? { is_playing: false, item: null, progress_ms: 0, at: Date.now() };
  const progress = () => (state.is_playing ? Math.min(state.item.duration_ms, state.progress_ms + Date.now() - state.at) : state.progress_ms);
  const one = path.match(/^\/(artist|album|track)s\/([^/]+)$/);
  if (path === "/me") return json(200, { id: `standin${account.key}`, display_name: account.name, email: `${account.key}@example.test`, country: "SE", product: account.key === "noah" ? "free" : "premium", images: account.avatar ? [{ url: `https://i.scdn.co/image/${account.avatar}-640`, width: 640, height: 640 }] : [], external_urls: { spotify: `https://open.spotify.com/user/standin${account.key}` } });
  if (path === "/me/top/artists" || path === "/me/top/tracks") {
    const items = topItems(account, url.searchParams.get("time_range") ?? "medium_term")[path.slice(8)].slice(0, Number(url.searchParams.get("limit") ?? 20));
    return json(200, { items, total: items.length, limit: 50, offset: 0, href: url.href, next: null, previous: null });
  }
  if (one) { const item = byId[one[1]].get(one[2]); return item ? json(200, item) : fail(404, "Non existing id"); }
  if (path === "/me/following/contains") return json(200, url.searchParams.get("ids").split(",").map((id) => following(account).has(id)));
  if (path === "/me/following") {
    if (req.method === "GET") return json(200, { [url.searchParams.get("type") === "user" ? "users" : "artists"]: { items: [], next: null, total: 0, cursors: { after: null }, limit: 50 } });
    for (const id of url.searchParams.get("ids")?.split(",") ?? []) following(account)[req.method === "PUT" ? "add" : "delete"](id);
    return json(204);
  }
  if (path === "/me/player/devices") return json(200, { devices: [{ id: "stand-in-device", is_active: true, name: "This browser", type: "Computer", volume_percent: 50 }] });
  if (path === "/me/player/currently-playing" || (path === "/me/player" && req.method === "GET")) return state.item ? json(200, { is_playing: state.is_playing, item: state.item, progress_ms: progress() }) : json(204);
  if (path === "/me/player/play") {
    const data = JSON.parse((await body(req)).toString() || "{}");
    const ids = data.uris?.map((u) => u.split(":").pop());
    const list = ids ? ids.map((id) => byId.track.get(id)).filter(Boolean) : data.context_uri ? [...byId.track.values()].filter((t) => [t.album.id, t.artists[0].id].includes(data.context_uri.split(":").pop())) : null;
    players.set(account.key, list ? { is_playing: true, item: list[0], list, progress_ms: 0, at: Date.now() } : { ...state, is_playing: true, at: Date.now() });
    return json(204);
  }
  if (path === "/me/player/pause") { players.set(account.key, { ...state, is_playing: false, progress_ms: progress() }); return json(204); }
  if (path === "/me/player/seek") { players.set(account.key, { ...state, progress_ms: Number(url.searchParams.get("position_ms")), at: Date.now() }); return json(204); }
  if (path === "/me/player/next" || path === "/me/player/previous") { const list = state.list ?? topItems(account, "short_term").tracks, i = list.findIndex((t) => t.id === state.item?.id); players.set(account.key, { ...state, list, item: list[(i + (path.endsWith("next") ? 1 : list.length - 1)) % list.length], progress_ms: 0, at: Date.now() }); return json(204); }
  if (path.startsWith("/me/player")) return json(204);
  return fail(404, `The stand-in has nothing at ${path}`);
}
const follows = new Map();
const following = (account) => follows.get(account.key) ?? follows.set(account.key, new Set()).get(account.key);

/** Runs in the browser in place of https://sdk.scdn.co/spotify-player.js. It makes no sound. */
function playerScript(base) {
  class Player {
    constructor(options) { this.options = options; this.listeners = {}; }
    addListener(name, callback) { (this.listeners[name] ??= []).push(callback); return true; }
    removeListener(name) { delete this.listeners[name]; }
    emit(name, value) { for (const callback of this.listeners[name] ?? []) callback(value); }
    async call(method, path) { const token = await new Promise((done) => this.options.getOAuthToken(done)); return fetch(`${base}/v1/me/player${path}`, { method, headers: { Authorization: `Bearer ${token}` } }); }
    async tell() {
      const answer = await this.call("GET", ""); if (answer.status !== 200) return;
      const now = await answer.json(), key = `${now.item.id}${now.is_playing}`; if (key === this.last) return; this.last = key;
      this.emit("player_state_changed", { paused: !now.is_playing, position: now.progress_ms, duration: now.item.duration_ms, track_window: { current_track: now.item, next_tracks: [], previous_tracks: [] } });
    }
    async connect() { setTimeout(() => this.emit("ready", { device_id: "stand-in-device" }), 50); this.timer = setInterval(() => this.tell(), 700); return true; }
    disconnect() { clearInterval(this.timer); }
    async getCurrentState() { const answer = await this.call("GET", ""); if (answer.status !== 200) return null; const now = await answer.json(); return { paused: !now.is_playing, position: now.progress_ms, duration: now.item.duration_ms, track_window: { current_track: now.item, next_tracks: [], previous_tracks: [] } }; }
    async act(method, path) { await this.call(method, path); this.last = null; await this.tell(); }
    pause() { return this.act("PUT", "/pause"); } resume() { return this.act("PUT", "/play"); }
    async togglePlay() { const now = await this.getCurrentState(); return now?.paused ? this.resume() : this.pause(); }
    nextTrack() { return this.act("POST", "/next"); } previousTrack() { return this.act("POST", "/previous"); }
    seek(ms) { return this.act("PUT", `/seek?position_ms=${Math.round(ms)}`); }
    async setVolume(v) { this.volume = v; } async getVolume() { return this.volume ?? 0.5; } async activateElement() {}
  }
  window.Spotify = { Player }; window.onSpotifyWebPlaybackSDKReady?.();
}

if (process.argv.includes("--anon-key")) console.log(sign({ role: "anon", iss: "stand-in" }));
else http.createServer((req, res) => handle(req, res).catch((error) => { console.error(error); if (!res.headersSent) res.writeHead(500); res.end(); })).listen(PORT, "127.0.0.1", () => console.log(`Stand-in on http://localhost:${PORT}`));
