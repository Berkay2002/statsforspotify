// Goes through the app's own flows in a real browser: signing in, key renewal, the player, following, export and everything that deletes.
// It changes and deletes data, so it needs a copy of the stand-in for itself, freshly started or reset, and a production build:
//   export STAND_IN=2; scripts/stand-in/run.sh up; scripts/stand-in/run.sh with bunx next build
//   SPOTIFY_CLIENT_ID=stand-in-id SPOTIFY_CLIENT_SECRET=stand-in-secret scripts/stand-in/run.sh with bunx next start -p 3614
//   node --experimental-transform-types scripts/stand-in/flows.mjs --base http://localhost:3614 [--norenew] [--only player] [--out /tmp/shots]
// --norenew: the app was started without the two SPOTIFY_ values, so an expired key must end in a request to connect again.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium, expect, webkit } from "@playwright/test";
import { accounts } from "./history.mjs";
import { SIGN_IN_MESSAGES } from "../../lib/auth/messages.ts";
import { SPOTIFY_MESSAGES } from "../../lib/spotify/errors.ts";

const option = (name) => { const at = process.argv.indexOf(`--${name}`); return at < 0 ? undefined : process.argv[at + 1] ?? ""; };
const base = option("base") ?? "http://localhost:3614", out = option("out"), copy = Number(process.env.STAND_IN ?? 1);
if (copy === 1) throw new Error("This deletes data. Start your own copy of the stand-in and set STAND_IN=2, or higher.");
const standIn = `http://localhost:${4600 + copy * 10}`;
if (out) await mkdir(out, { recursive: true });

const sql = (query) => execFileSync(fileURLToPath(new URL("run.sh", import.meta.url)), ["sql", "-qAt", "-c", query], { encoding: "utf8" }).trim();
const idOf = (key) => accounts.find((a) => a.key === key).id;
const connection = (key) => sql(`select status || ' ' || refresh_token from spotify_connections where user_id='${idOf(key)}'`);
const lists = (key) => Number(sql(`select count(*) from snapshots where user_id='${idOf(key)}'`));
const behave = async (account, wish) => (await fetch(`${standIn}/stand-in/behave${wish ? "" : `?account=${account}`}`, wish && { method: "POST", body: JSON.stringify({ account, ...wish }) })).json();
const track = (n) => `/dashboard/tracks/TRK${String(n).padStart(3, "0")}StandIn000000000`;
const ARTIST = "ART001StandIn000000000";

const browser = await chromium.launch();
const outside = new Set();
async function visitor(viewport = { width: 1280, height: 900 }, engine = browser) {
  const context = await engine.newContext({ viewport, serviceWorkers: "block", isMobile: viewport.width < 700, hasTouch: viewport.width < 700, acceptDownloads: true });
  await context.route((url) => !["localhost", "127.0.0.1"].includes(url.hostname) && url.protocol.startsWith("http"), async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "i.scdn.co") return route.fulfill({ response: await context.request.get(standIn + url.pathname) });
    outside.add(url.origin + url.pathname); return route.abort();
  });
  const page = await context.newPage();
  page.faults = [];
  page.on("pageerror", (error) => page.faults.push(String(error).slice(0, 200)));
  return page;
}
async function signIn(key, viewport, engine) {
  const page = await visitor(viewport, engine);
  await page.goto(`${base}/auth/callback?action=login`);
  await page.click(`[data-account="${key}"]`);
  await page.waitForURL(`${base}/**`, { waitUntil: "commit" }); // signed in; the overview's recaps can take many seconds more
  return page;
}
const shot = (page, name) => out && page.screenshot({ path: `${out}/${name}.png` });
const alertSays = (page, text) => expect(page.getByRole("alert").filter({ hasText: text }).first()).toBeVisible({ timeout: 25_000 });
const endsAtStart = async (page, code) => { await page.waitForURL(`${base}/?error=${code}`); await alertSays(page, SIGN_IN_MESSAGES[code].title); };

const flows = {
  async "sign-in"() {
    const page = await signIn("maja");
    assert.equal(new URL(page.url()).pathname, "/dashboard");
    await expect(page.getByRole("heading").first()).toBeVisible();
    // Nothing a script can read may hold a Spotify key. Supabase's cookies are base64url in pieces.
    const cookies = await page.context().cookies();
    const key = cookies.find((c) => c.name === "spotify-key");
    assert(key.httpOnly && key.sameSite === "Lax" && key.value.startsWith("stand-in-maja~"));
    const readable = cookies.filter((c) => !c.httpOnly).sort((a, b) => a.name.localeCompare(b.name)).map((c) => c.value).join("").replaceAll("base64-", "");
    const everything = readable + Buffer.from(readable, "base64url").toString() + await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])) + await page.content();
    assert(!/stand-in-(refresh-)?maja~|provider_(refresh_)?token/.test(everything), "a Spotify key is readable in the page");
    assert.equal(await page.locator("script[src*='spotify-player']").count(), 0, "the player script loads before anybody plays");
    assert.match(connection("maja"), /^connected stand-in-refresh-maja~/);
    await page.goto(`${base}/profile`);
    await page.getByRole("button", { name: "Sign out" }).last().click();
    await page.waitForURL(`${base}/`);
    assert.deepEqual((await page.context().cookies()).filter((c) => /spotify-key|auth-token/.test(c.name)), []);
    await page.goto(`${base}/dashboard`);
    assert.equal(new URL(page.url()).pathname, "/");
  },
  async "refused sign-in"() {
    for (const [choice, code] of [["cancel", "denied"], ["not-invited", "not_invited"]]) {
      const page = await signIn(choice);
      await endsAtStart(page, code);
      await shot(page, `sign-in-${code}`);
    }
    const page = await visitor();
    await page.goto(`${base}/auth/callback?code=made-up`);
    await endsAtStart(page, "failed");
    await page.goto(`${base}/?error=<b>hello`);
    assert.equal(await page.locator("main [role=alert], p[role=alert]").count(), 0);
  },
  async "expired key"() {
    const page = await signIn("iris");
    if (option("norenew") !== undefined) {
      await behave("iris", { expire: true });
      await page.goto(base + track(21));
      await endsAtStart(page, "session_ended");
      assert.match(connection("iris"), /^connected /, "the nightly job may go on");
      return;
    }
    await behave("iris", { expire: true, rotate: true });
    const before = await behave("iris");
    // Many requests at once may use the refresh token only one time, because it changes with each use.
    const answers = await page.evaluate((id) => Promise.all(Array.from({ length: 8 }, () => fetch(`/api/artists/${id}/follow`).then((r) => r.status))), ARTIST);
    assert.deepEqual(answers, Array(8).fill(200));
    const after = await behave("iris");
    assert.equal(after.renewals - before.renewals, 1);
    assert.notEqual(after.refreshToken, before.refreshToken);
    assert.equal(connection("iris"), `connected ${after.refreshToken}`);
    await page.goto(`${base}/dashboard`);
    assert.equal(new URL(page.url()).pathname, "/dashboard");

    await page.context().clearCookies({ name: "spotify-key" }); // the first hour is over
    await behave("iris", { expire: true, token: { status: 429, retryAfter: 30, message: "slow" } });
    await page.goto(base + track(20)); // lists come from the page's cache of one minute, a new song does not
    await expect(page.locator("#main").getByText(SPOTIFY_MESSAGES.slow_down)).toBeVisible();
    assert.match(connection("iris"), /^connected /, "a busy Spotify is no reason to end the connection");
    await shot(page, "slow-down");

    await behave("iris", { token: { status: 400, message: "invalid_grant" } });
    await page.goto(base + track(21));
    await endsAtStart(page, "session_ended");
    assert.match(connection("iris"), /^revoked /);
    await shot(page, "session-ended");
    await page.goto(`${base}/profile`); // where a person deletes their data, so it has to open without Spotify
    await expect(page.getByRole("link", { name: "Connect again" })).toBeVisible();
    await behave("iris", { token: null });
    await page.getByRole("link", { name: "Connect again" }).click();
    await page.click('[data-account="iris"]');
    await page.waitForURL(`${base}/dashboard`);
    assert.match(connection("iris"), /^connected stand-in-refresh-iris~/);

    const age = () => sql(`select now() - connected_at < interval '1 minute' from spotify_connections where user_id='${idOf("iris")}'`);
    sql(`update spotify_connections set connected_at = now() - interval '5 months 10 days' where user_id='${idOf("iris")}'`);
    assert.equal(age(), "f");
    await page.goto(`${base}/profile`);
    await shot(page, "connect-before");
    await expect(page.getByRole("heading", { name: /^Spotify is connected until \d+ [A-Z]/ })).toBeVisible();
    await page.getByRole("link", { name: "Connect again" }).click();
    await page.click('[data-account="iris"]');
    await page.waitForURL(`${base}/dashboard`);
    assert.equal(age(), "t", "a new sign-in starts the six months again");
  },
  async "Spotify down"() {
    const dead = await signIn("expired");
    await endsAtStart(dead, "session_ended");
    const page = await signIn("down");
    await alertSays(page, SPOTIFY_MESSAGES.down);
    await shot(page, "spotify-down");
    await page.goto(`${base}/dashboard/artists`);
    await alertSays(page, SPOTIFY_MESSAGES.down);
    await page.goto(`${base}${track(3)}`); // on its own lists, which answer without Spotify
    await expect(page.getByRole("button", { name: /^Play / }).first()).toBeVisible();
    await page.goto(`${base}${track(170)}`); // never on them
    await expect(page.locator("#main").getByText(SPOTIFY_MESSAGES.down)).toBeVisible();
    await page.goto(`${base}/profile`);
    await expect(page.getByText("Spotify is not answering").first()).toBeVisible();
  },
  async "over quota"() {
    const page = await signIn("maja"), call = `GET ${track(4).replace("/dashboard", "")}`;
    const { [call]: before = 0 } = (await behave("maja")).calls;
    await behave("maja", { api: { path: "/tracks", status: 429, reason: "QUOTA_EXCEEDED", retryAfter: 1 } });
    await page.goto(`${base}${track(4)}`);
    await expect(page.locator("#main").getByText(SPOTIFY_MESSAGES.quota)).toBeVisible();
    assert.equal((await behave("maja")).calls[call], before + 1, "no second try once the quota is used up");
    await behave("maja", { api: { path: "/tracks", status: 429, retryAfter: 1, times: 1 } }); // a short pause is waited out
    await page.goto(`${base}${track(5)}`);
    await expect(page.getByRole("button", { name: /^Play / }).first()).toBeVisible();
    await behave("maja", { api: null });
    for (const id of ["short", "..%2F..%2Fme"]) assert.equal(await page.evaluate((x) => fetch(`/api/spotify/tracks/${x}`).then((r) => r.status), id), 404);
  },
  async player() {
    const page = await signIn("stranger");
    const player = page.getByRole("region", { name: "Now playing player" });
    const button = (name) => player.getByRole("button", { name, exact: true });
    const emit = (name, value) => page.evaluate(([n, v]) => window.__standInPlayer.emit(n, v), [name, value]);
    await page.goto(base + track(3));
    const start = page.getByRole("button", { name: /^Play / }).first();
    await page.waitForFunction(() => window.__standInPlayer); // it waits for the press, but is no device yet
    assert.equal(await page.evaluate(() => window.__standInPlayer.id), undefined);
    await start.click();
    await expect(button("Pause")).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(1200);
    await expect(player.getByRole("alert")).toHaveCount(0); // the first press sounds, also on a phone
    assert.equal(await page.locator("script[src*='spotify-player']").count(), 1);
    await shot(page, "playing");
    await button("Pause").click();
    await expect(button("Play")).toBeVisible();
    await page.waitForTimeout(700); // the buttons rest a moment after a press
    await button("Play").click();
    await expect(button("Pause")).toBeVisible();
    await page.waitForTimeout(700);
    const song = await player.innerText();
    await button("Next track").click();
    await expect.poll(async () => (await player.innerText()).split("\n").slice(0, 4).join()).not.toBe(song.split("\n").slice(0, 4).join());

    await behave("stranger", { disallows: { skipping_next: true } });
    await page.waitForTimeout(700);
    await button("Pause").click();
    await expect(button("Next track")).toBeDisabled();
    await behave("stranger", { disallows: null });

    await emit("autoplay_failed");
    await alertSays(page, "Tap play once more");
    await shot(page, "blocked");
    await page.waitForTimeout(700);
    await button("Play").click();
    await expect(button("Pause")).toBeVisible();
    await expect(player.getByRole("alert")).toHaveCount(0);

    if (option("norenew") === undefined) { // the player gets a new key by itself, and the next song plays
      const { renewals } = await behave("stranger");
      await behave("stranger", { expire: true });
      await expect.poll(async () => (await behave("stranger")).renewals, { timeout: 10_000 }).toBeGreaterThan(renewals);
      await page.waitForTimeout(700);
      const name = (await start.getAttribute("aria-label")).slice(5);
      await start.click();
      await expect(player).toContainText(name, { timeout: 10_000 });
      await expect(button("Pause")).toBeVisible({ timeout: 10_000 });
      await expect(player.getByRole("alert")).toHaveCount(0);
    }

    await behave("stranger", { elsewhere: true });
    await expect(player).toContainText("Playing on Kitchen", { timeout: 15_000 });
    await expect(button("Pause")).toHaveCount(0);
    await shot(page, "elsewhere");
    await button("Play here").click();
    await expect(button("Pause")).toBeVisible({ timeout: 10_000 }); // only once the music has arrived

    const playing = () => page.evaluate(async (address) => { const p = window.__standInPlayer; return p?.key ? (await (await fetch(`${address}/v1/me/player`, { headers: { Authorization: `Bearer ${p.key}` } })).json()).is_playing : false; }, standIn);
    assert.equal(await playing(), true);
    await page.evaluate(() => window.next.router.push("/privacy")); // no player there, so no music either
    await page.waitForURL(`${base}/privacy`);
    await expect.poll(playing).toBe(false);
    await page.waitForFunction(() => window.__standInPlayer.timer === null); // no longer a device
    assert.deepEqual(page.faults, []);
  },
  async "leaving while the player loads"() {
    const page = await signIn("tomas");
    let letGo;
    await page.route("**/spotify-player.js", async (route) => { await new Promise((done) => { letGo = done; }); await route.continue(); });
    await page.goto(base + track(3));
    await page.getByRole("button", { name: /^Play / }).first().click();
    await page.evaluate(() => window.next.router.push("/privacy"));
    await page.waitForURL(`${base}/privacy`);
    letGo();
    await page.waitForFunction(() => window.Spotify);
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => window.__standInPlayer), undefined, "a player started on a page that does not show it");
  },
  async "player without Premium"() {
    const page = await signIn("noah");
    await page.goto(base + track(3));
    await page.getByRole("button", { name: /^Play / }).first().click();
    await alertSays(page, "Playing music here needs Spotify Premium");
    await expect(page.getByRole("link", { name: "Open Spotify" })).toHaveAttribute("href", `https://open.spotify.com${track(3).replace("/dashboard/tracks", "/track")}`);
    await shot(page, "no-premium");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByText("needs Spotify Premium")).toHaveCount(0);
    const other = await signIn("first");
    await behave("first", { api: { path: "/me/player/play", status: 403 } }); // Spotify does not always say why
    await other.goto(base + track(6));
    await other.getByRole("button", { name: /^Play / }).first().click();
    await alertSays(other, "Spotify refused to play here");
    await shot(other, "play-refused");
    await behave("first", { api: null });
  },
  async "player script blocked, and a phone"() {
    const page = await signIn("tomas", { width: 390, height: 844 });
    await page.route("**/spotify-player.js", (route) => route.abort());
    await behave("tomas", { elsewhere: true });
    await page.goto(base + track(3));
    const player = page.getByRole("region", { name: "Now playing player" });
    await expect(player).toContainText("Playing on Kitchen");
    await shot(page, "phone-elsewhere");
    await page.getByRole("button", { name: /^Play / }).first().click();
    await alertSays(page, "did not load");
  },
  async "follow an artist"() {
    const page = await signIn("worst");
    await page.goto(`${base}/dashboard/artists/${ARTIST}`);
    const button = (name) => page.getByRole("button", { name, exact: true });
    await button("Follow").click();
    await expect(button("Following")).toBeVisible();
    assert.deepEqual((await behave("worst")).follows, [`spotify:artist:${ARTIST}`]);
    await page.reload();
    await button("Following").click();
    await expect(button("Follow")).toBeVisible();
    assert.deepEqual((await behave("worst")).follows, []);
    await behave("worst", { api: { path: "/me/library", status: 403 } });
    await button("Follow").click();
    await expect(page.getByText(SPOTIFY_MESSAGES.not_allowed)).toBeVisible();
    await expect(button("Follow")).toBeVisible();
    await shot(page, "not-allowed");
    await behave("worst", { api: null });
    assert.deepEqual(await Promise.all(["/me/following?type=artist&ids=x", "/me/following/contains?ids=x"].map(async (path) => (await fetch(`${standIn}/v1${path}`, { method: path.includes("contains") ? "GET" : "PUT", headers: { Authorization: "Bearer stand-in-worst~999999" } })).status)), [404, 404]);
  },
  async "friends: asking through the routes"() {
    const [from, to] = await Promise.all([signIn("stranger"), signIn("noah")]);
    const send = (page, address, friendUserId) => page.evaluate(([a, b]) => fetch(`/api/friends/${a}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), [address, { friendUserId }]);
    const state = () => sql(`select status from friendships where user_id='${idOf("stranger")}' and friend_id='${idOf("noah")}'`);
    assert.equal(await send(from, "follow", idOf("noah")), 200);
    assert.equal(state(), "pending");
    assert.equal(await send(from, "follow", "not-an-id"), 400);
    await send(from, "accept", idOf("noah")); // nobody accepts their own request
    assert.equal(state(), "pending");
    assert.equal(await send(to, "accept", idOf("stranger")), 200);
    assert.equal(state(), "accepted");
    assert.equal(await send(to, "accept", idOf("stranger")), 404); // there is nothing left to accept
  },
  async "friends: whoever may not see lists gets no trace of them"() {
    const [maja, stranger] = await Promise.all([signIn("maja"), signIn("stranger")]);
    const address = (key) => { const { name, tag } = accounts.find((a) => a.key === key); return `/dashboard/friends/${encodeURIComponent(name)}/${tag}`; };
    const names = sql("select distinct artist_name from artist_rankings union select distinct track_name from track_rankings").split("\n").filter((name) => name.length > 4);
    /** What a page sends: the first answer and the one for a click inside the app. */
    const sent = async (page, path) => (await Promise.all([{}, { RSC: "1" }].map(async (headers) => (await page.request.get(base + path, { headers })).text()))).join("\n");
    const traces = (text) => [...new Set([...(text.match(/(ART|TRK|ALB)\d{3}StandIn/g) ?? []), ...names.filter((name) => text.includes(name) || text.includes(name.replaceAll("&", "&amp;")))])];
    const asked = ["", "?type=track", "?time_range=medium_term", "?type=track&time_range=long_term"];
    const closed = async (page, key, says) => {
      for (const text of await Promise.all(asked.map((query) => sent(page, address(key) + query)))) {
        assert(text.includes(says), `${key}: the page says "${says}"`);
        assert.deepEqual(traces(text), [], `${key} leaks`);
        assert(!/snapshot|savedAt|number one for you both|on (yours|theirs)/.test(text), `${key}: a count or date leaks`);
      }
      const item = `type=artist&id=${ARTIST}&ids=${ARTIST}&time_range=short_term&user_id=${idOf(key)}`;
      for (const route of ["history", "sparklines", "viewers", "tracks"]) {
        const answer = await page.request.get(`${base}/api/rankings/${route}?${item}`);
        assert([403, 404].includes(answer.status()), `${route} for ${key} answers ${answer.status()}`);
        assert.deepEqual(traces(await answer.text()), []);
      }
    };
    await closed(maja, "tomas", "Keeps the lists private"); // a friend, and still private
    await closed(stranger, "tomas", "Keeps the lists private");
    sql(`delete from friendships where user_id='${idOf("stranger")}'`);
    await closed(stranger, "noah", "Only friends see");
    sql(`insert into friendships(user_id,friend_id,status) values ('${idOf("stranger")}','${idOf("noah")}','pending')`);
    await closed(stranger, "noah", "answered yet"); // asking opens nothing
    for (const query of asked) assert(traces(await sent(stranger, address("iris") + query)).length > 20, "Everyone is everyone who is signed in");
    const waiting = await sent(maja, address("elif"));
    assert(waiting.includes("Accept as friend") && traces(waiting).length > 20, "somebody public who has asked");

    // The list of friends: the number ones of those who show them, and nothing about Tomas
    const first = (key) => sql(`select r.artist_id from snapshots s join artist_rankings r on r.snapshot_id=s.id and r.rank=1 where s.user_id='${idOf(key)}' and s.time_range='short_term' order by s.created_at desc limit 1`).slice(0, 13);
    const ids = (text) => [...new Set(text.match(/ART\d{3}StandIn/g) ?? [])].sort();
    const shown = [...new Set(["noah", "iris", "long", "worst"].map(first))].sort();
    assert.deepEqual(ids(await sent(maja, "/dashboard/friends")), shown);
    assert.deepEqual(ids(await sent(maja, "/dashboard/friends?q=o")), []);
    sql(`update user_profiles set stats_visibility='private' where user_id='${idOf("noah")}'`);
    await closed(maja, "noah", "Keeps the lists private"); // changing one's mind works at once
    assert(!ids(await sent(maja, "/dashboard/friends")).includes(first("noah")));
    sql(`update user_profiles set stats_visibility='followers' where user_id='${idOf("noah")}'`);
  },
  async "friends: asking, accepting and unfriending"() {
    const page = await signIn("maja", { width: 390, height: 844 });
    const button = (name) => page.getByRole("button", { name }), between = (a, b) => sql(`select status from friendships where user_id='${idOf(a)}' and friend_id='${idOf(b)}'`);
    await page.goto(`${base}/dashboard/friends`);
    await button("Accept: Elif Demir").click();
    await expect(button("Accept: Elif Demir")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Elif Demir" })).toBeVisible();
    assert.equal(between("elif", "maja"), "accepted");
    await page.getByRole("searchbox").fill("majken #22");
    await page.keyboard.press("Enter");
    await expect(page.getByText("1 found")).toBeVisible();
    await button("Ask to be friends: Majken Strand").click();
    await expect(button("Take back: Majken Strand")).toBeVisible();
    assert.equal(between("maja", "stranger"), "pending");
    await button("Take back: Majken Strand").click();
    await expect(button("Ask to be friends: Majken Strand")).toBeVisible();
    assert.equal(between("maja", "stranger"), "");
    await page.goto(`${base}/dashboard/friends/Noah%20Berg/1930`);
    await expect(page.getByRole("list", { name: "Noah’s list" }).getByRole("listitem")).toHaveCount(10);
    await button("Unfriend").click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await shot(page, "unfriend");
    await page.route("**/api/friends/unfollow", (route) => route.abort());
    await page.getByRole("alertdialog").getByRole("button", { name: "Unfriend" }).click();
    await alertSays(page, "nothing has changed");
    assert.equal(between("maja", "noah"), "accepted");
    await page.unroute("**/api/friends/unfollow");
    await page.getByRole("alertdialog").getByRole("button", { name: "Unfriend" }).click();
    await expect(page.getByText("Only friends see the lists")).toBeVisible();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    assert.equal(between("maja", "noah"), "");
    assert.deepEqual(page.faults, []);
  },
  async "who sees whose lists"() {
    // What the database itself lets a person read: lists of the owner, how many profiles, and whether the summaries open.
    const sees = (viewer, owner) => sql(`begin; set local request.jwt.claims = '${JSON.stringify(viewer ? { sub: idOf(viewer) } : {})}'; set local role ${viewer ? "authenticated" : "anon"};
      select (select count(*) > 0 from snapshots where user_id='${idOf(owner)}') || ' ' || (select count(*) > 0 from artist_rankings where user_id='${idOf(owner)}') || ' ' || can_view_user_stats('${idOf(owner)}') || ' ' || (select count(*) > 0 from user_profiles); rollback`);
    assert.equal(sees("empty", "iris"), "true true true true", "Everyone is everyone who is signed in");
    assert.equal(sees(null, "iris"), "false false false false", "and nobody else");
    assert.equal(sees("empty", "maja"), "false false false true", "Only friends");
    assert.equal(sees("empty", "tomas"), "false false false true", "Only me");
    assert.equal(sees("tomas", "tomas"), "true true true true", "your own");
  },
  async "who sees whose lists"() {
    // What the database itself lets a person read: lists of the owner, how many profiles, and whether the summaries open.
    const sees = (viewer, owner) => sql(`begin; set local request.jwt.claims = '${JSON.stringify(viewer ? { sub: idOf(viewer) } : {})}'; set local role ${viewer ? "authenticated" : "anon"};
      select (select count(*) > 0 from snapshots where user_id='${idOf(owner)}') || ' ' || (select count(*) > 0 from artist_rankings where user_id='${idOf(owner)}') || ' ' || can_view_user_stats('${idOf(owner)}') || ' ' || (select count(*) > 0 from user_profiles); rollback`);
    assert.equal(sees("empty", "iris"), "true true true true", "Everyone is everyone who is signed in");
    assert.equal(sees(null, "iris"), "false false false false", "and nobody else");
    assert.equal(sees("empty", "maja"), "false false false true", "Only friends");
    assert.equal(sees("empty", "tomas"), "false false false true", "Only me");
    assert.equal(sees("tomas", "tomas"), "true true true true", "your own");
  },
  async "less data in the Personal tier"() {
    const empty = await signIn("empty");
    for (const path of ["/dashboard", "/dashboard/genres", "/profile"]) await empty.goto(base + path);
    const page = await signIn("worst");
    for (const path of ["/dashboard", "/dashboard/artists", "/dashboard/tracks", "/dashboard/albums", "/dashboard/genres", `/dashboard/artists/${ARTIST}`, track(7), "/dashboard/albums/ALB002StandIn000000000", "/profile"]) {
      await page.goto(base + path, { waitUntil: "load" });
      await page.waitForTimeout(1000);
      const text = await page.locator("main").last().innerText();
      assert(!/undefined|NaN|Something went wrong|popularity/i.test(text), `${path}: ${text.slice(0, 300)}`);
    }
    await page.goto(`${base}/dashboard/genres`);
    await page.waitForTimeout(1000);
    const without = (await page.locator("main").last().innerText()).length;
    await shot(page, "genres-personal");
    await behave("worst", { business: true });
    const again = await signIn("worst"); // a new key, so that no answer comes from the page's cache of one minute
    await again.goto(`${base}/dashboard/genres`);
    await again.waitForTimeout(1000);
    assert((await again.locator("main").last().innerText()).length > without + 100, "the Business tier has genres to show");
    await shot(again, "genres-business");
    await behave("worst", { business: false });
    assert.deepEqual([...empty.faults, ...page.faults, ...again.faults], []);
  },
  async "export, privacy and delete data"() {
    await behave("tomas", { elsewhere: false }); // the bar would cover the buttons on a phone
    const page = await signIn("tomas");
    await page.goto(`${base}/profile`);
    for (const format of ["JSON", "CSV"]) {
      const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), page.getByRole("button", { name: `Download ${format}` }).click()]);
      const text = await readFile(await download.path(), "utf8");
      assert(text.length > 10_000 && !/popularity|genres|refresh_token|stand-in-/.test(text), `${format} holds what it should not`);
      if (format === "JSON") assert(JSON.parse(text));
    }

    const visibility = () => sql(`select stats_visibility from user_profiles where user_id='${idOf("tomas")}'`);
    const choosePublic = () => page.getByRole("radio", { name: "Everyone" }).click();
    const policy = (column) => sql(`alter policy "Users can update their own profile" on public.user_profiles using (${column} = (select auth.uid())) with check (${column} = (select auth.uid()))`);
    policy("id"); // the rule as it once was: the row is not the person's by it, and nothing is saved
    await choosePublic();
    await expect(page.getByText("Not saved. Your lists are still seen by only you.")).toBeVisible();
    await expect(page.getByRole("radio", { name: "Only me" })).toBeChecked();
    assert.equal(visibility(), "private");
    await shot(page, "privacy-not-saved");
    policy("user_id");
    await page.reload();
    await choosePublic();
    await expect.poll(visibility).toBe("public");
    await expect(page.getByRole("radio", { name: "Everyone" })).toBeChecked();

    // Leaving before the answer has come: it is not printed as chosen meanwhile, and the failure is told on the next page
    const only = page.getByRole("radio", { name: "Only me" }), address = "**/api/user/privacy";
    await page.route(address, async (route) => { await new Promise((done) => setTimeout(done, 1500)); await route.fulfill({ status: 500, json: {} }); });
    await only.click();
    await expect(page.locator("[data-awaited]")).toHaveText("Only me");
    await expect(only).not.toBeChecked();
    await page.getByRole("link", { name: "Terms" }).click();
    await page.waitForURL(`${base}/terms`);
    await expect(page.getByText("Not saved. Your lists are still seen by everyone who is signed in.")).toBeVisible();
    await shot(page, "privacy-not-saved-elsewhere");
    await page.unroute(address);
    await page.route(address, (route) => route.abort()); // without a network it fails at once
    await page.getByRole("button", { name: "Try again" }).click();
    await page.waitForTimeout(700);
    await expect(page.getByText("Not saved.")).toHaveCount(1);
    await page.unroute(address);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect.poll(visibility).toBe("private");
    await page.goBack();
    await expect(only).toBeChecked();
    // Back to the answer that still holds, while another one is on its way
    await page.route(address, async (route) => { await new Promise((done) => setTimeout(done, 500)); await route.continue(); });
    await choosePublic();
    await only.click();
    await expect(page.locator("[data-awaited]")).toHaveCount(0);
    await expect(only).toBeChecked();
    assert.equal(visibility(), "private");
    await page.unroute(address);

    // A double click on a button opens its sheet and presses nothing in it, wherever the sheet's buttons come to stand
    const before = lists("tomas"), sheet = page.getByRole("alertdialog");
    assert(before > 0);
    for (const [width, height] of [[1440, 900], [1280, 800], [1024, 768], [390, 844]]) {
      await page.setViewportSize({ width, height });
      for (const name of ["Delete lists", "Disconnect", "Delete account"]) {
        await page.getByRole("button", { name, exact: true }).dblclick();
        // Begins the sheet's short wait anew, because this look may come later than a second click
        const closed = await sheet.evaluate((el) => {
          for (const part of el.children) { part.style.animation = "none"; part.getBoundingClientRect(); part.style.animation = ""; }
          return [...el.querySelectorAll("button")].every((button) => getComputedStyle(button).pointerEvents === "none");
        });
        assert(closed, "a button in a sheet that has just come can be pressed by a second click");
        await expect(sheet.locator("button[type=submit]")).toBeDisabled();
        await sheet.getByRole("button", { name: "Cancel" }).click();
        await expect(sheet).toHaveCount(0);
      }
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    assert.equal(lists("tomas"), before);

    await page.getByRole("button", { name: "Delete lists" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("new lists are saved the next morning");
    await page.getByLabel("Type DELETE to confirm").fill("DELETE");
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete all lists" }).click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0, { timeout: 20_000 });
    assert.equal(lists("tomas"), 0);
    await expect(page.getByRole("heading", { name: "No lists saved yet" })).toBeFocused(); // the button is gone
    assert.match(connection("tomas"), /^connected stand-in-refresh/);

    // A disconnect that stops when only the key is gone: closing the sheet must not leave a page that says "connected"
    await page.route("**/api/user/disconnect", (route) => { sql(`delete from spotify_connections where user_id='${idOf("tomas")}'`); return route.fulfill({ status: 500, json: {} }); });
    await page.getByRole("button", { name: "Disconnect" }).click();
    await page.getByLabel("Type DELETE to confirm").fill("DELETE");
    await page.getByRole("button", { name: "Disconnect and delete" }).click();
    await alertSays(sheet, "It stopped before everything was deleted");
    await sheet.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("heading", { name: "Spotify is not connected" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Spotify is not connected" })).toBeFocused();
    await expect(page.getByRole("button", { name: "Disconnect" })).toHaveCount(0); // there is no key left to promise anything about
  },
  async "measuring visits"() {
    const page = await visitor(), vercel = [], measured = () => page.locator("script[src*='_vercel'], script[src*='vercel-scripts']").count();
    page.on("request", (request) => { if (/_vercel|vercel-(scripts|insights)/.test(request.url())) vercel.push(request.url()); });
    const choice = (name) => page.getByRole("radiogroup", { name: "Measure my visits" }).getByRole("radio", { name });
    for (const path of ["/", "/terms", "/privacy"]) {
      await page.goto(base + path, { waitUntil: "networkidle" });
      await expect(page.getByText("May we measure")).toHaveCount(0);
    }
    await expect(choice("Off")).toBeChecked();
    assert.deepEqual([vercel, await measured()], [[], 0], "something of Vercel's loads before anybody turned it on");
    await choice("On").click();
    await expect.poll(measured).toBe(2);
    assert(vercel.length > 0);
    // The settings show the same choice, and off holds on the next page
    await page.goto(`${base}/auth/callback?action=login`);
    await page.click('[data-account="maja"]');
    await page.waitForURL(`${base}/**`, { waitUntil: "commit" });
    await page.goto(`${base}/profile`);
    await expect(choice("On")).toBeChecked();
    await choice("Off").click();
    await expect(choice("Off")).toBeChecked();
    vercel.length = 0;
    await page.goto(`${base}/privacy`, { waitUntil: "networkidle" });
    await expect(choice("Off")).toBeChecked();
    assert.deepEqual([vercel, await measured()], [[], 0]);
  },
  async "the keyboard while something is being done"() {
    // Every answer is made up here, so nothing is deleted. The first one fails, the second one works.
    const safari = await webkit.launch();
    await Promise.all([["Chromium", browser], ["WebKit", safari]].map(async ([name, engine]) => {
      const page = await signIn("worst", undefined, engine);
      let release = [], asked = 0;
      const answers = async (address, works) => { await page.unroute(address); await page.route(address, async (route) => { asked++; await new Promise((done) => release.push(done)); await route.fulfill(works); }); };
      const answer = () => { release.forEach((done) => done()); release = []; };
      const inside = async (when) => assert(await page.evaluate(() => !!document.activeElement.closest("[role=alertdialog]")), `${name}: the focus is outside the sheet ${when}`);
      await page.goto(`${base}/profile`);
      for (const [opener, action, path] of [["Delete lists", "Delete all lists", "delete-data"], ["Disconnect", "Disconnect and delete", "disconnect"], ["Delete account", "Delete my account", "delete-account"]]) {
        const address = `**/api/user/${path}`, open = page.getByRole("button", { name: opener, exact: true });
        await answers(address, { status: 500, json: {} });
        await open.focus();
        await page.keyboard.press("Enter");
        await page.getByLabel("Type DELETE to confirm").fill("DELETE");
        // Enter in the field, then Enter on the button: while it works, tabbing round, pressing again and Escape change nothing
        for (const from of [page.getByLabel("Type DELETE to confirm"), page.getByRole("button", { name: action })]) {
          asked = 0;
          await from.focus();
          await page.keyboard.press("Enter");
          await expect(page.getByRole("button", { name: "Deleting" })).toBeVisible();
          await inside(`while "${opener}" works`);
          for (const key of ["Enter", "Tab", "Enter", "Tab", "Enter", "Tab", "Enter", "Shift+Tab", "Escape"]) { await page.keyboard.press(key); await inside(`after ${key} while "${opener}" works`); }
          assert.equal(asked, 1, `${name}: "${opener}" was sent twice`);
          answer();
          await expect(page.getByRole("alertdialog").getByRole("alert")).toBeFocused();
        }
        const fresh = page.waitForResponse((response) => response.url().includes("/profile?_rsc")); // the page is read again
        await page.keyboard.press("Escape");
        await fresh;
        await expect(page.getByRole("alertdialog")).toHaveCount(0);
        assert(await open.evaluate((button) => button.closest("section").querySelector("h2") === document.activeElement), `${name}: the focus is not at the row of "${opener}"`);

        await answers(address, { json: { done: true } });
        await open.focus();
        await page.keyboard.press("Enter");
        await page.getByLabel("Type DELETE to confirm").fill("DELETE");
        await page.keyboard.press("Enter");
        await expect(page.getByRole("button", { name: "Deleting" })).toBeVisible();
        await inside(`while "${opener}" works`);
        answer();
        if (path === "delete-data") { await expect(page.getByRole("alertdialog")).toHaveCount(0); await expect(page.locator("#lists")).toBeFocused(); }
        else { await expect(page.getByRole("button", { name: "To the start page" })).toBeFocused(); await page.goto(`${base}/profile`); }
      }
      for (const format of ["CSV", "JSON"]) for (const works of [{ status: 500, json: {} }, { json: {} }]) {
        const button = page.getByRole("button", { name: `Download ${format}` });
        await answers("**/api/user/export*", works);
        asked = 0;
        await button.focus();
        await page.keyboard.press("Enter");
        await expect(button).toHaveAttribute("aria-busy", "true");
        await expect(button).toBeFocused();
        await page.keyboard.press("Enter");
        assert.equal(asked, 1, `${name}: ${format} was asked for twice`);
        answer();
        await expect(button).toHaveAttribute("aria-busy", "false");
        await expect(button).toBeFocused();
        await expect(page.getByText("The file could not be made.")).toHaveCount(works.status ? 1 : 0);
      }
    })).finally(() => safari.close());
  },
  async "disconnect with a long history"() {
    const page = await signIn("long");
    const before = lists("long"), took = [];
    assert(before > 500);
    page.on("requestfinished", (request) => { if (/\/api\/user\/(disconnect|delete-data)$/.test(request.url())) took.push(request.timing().responseEnd); });
    await page.goto(`${base}/profile`);
    await page.getByRole("button", { name: "Disconnect", exact: true }).click();
    const from = Date.now();
    await page.getByLabel("Type DELETE to confirm").fill("DELETE");
    await page.getByRole("button", { name: "Disconnect and delete" }).click();
    await expect.poll(() => connection("long")).toBe(""); // the key goes first, so nothing is collected meanwhile
    await expect(page.getByRole("button", { name: "Deleting" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Cancel" })).toBeDisabled(); // it is too late for that
    await page.keyboard.press("Escape");
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expect.poll(() => lists("long")).toBeLessThan(before);
    await page.reload(); // stopped half-way
    assert(lists("long") > 0);
    await expect(page.getByRole("button", { name: "Disconnect", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Delete lists" }).click(); // takes the rest
    await page.getByLabel("Type DELETE to confirm").fill("DELETE");
    await page.getByRole("button", { name: "Delete all lists" }).click();
    await expect(page.getByRole("heading", { name: "No lists saved yet" })).toBeFocused({ timeout: 120_000 });
    assert.equal(lists("long"), 0);
    console.log(`     ${before} snapshots in ${Math.round((Date.now() - from) / 1000)} s, slowest request ${Math.round(Math.max(...took))} ms`);
  },
  async disconnect() {
    const page = await signIn("elif");
    await expect.poll(() => lists("elif"), { timeout: 20_000 }).toBeGreaterThan(0);
    await page.goto(`${base}/profile`);
    await page.getByRole("button", { name: "Disconnect", exact: true }).click();
    await shot(page, "disconnect");
    await page.getByLabel("Type DELETE to confirm").fill("DELETE");
    await page.getByRole("button", { name: "Disconnect and delete" }).click();
    await page.getByRole("button", { name: "To the start page" }).click();
    await page.waitForURL(`${base}/`);
    assert.equal(connection("elif"), "");
    assert.equal(lists("elif"), 0);
    assert.equal(sql(`select count(*) from artist_listening_stats where user_id='${idOf("elif")}'`), "0");
    assert.deepEqual((await page.context().cookies()).filter((c) => /spotify-key|auth-token/.test(c.name)), []);

    const late = await signIn("elif"); // one tab saves today's three lists while another disconnects
    const saved = late.waitForResponse((response) => response.url().endsWith("/api/snapshot"), { timeout: 30_000 });
    await expect.poll(() => lists("elif"), { timeout: 20_000, intervals: [50] }).toBeGreaterThan(0);
    assert(lists("elif") < 3, "all lists were saved before the disconnect could begin");
    assert.deepEqual(await late.evaluate(() => fetch("/api/user/disconnect", { method: "POST" }).then((response) => response.json())), { done: true });
    await saved;
    assert.equal(lists("elif"), 0);
    assert.equal(sql(`select count(*) from artist_listening_stats where user_id='${idOf("elif")}'`), "0");

    const back = await signIn("elif");
    assert.equal(new URL(back.url()).pathname, "/dashboard");
    assert.match(connection("elif"), /^connected stand-in-refresh/);

    await back.goto(`${base}/profile`); // and the account itself
    await back.getByRole("button", { name: "Delete account" }).click();
    await back.getByLabel("Type DELETE to confirm").fill("delete");
    await back.getByRole("button", { name: "Delete my account" }).click();
    await back.getByRole("button", { name: "To the start page" }).click();
    await back.waitForURL(`${base}/`);
    assert.equal(sql(`select (select count(*) from auth.users where id='${idOf("elif")}') + (select count(*) from spotify_connections where user_id='${idOf("elif")}') + (select count(*) from snapshots where user_id='${idOf("elif")}')`), "0");
    assert.deepEqual((await back.context().cookies()).filter((c) => /spotify-key|auth-token/.test(c.name)), []);
  },
};

for (const { key } of accounts) await behave(key, { token: null, api: null, disallows: null, elsewhere: false }); // left over from a run that failed
const only = option("only");
const chosen = Object.entries(flows).filter(([name]) => !only || name.includes(only));
let failed = 0;
async function run([name, flow]) {
  const from = Date.now();
  try { await flow(); console.log(`PASS ${name} (${((Date.now() - from) / 1000).toFixed(1)} s)`); }
  catch (error) { failed++; console.log(`FAIL ${name}\n  ${error.stack.split("\n").filter((l) => !l.includes("node_modules")).slice(0, 12).join("\n  ")}`); }
}
// The friends first and one by one: they look at accounts that the others change and delete.
while (chosen.some(([name]) => name.startsWith("friends"))) await run(chosen.splice(chosen.findIndex(([name]) => name.startsWith("friends")), 1)[0]);
// Then three at a time: each flow has an account of its own, and one browser shares the processor.
await Promise.all(Array.from({ length: 3 }, async () => { while (chosen.length) await run(chosen.shift()); }));
await Promise.all(browser.contexts().map((context) => context.unrouteAll({ behavior: "ignoreErrors" }))); // pictures may still be on their way
await browser.close();
console.log(outside.size ? `STOPPED OUTSIDE REQUESTS:\n  ${[...outside].join("\n  ")}` : "No request left this computer.");
process.exitCode = failed || outside.size ? 1 : 0;
