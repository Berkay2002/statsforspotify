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
import { accounts, streamingHistory } from "./history.mjs";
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
/** Nothing may sound from our page: no player script of Spotify's, and no sound or video of our own. */
const sounds = new Set();
async function visitor(viewport = { width: 1280, height: 900 }, engine = browser) {
  const context = await engine.newContext({ viewport, serviceWorkers: "block", isMobile: viewport.width < 700, hasTouch: viewport.width < 700, acceptDownloads: true });
  await context.route((url) => !["localhost", "127.0.0.1"].includes(url.hostname) && url.protocol.startsWith("http"), async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "i.scdn.co") return route.fulfill({ response: await context.request.get(standIn + url.pathname) });
    outside.add(url.origin + url.pathname); return route.abort();
  });
  await context.addInitScript(() => {
    const make = document.createElement.bind(document);
    document.createElement = (name, ...rest) => { if (/^(audio|video)$/i.test(name)) console.error("SOUND: made", name); return make(name, ...rest); };
    window.Audio = function Audio() { console.error("SOUND: new Audio"); };
    new MutationObserver(() => { if (document.querySelector("audio, video")) console.error("SOUND: in the page"); }).observe(document, { childList: true, subtree: true });
  });
  const page = await context.newPage();
  page.on("request", (request) => { if (/spotify-player|sdk\.scdn\.co/.test(request.url())) sounds.add(request.url()); });
  page.on("console", (message) => { if (message.text().startsWith("SOUND")) sounds.add(`${message.text()} on ${page.url()}`); });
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

const barOf = (page) => page.getByRole("region", { name: "Your Spotify" });
const songAt = (n) => `https://open.spotify.com${track(n).replace("/dashboard/tracks", "/track")}`;
const asksOf = async (key) => (await behave(key)).calls["GET /me/player"] ?? 0;
/** As if the person comes back to the page from another one. */
const look = (page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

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
  async "somebody new joins"() {
    // Their account and profile are made by the database, before our own code runs: a fault there refuses every new person and nobody else
    const id = idOf("first"), before = sql(`select display_name from user_profiles where user_id='${id}'`);
    sql(`delete from auth.users where id='${id}'; insert into auth.users(id, email, raw_user_meta_data) values ('${id}', 'first@example.test', '{"name":"${before}"}')`);
    assert.match(sql(`select display_name || '#' || discriminator || ' ' || stats_visibility from user_profiles where user_id='${id}'`), new RegExp(`^${before}#\\d{4} followers$`));
    const page = await signIn("first");
    assert.equal(new URL(page.url()).pathname, "/dashboard");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("This is where your history starts", { timeout: 25_000 });
    await expect.poll(() => lists("first"), { timeout: 25_000 }).toBe(3);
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
    await page.getByRole("link", { name: "Connect again" }).first().click();
    await page.click('[data-account="iris"]');
    await page.waitForURL(`${base}/dashboard`);
    assert.match(connection("iris"), /^connected stand-in-refresh-iris~/);

    const age = () => sql(`select now() - connected_at < interval '1 minute' from spotify_connections where user_id='${idOf("iris")}'`);
    sql(`update spotify_connections set connected_at = now() - interval '5 months 10 days' where user_id='${idOf("iris")}'`);
    assert.equal(age(), "f");
    await page.goto(`${base}/profile`);
    await shot(page, "connect-before");
    await expect(page.getByRole("heading", { name: /^Spotify is connected until \d+ [A-Z]/ })).toBeVisible();
    await page.getByRole("link", { name: "Connect again" }).first().click();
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
    await expect(page.getByRole("link", { name: /^Play .* on Spotify$/ }).first()).toBeVisible();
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
    await expect(page.getByRole("link", { name: /^Play / }).first()).toBeVisible();
    await behave("maja", { api: null });
  },
  async player() {
    await behave("stranger", { open: ["kitchen", "phone"] });
    const page = await signIn("stranger"), player = barOf(page);
    const button = (name) => player.getByRole("button", { name, exact: true });
    const state = async () => (await behave("stranger")).playing;
    await page.goto(base + track(3));
    const start = page.getByRole("button", { name: /^Play / }).first(), name = (await start.getAttribute("aria-label")).slice(5);
    await expect(player).toHaveCount(0); // silence shows no bar
    const fill = () => start.evaluate((button) => getComputedStyle(button).backgroundColor), filled = await fill();
    await start.hover();
    await page.waitForTimeout(300); // the colour has changed by then
    assert.equal(await fill(), filled, "the main button loses its colour under the mouse");
    await start.click();
    await expect(player).toContainText(name);
    assert.equal((await state()).device, "phone", "a song may not start on a speaker by itself");
    await shot(page, "playing");
    await button("Pause").click();
    await expect.poll(async () => (await state()).is_playing).toBe(false);
    await page.waitForTimeout(600); // the buttons rest a moment after a press
    await page.getByRole("button", { name: `Play ${name}` }).first().press("Space"); // the song's own button goes on where it stopped
    await expect.poll(async () => (await state()).is_playing).toBe(true);
    await expect(button("Pause")).toBeVisible();

    const box = await player.locator(".player-band").boundingBox(); // at two thirds, where there is only band
    await page.mouse.click(box.x + box.width * 0.66, box.y + box.height / 2);
    await expect.poll(async () => { const { item, progress_ms: at } = await state(); return Math.round(at / item.duration_ms * 10); }).toBe(7);
    await expect(player.getByRole("slider", { name: "Seek" })).toBeEnabled();
    await button("Next").click();
    await expect(player).not.toContainText(name);
    await expect.poll(async () => (await state()).item.name).not.toBe(name);

    const skips = async () => (await behave("stranger")).calls["POST /me/player/next"] ?? 0;
    for (const pause of [250, 400]) {
      const skipped = await skips();
      for (let press = 0; press < 4; press++) { await button("Next").click(); await page.waitForTimeout(pause); }
      await expect.poll(skips, { message: "every press on Next is a song" }).toBe(skipped + 4);
    }

    await expect(player).not.toContainText("On Test phone"); // no news while it is the phone in the hand
    await expect(button("Show more")).toHaveAttribute("aria-expanded", "false");
    await button("Show more").press("Enter");
    await expect(button("Show less")).toBeFocused();
    await expect(player).toContainText("On Test phone");
    await page.keyboard.press("Escape");
    await expect(button("Show more")).toBeFocused();
    await button("Show more").press("Enter");
    await expect(player.getByRole("slider", { name: "Volume" })).toHaveCount(0); // a phone keeps that for its own buttons
    await behave("stranger", { plays: 7, disallows: { skipping_next: true } }); // started in Spotify itself, on the speaker
    await look(page);
    await expect(player).toContainText("On Kitchen");
    await expect(player).toContainText((await state()).item.name);
    await expect(button("Next")).toHaveAttribute("aria-disabled", "true");
    await player.getByRole("slider", { name: "Volume" }).fill("20");
    await expect.poll(async () => (await state()).volume).toBe(20);
    await shot(page, "opened");
    await behave("stranger", { disallows: null });
    await button("Show less").click();
    await expect(player).toContainText("On Kitchen"); // on a speaker the closed bar says so too

    await behave("stranger", { plays: "advert" });
    await look(page);
    await expect(player).toContainText("Advert");
    await page.waitForTimeout(1000); // what was already asked
    const asks = await asksOf("stranger");
    await page.waitForTimeout(4000);
    assert((await asksOf("stranger")) <= asks + 1, "an advert has no length, and is no reason to ask faster"); // one of the usual, slow ones may fall in here

    await button("Show more").click();
    await button("Put away").press("Enter");
    await expect(player).toHaveCount(0);
    await expect(page.locator("#main")).toBeFocused();
    await page.getByRole("button", { name: "Majken Strand" }).click();
    await page.getByRole("menuitem", { name: "Show what’s playing" }).click();
    await expect(player).toBeVisible();
    await button("Show more").click();
    await button("Put away").click();
    await behave("stranger", { plays: null }); // it falls silent meanwhile
    await page.getByRole("button", { name: "Majken Strand" }).click();
    await page.getByRole("menuitem", { name: "Show what’s playing" }).click();
    await expect(page.getByText("Nothing is playing in your Spotify")).toBeVisible();
    await expect(player).toHaveCount(0);
    await behave("stranger", { plays: 7 });
    await look(page);
    await button("Show more").click();
    await button("Put away").click();
    await start.click(); // and the next song brings it back
    await expect(player).toContainText(name);
    await page.waitForTimeout(600);
    const count = async (command) => (await behave("stranger")).calls[`PUT /me/player/${command}`] ?? 0, plays = await count("play"), pauses = await count("pause");
    await page.getByRole("button", { name: `Pause ${name}` }).dblclick(); // is one press
    await page.waitForTimeout(1500);
    assert.deepEqual([await count("play") - plays, await count("pause") - pauses, (await state()).is_playing], [0, 1, false]);
    await start.click();
    await expect(button("Pause")).toBeVisible();
    if (option("norenew") === undefined) { // a new key by itself
      await behave("stranger", { expire: true });
      await page.waitForTimeout(600);
      await button("Pause").click();
      await expect.poll(async () => (await state()).is_playing).toBe(false);
      await expect(player.getByRole("alert")).toHaveCount(0);
    }
    await page.goto(`${base}/dashboard/artists/${ARTIST}`); // an artist is started as a whole
    await page.getByRole("button", { name: /^Play / }).first().click();
    await expect.poll(async () => (await state()).item.artists[0].id).toBe(ARTIST);

    await page.evaluate(() => window.next.router.push("/privacy")); // no bar there, so no questions either
    await page.waitForURL(`${base}/privacy`);
    const asked = async () => Object.entries((await behave("stranger")).calls).filter(([call]) => call.includes("/me/player"));
    let before = [];
    await expect.poll(async () => { const last = JSON.stringify(before); before = await asked(); return JSON.stringify(before) === last; }, { intervals: [700] }).toBe(true); // what was already on its way
    await look(page);
    await page.waitForTimeout(1000);
    assert.deepEqual(await asked(), before, "Spotify is still asked after the page was left");
    assert.equal((await state()).is_playing, true, "leaving the page may not stop anybody's music");
    assert.deepEqual(page.faults, [], "errors in the page");
  },
  async "player and notices at every size"() {
    await behave("empty", { open: ["kitchen"], plays: 7 });
    const page = await signIn("empty"), other = await signIn("empty"), faults = [], button = (page, name) => barOf(page).getByRole("button", { name, exact: true });
    sql(`update spotify_connections set connected_at = now() - interval '5 months 10 days' where user_id='${idOf("empty")}'`); // so that one notice waits
    await page.goto(`${base}/dashboard/tracks`);
    await expect(barOf(page)).toBeVisible();
    const notices = page.locator(".dock > .toast");
    await page.evaluate(() => window.dispatchEvent(Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt: async () => {} }))); // and this is the other
    await expect(notices).toHaveCount(2, { timeout: 10_000 });
    /** What is wrong with everything that floats, as a person sees it. `isLow`: there is no room for all of the opened player, so it scrolls inside itself. `noTop`: nor for the top bar. */
    const wrong = (page, isLow, noTop) => page.evaluate(([isLow, noTop]) => {
      const found = [], all = (selector) => [...document.querySelectorAll(selector)].filter((element) => element.checkVisibility() && element.getBoundingClientRect().width);
      const box = (element) => element.getBoundingClientRect(), widthOf = (text) => { const letters = document.createRange(); letters.selectNodeContents(text); return box(letters).width; }, nameOf = (element) => element.ariaLabel || element.textContent.trim() || element.className;
      const inside = (a, b) => a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
      const screen = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }, player = document.querySelector(".player"), isWhole = player.scrollHeight <= player.clientHeight + 1;
      const parts = all(`${noTop ? "" : ".top-bar, "}.dock > .toast, .player, .floating-bar`), says = (a, b) => `${a.className} lies over ${b.className}`;
      for (const [n, a] of parts.entries()) {
        if (!inside(box(a), screen)) found.push(`${a.className} goes outside the screen`);
        for (const b of parts.slice(n + 1)) { const x = box(a), y = box(b); if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1) found.push(says(b, a)); }
      }
      const bar = all(".floating-bar")[0];
      if (bar && Math.abs(box(bar).width - box(player).width) > 1) found.push(`the player is ${Math.round(box(player).width)} px wide and the bar ${Math.round(box(bar).width)}`);
      if (!isWhole && !isLow) found.push("a part of the player is cut off");
      for (const text of all(".player-band > .player-names > p")) if (getComputedStyle(text).overflow !== "visible" && (widthOf(text) > box(text).width || text.scrollHeight > text.clientHeight + 1)) found.push(`"${text.textContent}" is cut`);
      const inFocus = document.activeElement, isSeen = (element) => { // its middle and its corners, and nothing on them
        const { left, right, top, bottom } = box(element), x = (left + right) / 2, y = (top + bottom) / 2;
        return [[x, y], [left + 3, y], [right - 3, y], [x, top + 3], [x, bottom - 3]].every(([x, y]) => element.contains(document.elementFromPoint(x, y)));
      };
      for (const key of all(`.dock :is(button, a)${noTop ? "" : ", .user-button"}`)) if ((isWhole || key === inFocus || !player.contains(key)) && !isSeen(key)) found.push(`"${nameOf(key)}" is cut or covered`);
      if (!player.contains(inFocus)) found.push(`the keyboard is at ${nameOf(inFocus).slice(0, 40)}`);
      if (inFocus.matches(".player-expand")) { // its ring is 6 px broad and may touch neither the names nor Pause
        const letters = Math.min(...all(".player-band > .player-names > p").map((text) => { const range = document.createRange(); range.selectNodeContents(text); return box(range).left; })); // not their boxes, which leave room for the tail of a letter
        const ring = box(inFocus).left + parseFloat(getComputedStyle(inFocus, "::after").left), icon = box(document.querySelector("button.player-play svg"));
        if (!(ring + 6 <= letters && (ring >= icon.right || box(inFocus).right <= icon.left + 1))) found.push("the ring of the keyboard lies over the names or Pause");
      }
      if (isWhole) {
        const mark = box(document.querySelector(".player-link .spotify-icon")), free = Math.min(box(player).bottom - mark.bottom, mark.top - box(player).top, box(document.querySelector(".player-link .cover")).left - mark.right);
        if (free < 10) found.push(`Spotify's mark has ${free} px of free room`);
      }
      return found;
    }, [isLow, noTop]);
    const LOW = ["360x225 100", "844x390 200", "390x844 200"]; // where the opened player may scroll inside itself
    const NO_TOP = ["360x225 100 opened", "844x390 200 closed", "360x225 100 closed a message", "390x844 200 opened a message"]; // the player needs its height, or the page is scrolled down to the bar
    const everySize = async (page, waiting) => {
      for (const [width, height, zoom = 100] of [[320, 700], [360, 225], [390, 844], [390, 844, 200], [600, 900], [616, 900], [640, 360], [667, 375], [726, 900], [740, 360], [744, 1133], [768, 1024], [768, 1024, 200], [844, 390], [844, 390, 200], [1440, 900]]) {
        const size = `${width}x${height} ${zoom}`;
        await page.setViewportSize({ width, height });
        await page.evaluate((size) => { document.documentElement.style.fontSize = `${size}%`; }, zoom);
        for (const [press, state] of [["Show more", "opened"], ["Show less", "closed"]]) {
          await button(page, press).press("Enter");
          await page.waitForTimeout(state === "opened" ? 600 : 350); // the labels of the bar are back after a scroll, and the opened player takes every press
          for (const fault of await wrong(page, LOW.includes(size), NO_TOP.some((no) => no === `${size} ${state}` || no === `${size} ${state} ${waiting}`))) faults.push(`${size} %, ${state}, ${waiting}: ${fault}`);
          await shot(page, `${state}-${width}x${height}-${zoom}-${waiting}`);
        }
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
    };
    const withNotices = async () => {
      for (const waiting of [2, 1, 0]) {
        await everySize(page, `${waiting} waiting`);
        if (waiting) await notices.first().getByRole("button", { name: "Close" }).click();
        await expect(notices).toHaveCount(Math.max(0, waiting - 1));
      }
    };
    const withMessage = async () => {
      await other.addInitScript(() => localStorage.setItem("connection-notice-closed", String(Date.now())));
      await other.goto(`${base}/dashboard/tracks`);
      await behave("empty", { api: { path: "/me/player/next", status: 502 } });
      await button(other, "Next").click();
      await alertSays(other, "Spotify did not do that");
      await everySize(other, "a message");
    };
    await Promise.all([withNotices(), withMessage()]);
    await behave("empty", { api: null });
    await page.setViewportSize({ width: 844, height: 390 }); // here the bar stands below the screen
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await page.mouse.move(400, 250);
    await expect.poll(async () => { await page.mouse.wheel(0, 400); return page.evaluate(() => document.querySelector(".player").getBoundingClientRect().bottom <= innerHeight + 1); }, { message: "the wheel over the page brings the bar" }).toBe(true);
    for (const fault of faults) console.log(`  ${fault}`);
    assert.equal(faults.length, 0, "faults in what floats, listed above");
  },
  async "every sign on the player with a mouse"() {
    await behave("empty", { open: ["kitchen"], plays: 7 });
    const page = await signIn("empty"), player = barOf(page), seeks = async () => (await behave("empty")).calls["PUT /me/player/seek"] ?? 0;
    await page.goto(`${base}/dashboard/tracks`);
    await expect(player).toBeVisible();
    const song = `https://open.spotify.com/track/${(await behave("empty")).playing.item.id}`, ink = ".player-band > ";
    /** Presses where a sign is drawn, whatever lies there, and says how the pointer looked. */
    const press = async (selector, dx = 0, dy = 0) => {
      const { x, y, width, height } = await page.locator(selector).first().boundingBox(), at = [x + width / 2 + dx, y + height / 2 + dy];
      const cursor = await page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, at);
      await page.mouse.click(...at);
      return cursor;
    };
    const opens = async (selector) => { const [other] = await Promise.all([page.context().waitForEvent("page"), press(selector)]); await other.close(); assert(outside.delete(song), `${selector} leads to the song at Spotify`); };
    const less = player.getByRole("button", { name: "Show less" }), more = player.getByRole("button", { name: "Show more" });
    for (const [width, height] of [[768, 1024], [844, 390], [1024, 768], [1440, 900], [1920, 1080]]) {
      const at = `at ${width}x${height}`, before = await seeks();
      await page.setViewportSize({ width, height });
      for (const [dx, dy] of [[0, 0], [-21, -21], [21, 21]]) { // 44 px to press
        assert.equal(await press(`${ink}.player-time svg`, dx, dy), "pointer", `the pointer on the arrow ${at}`);
        await expect(less, `the arrow opens the player ${at}`).toBeFocused();
        assert.equal(await press(".player-less svg"), "pointer");
        await expect(more).toBeFocused();
      }
      const { volume } = (await behave("empty")).playing, isOneRow = width > 960;
      const arrow = await page.locator(`${ink}.player-time svg`).boundingBox(), middle = [arrow.x + arrow.width / 2, arrow.y + arrow.height / 2];
      for (const [dx, dy] of [[0, 0], [-15, -15], [15, 15], [-15, 15], [15, -15]]) { // twice on the drawn arrow: only Show less may take the second press
        await page.mouse.dblclick(middle[0] + dx, middle[1] + dy);
        if (isOneRow) await expect(more, `a double press on the arrow ${at}`).toBeFocused();
        else { await page.waitForTimeout(100); await less.press("Enter"); } // there the second press meets nothing
      }
      await press(`${ink}.player-names .player-name`); // the name opens it as well
      await expect(less).toBeVisible();
      for (const text of [".player-names .player-name", ".player-names .player-by", ".player-names .player-where", ".player-time span:first-child", ".player-time span + span"]) assert.equal(await press(ink + text), "default", `the pointer on ${text} ${at}`);
      await expect(less, `words do nothing ${at}`).toBeVisible();
      assert.equal((await behave("empty")).playing.volume, volume, `the arrow is not the volume ${at}`);
      await page.waitForTimeout(550); // from now on every button takes a press
      const under = await page.evaluate((spot) => document.elementFromPoint(...spot).closest("button, input")?.getAttribute("aria-label"), middle);
      assert(isOneRow ? under === "Show less" : under !== "Put away", `${under} lies where the arrow was ${at}`);
      await press(".player-volume svg");
      await expect.poll(async () => (await behave("empty")).playing.volume).toBe(volume ? 0 : 60);
      await opens(".player-link svg");
      await opens(".player-link .cover");
      await press(".player-less svg");
      await expect(more).toBeVisible();
      for (const text of [".player-time span:first-child", ".player-time span + span"]) assert.equal(await press(ink + text), "default", `the pointer on ${text} ${at}`);
      await opens(".player-link svg");
      await opens(".player-link .cover");
      await page.waitForTimeout(500); // a slider waits a moment before it tells Spotify
      assert.equal(await seeks(), before, `only the slider moves the song ${at}`);
      assert.equal(await press(`${ink}.player-names`, width / 4), "ew-resize", `the pointer on the bare band ${at}`);
      await expect.poll(seeks).toBe(before + 1);
    }
    await expect(more).toHaveCount(1); // the arrow is no second button for the keyboard or a screen reader
  },
  async "closing the notices"() {
    const page = await signIn("empty", { width: 390, height: 844 });
    sql(`update spotify_connections set connected_at = now() - interval '5 months 10 days' where user_id='${idOf("empty")}'`); // a sign-in starts them again
    await page.goto(`${base}/dashboard/tracks`);
    await expect(page.getByRole("region", { name: "Connection to Spotify" })).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt: async () => {} })));
    const install = page.getByRole("region", { name: /^Install / });
    await expect(page.locator(".dock > .toast")).toHaveCount(2, { timeout: 10_000 });
    await expect(install).toBeHidden(); // one at a time
    await page.getByRole("button", { name: "Close", exact: true }).press("Enter");
    await expect(install.getByRole("button", { name: "Close" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(install).toHaveCount(0);
    await expect(page.locator("#main")).toBeFocused();
  },
  async "play without a device"() {
    const page = await signIn("tomas", { width: 390, height: 844 }), started = async () => (await behave("tomas")).calls["PUT /me/player/play"], before = await started();
    await page.goto(base + track(3));
    const link = page.getByRole("link", { name: /^Play .* on Spotify$/ }).first();
    await expect(link).toHaveAttribute("target", "_blank");
    const [other] = await Promise.all([page.context().waitForEvent("page"), link.click()]);
    await other.close();
    assert(outside.delete(songAt(3)), "the song opens in Spotify");
    assert.equal(await started(), before);
    await behave("tomas", { open: ["laptop"] }); // Spotify is opened meanwhile, and known on return
    await look(page);
    await page.getByRole("button", { name: /^Play / }).first().click();
    await expect(barOf(page)).toBeVisible();
    await shot(page, "phone-playing");

    await page.waitForTimeout(600);
    await page.getByRole("button", { name: /^Pause / }).first().click();
    await expect.poll(async () => (await behave("tomas")).playing.is_playing).toBe(false);
    await page.waitForTimeout(1200); // until the page has seen the pause
    await page.route("**/api/spotify/player/now", async (route) => { await page.waitForTimeout(1500); await route.continue(); }); // so the message is there before the page knows more
    await behave("tomas", { open: [] }); // Spotify is closed, and then the song's button goes on
    await page.getByRole("button", { name: /^Play / }).first().click();
    await alertSays(page, "Spotify did not start it");
    await expect(page.getByRole("link", { name: "Open in Spotify", exact: true })).toHaveAttribute("href", songAt(3));
    await page.getByRole("button", { name: "Close", exact: true }).press("Enter");
    await expect(barOf(page).getByRole("button", { name: /^(Play|Pause)$/ })).toBeFocused();
    await expect(barOf(page)).toHaveCount(0); // now it knows, and the bar goes with the keyboard in it
    await expect(page.locator("#main")).toBeFocused();
    await expect(link).toBeVisible();
    await page.unroute("**/api/spotify/player/now");

    await behave("tomas", { open: ["kitchen"], plays: 3, stopped: true }); // a speaker that somebody left hours ago is not in use
    await look(page);
    await page.waitForTimeout(1000);
    await expect(link).toBeVisible();
    await behave("tomas", { open: ["kitchen", "phone"], plays: 3, stopped: true });
    await look(page);
    await page.getByRole("button", { name: /^Play / }).first().click();
    await expect.poll(async () => { const { is_playing, device } = (await behave("tomas")).playing; return [is_playing, device]; }).toEqual([true, "phone"]);
  },
  async "play without Premium"() {
    await behave("noah", { open: ["phone"] });
    const page = await signIn("noah");
    await page.goto(base + track(3));
    await page.getByRole("button", { name: /^Play / }).first().click();
    await alertSays(page, "Playing from here needs Spotify Premium");
    await expect(page.getByRole("link", { name: "Open in Spotify" })).toHaveAttribute("href", songAt(3));
    await shot(page, "no-premium");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByText("needs Spotify Premium")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /^Play .* on Spotify$/ }).first()).toBeVisible(); // from now on a link
    await behave("noah", { plays: 5 }); // still seen, but not steered
    await look(page);
    await expect(barOf(page).getByRole("button", { name: "Pause" })).toHaveAttribute("aria-disabled", "true");
  },
  async "play while Spotify is slow or fails"() {
    await behave("first", { open: ["phone"] });
    const page = await signIn("first");
    await page.goto(base + track(6));
    const start = page.getByRole("button", { name: /^Play / }).first();
    await expect(start).toBeVisible();
    await behave("first", { slow: 1500 });
    await start.click();
    await expect(page.getByRole("button", { name: /^Starting / })).toBeVisible({ timeout: 300 }); // answers at once
    await expect(barOf(page)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("button", { name: /^Starting / })).toHaveCount(0);
    await behave("first", { slow: 9000 }); // longer than the page waits, and it starts all the same
    await page.goto(base + track(11));
    await page.getByRole("button", { name: /^Play / }).first().click();
    await expect(barOf(page)).toContainText((await page.getByRole("button", { name: /^Starting / }).getAttribute("aria-label")).slice(9), { timeout: 15_000 });
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(0);
    await behave("first", { slow: 0 });

    await page.goto(base + track(12));
    await expect(page.getByRole("button", { name: /^Play / }).first()).toBeVisible();
    await page.route("**/api/spotify/player/**", (route) => route.abort());
    await page.getByRole("button", { name: /^Play / }).first().click();
    await alertSays(page, "Spotify is not answering");
    await page.unroute("**/api/spotify/player/**");
    await page.getByRole("button", { name: "Close", exact: true }).focus();
    await behave("first", { plays: 12 }); // it started after all, so the message was untrue
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(0, { timeout: 20_000 });
    await expect(barOf(page).getByRole("button", { name: "Pause" })).toBeFocused(); // the message goes with the keyboard in it

    for (const [n, rule] of [[7, { status: 403 }], [8, { status: 502 }], [9, { status: 404, reason: "NO_ACTIVE_DEVICE" }]]) {
      await behave("first", { api: { path: "/me/player/play", ...rule } });
      await page.goto(base + track(n));
      await page.getByRole("button", { name: /^Play / }).first().click();
      await alertSays(page, "Spotify did not start it");
      await expect(page.getByRole("link", { name: "Open in Spotify", exact: true })).toHaveAttribute("href", songAt(n));
    }
    await shot(page, "did-not-start");

    await behave("first", { api: { path: "/me/player", status: 429, reason: "QUOTA_EXCEEDED", retryAfter: 1 } });
    await page.goto(base + track(10));
    await expect(page.getByRole("link", { name: /^Play .* on Spotify$/ }).first()).toBeVisible();
    await page.waitForTimeout(1500);
    const asked = async () => (await behave("first")).calls["GET /me/player"], before = await asked();
    await look(page);
    await page.waitForTimeout(1500);
    assert.equal(await asked(), before, "no more questions once the quota is used up");
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(0); // nobody asked for it, so nobody is told
    await behave("first", { api: null });
  },
  async "a press opens a band, and the next its page, never Spotify"() {
    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      const page = await signIn("long", viewport), band = page.locator(".col[data-last] .lane:not(.lane-broad):visible").first(), title = page.locator("#follow-title");
      page.on("popup", () => assert.fail("a press opened another tab"));
      for (const part of [".lane-name", ".cover"]) {
        await page.goto(`${base}/dashboard?type=artist&time_range=short_term`, { waitUntil: "networkidle" });
        const name = (await band.locator(".lane-name > span").first().innerText()).trim(), same = page.locator(".col[data-last] .lane:visible").filter({ has: page.getByText(name, { exact: true }) }).first();
        const press = async () => { const { x, y, width, height } = await same.locator(part).boundingBox(); await page.mouse.click(x + width / 2, y + height / 2); };
        await expect(title).not.toHaveText(name);
        await press(); await expect(title).toHaveText(name); assert.match(page.url(), /\/dashboard\?/);
        await press(); await page.waitForURL(/\/dashboard\/artists\/./); await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
        for (const back of ["goBack", "reload"]) { await page[back]({ waitUntil: "networkidle" }); await expect(title, `${back}: the same one is followed`).toHaveText(name); }
      }
      await page.goto(`${base}/dashboard?type=artist&time_range=short_term`, { waitUntil: "networkidle" });
      await band.getByRole("link").focus();
      await page.keyboard.press("Enter"); await expect(page.locator(".lane-broad a:focus")).toHaveAttribute("aria-expanded", "true");
      await page.keyboard.press("Enter"); await page.waitForURL(/\/dashboard\/artists\/./);
      await page.goto(`${base}/dashboard/tracks`, { waitUntil: "networkidle" }); await page.locator(".rank-row-picture:visible").nth(2).click(); await page.waitForURL(/\/dashboard\/tracks\/./);
      await page.goto(`${base}/dashboard/albums`, { waitUntil: "networkidle" }); await page.locator(".lead-picture:visible").click(); await page.waitForURL(/\/dashboard\/albums\/./);
      // The rest of a list opens below the line, and the page stays where it is
      for (const path of ["/dashboard", "/dashboard/artists"]) {
        await page.goto(base + path, { waitUntil: "networkidle" });
        const rest = page.locator(".more-rows summary"), y = () => page.evaluate(() => scrollY);
        await page.mouse.move(viewport.width / 2, 300); await page.mouse.wheel(0, 9000); await page.waitForTimeout(500);
        const before = await y(), { x, y: top, height } = await rest.boundingBox();
        await page.mouse.click(x + 60, top + height / 2);
        await expect(page.locator(".more-rows li a:focus")).toHaveCount(1); await page.waitForTimeout(200);
        assert.ok(Math.abs(await y() - before) < 2, `${path} at ${viewport.width} went from ${before} to ${await y()}`);
      }
      await page.context().close();
    }
  },
  async "follow an artist"() {
    const page = await signIn("worst");
    await page.goto(`${base}/dashboard/artists/${ARTIST}`);
    const button = (name) => page.getByRole("button", { name, exact: true });
    await expect(button("Follow")).toBeEnabled();
    await button("Follow").focus();
    await page.keyboard.press("Enter");
    await expect(button("Following")).toBeFocused(); // also while it waited: a disabled button would have lost the keyboard
    assert.deepEqual((await behave("worst")).follows, [`spotify:artist:${ARTIST}`]);
    // When Spotify cannot say whether they follow, no button says the wrong thing
    await behave("worst", { api: { path: "/me/library/contains", status: 503 } });
    const asked = page.waitForResponse((response) => response.url().endsWith("/follow"));
    await page.reload();
    await (await asked).finished();
    await expect(button("Follow")).toHaveCount(0);
    await behave("worst", { api: null });
    await page.reload();
    await button("Following").click();
    await expect(button("Follow")).toBeVisible();
    assert.deepEqual((await behave("worst")).follows, []);
    await behave("worst", { api: { path: "/me/library", status: 403 } });
    await button("Follow").click();
    await expect(page.locator("#main").getByText(SPOTIFY_MESSAGES.not_allowed)).toBeVisible();
    await expect(button("Follow")).toBeVisible();
    await shot(page, "not-allowed");
    await behave("worst", { api: null });
    assert.deepEqual(await Promise.all(["/me/following?type=artist&ids=x", "/me/following/contains?ids=x"].map(async (path) => (await fetch(`${standIn}/v1${path}`, { method: path.includes("contains") ? "GET" : "PUT", headers: { Authorization: "Bearer stand-in-worst~999999" } })).status)), [404, 404]);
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
    await page.goto(`${base}/dashboard/genres`); // Spotify sends none, and what old lists still hold is not shown either
    await expect(page.getByText("Spotify does not send genres to this app")).toBeVisible();
    await expect(page.locator(".genre")).toHaveCount(0);
    const none = await signIn("noah");
    await none.goto(`${base}/dashboard/genres`);
    await expect(none.getByText("Spotify does not send genres to this app")).toBeVisible();
    await shot(none, "genres-personal");
    await behave("noah", { business: true });
    const again = await signIn("noah"); // a new key, so that no answer comes from the page's cache of one minute
    await again.goto(`${base}/dashboard/genres`);
    await expect(again.locator(".genre").first()).toBeVisible();
    await shot(again, "genres-business");
    await behave("noah", { business: false });
    assert.deepEqual([...empty.faults, ...page.faults, ...none.faults, ...again.faults], []);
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
          for (const wait of el.getAnimations({ subtree: true })) wait.cancel();
          el.style.display = "none"; el.getBoundingClientRect(); el.style.display = "";
          return [...el.querySelectorAll("button")].every((button) => { const { left, top, width, height } = button.getBoundingClientRect(); return !button.contains(document.elementFromPoint(left + width / 2, top + height / 2)); });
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
  async "earlier lists from Spotify's file"() {
    // Two Decembers with a year behind them, long before this account's own lists
    const year = new Date().getUTCFullYear(), rows = streamingHistory(Date.UTC(year - 4, 10, 10), Date.UTC(year - 1, 0, 8)), user = `user_id='${idOf("stranger")}'`;
    const page = await signIn("stranger"), file = page.getByLabel("Spotify’s file"), fault = page.locator(".settings-fault");
    const choose = (content, name = "Streaming_History_Audio.json") => file.setInputFiles({ name, mimeType: "application/octet-stream", buffer: Buffer.from(content) });
    await page.waitForLoadState();
    await page.goto(`${base}/profile`);
    await expect(page.getByRole("heading", { name: "Your years before this" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Take them out" })).toHaveCount(0);
    const before = lists("stranger"), ranks = () => sql(["artist", "track", "album"].map((kind) => `(select count(*) from ${kind}_rankings where ${user})`).join(" || ' ' || ").replace(/^/, "select ")), ranksBefore = ranks();

    await choose("%PDF", "My receipt.pdf");
    await expect(fault).toContainText("can’t be read");
    await choose(JSON.stringify([{ endTime: "2024-01-01 12:00", artistName: "A", trackName: "B", msPlayed: 200_000 }]));
    await expect(fault).toContainText("Extended streaming history");

    // The database refuses the last kind of ranks: no list is left without them, and the same file goes on afterwards
    sql("revoke insert on album_rankings from authenticated");
    try {
      await choose(JSON.stringify(rows));
      await expect(fault).toContainText("It stopped before everything was saved", { timeout: 30_000 });
    } finally { sql("grant insert on album_rankings to authenticated"); }
    assert.equal(lists("stranger"), before);
    assert.equal(ranks(), ranksBefore);
    await choose(JSON.stringify(rows));
    await expect(page.getByText("Your earlier lists are here")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("heading", { name: `Your lists begin in December ${year - 4}` })).toBeVisible();
    await expect(fault).toHaveCount(0);
    const after = lists("stranger");
    assert(after > before + 100, `${after - before} lists`);
    assert.equal(sql(`select count(*) from snapshots s where ${user} and not exists (select from artist_rankings where snapshot_id=s.id and rank=1)`), "0", "a list without a number one");
    await choose(JSON.stringify(rows));
    await expect(page.getByText("These lists were here already")).toBeVisible({ timeout: 30_000 });
    assert.equal(lists("stranger"), after);

    // Lists of somebody else's making are refused
    const send = (lists) => page.evaluate(async (lists) => (await fetch("/api/user/past", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lists }) })).status, lists);
    const fine = { range: "short_term", day: "2019-01-03", tracks: [track(1).split("/").pop()], artists: [] };
    for (const wrong of [null, [], [{ ...fine, day: `${year + 1}-01-03` }], [{ ...fine, range: "ever" }], [{ ...fine, tracks: ["../me"] }], Array(41).fill(fine)]) assert.equal(await send(wrong), 400, JSON.stringify(wrong)?.slice(0, 90));

    await page.goto(`${base}/dashboard/artists?time_range=long_term`);
    const years = page.getByRole("region", { name: "Number one of each year" });
    assert.deepEqual(await years.locator(".rank-row-rank").allInnerTexts(), [String(year - 2), String(year - 3)]);
    await shot(page, "years");
    await page.goto(`${base}/dashboard/artists?time_range=short_term`);
    await expect(years).toHaveCount(0);

    await page.goto(`${base}/profile`);
    await page.getByRole("button", { name: "Take them out" }).click();
    await page.getByLabel("Type DELETE to confirm").fill("DELETE");
    await page.getByRole("alertdialog").getByRole("button", { name: "Take them out" }).click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "Your years before this" })).toBeFocused(); // the button is gone
    assert.equal(lists("stranger"), before);
    assert.equal(ranks(), ranksBefore);
  },
  async "a wrong address"() {
    const page = await visitor(), wrong = ["/dashboard/nope", "/dashboard/artists/a/b"];
    for (const path of wrong) { await page.goto(base + path); assert.equal(new URL(page.url()).pathname, "/", `${path} while signed out`); }
    for (const [who, path, frame] of [[page, "/nope", 0], ...wrong.map((path) => [null, path, 1])]) {
      const at = who ?? await signIn("maja"), answer = await at.goto(base + path);
      assert.equal(answer.status(), 404, path);
      await expect(at.getByRole("heading", { level: 1 })).toHaveText("This page is not on any list");
      await expect(at.locator(".frame")).toHaveCount(frame); // the app's own bars, or the public one
      await expect(at.getByRole("link", { name: "Your artists" })).toHaveCount(0); // a part of the start page, where it would not lead
    }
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
  async "friends: asking through the routes"() {
    // Not "stranger": this page stays open and asks what plays, and the player's flow counts those questions
    const [from, to] = await Promise.all([signIn("empty"), signIn("noah")]);
    const send = (page, address, friendUserId) => page.evaluate(([a, b]) => fetch(`/api/friends/${a}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), [address, { friendUserId }]);
    const state = () => sql(`select status from friendships where user_id='${idOf("empty")}' and friend_id='${idOf("noah")}'`);
    assert.equal(await send(from, "follow", idOf("noah")), 200);
    assert.equal(state(), "pending");
    assert.equal(await send(from, "follow", "not-an-id"), 400);
    await send(from, "accept", idOf("noah")); // nobody accepts their own request
    assert.equal(state(), "pending");
    assert.equal(await send(to, "accept", idOf("empty")), 200);
    assert.equal(state(), "accepted");
    assert.equal(await send(to, "accept", idOf("empty")), 404); // there is nothing left to accept
  },
  async "friends: whoever may not see lists gets no trace of them"() {
    const [maja, stranger] = await Promise.all([signIn("maja"), signIn("stranger")]);
    const address = (key) => { const { name, tag } = accounts.find((a) => a.key === key); return `/dashboard/friends/${encodeURIComponent(name)}/${tag}`; };
    const names = sql("select distinct artist_name from artist_rankings union select distinct track_name from track_rankings").split("\n").filter((name) => name.length > 4);
    /** What a page sends: the first answer and the one for a click inside the app. */
    const sent = async (page, path) => (await Promise.all([{}, { RSC: "1" }].map(async (headers) => (await page.request.get(base + path, { headers })).text()))).join("\n");
    const traces = (text) => [...new Set([...(text.match(/(ART|TRK|ALB)\d{3}StandIn/g) ?? []), ...names.filter((name) => text.includes(name) || text.includes(name.replaceAll("&", "&amp;")))])];
    const asked = ["", "?type=track", "?time_range=medium_term", "?type=track&time_range=long_term", "?day=2026-01-01", `?item=${ARTIST}`, `?with=${idOf("iris")}`, `?with=${idOf("noah")}&item=${ARTIST}&day=2026-01-01`];
    const closed = async (page, key, says) => {
      for (const text of await Promise.all(asked.map((query) => sent(page, address(key) + query)))) {
        assert(text.includes(says), `${key}: the page says "${says}"`);
        assert.deepEqual(traces(text.replaceAll(ARTIST, "")), [], `${key} leaks`); // the address asked for that one
        assert(!/snapshot|savedAt|number one for you both|on (yours|theirs)/.test(text), `${key}: a count or date leaks`);
      }
      const item = `type=artist&id=${ARTIST}&ids=${ARTIST}&time_range=short_term&user_id=${idOf(key)}`;
      for (const route of ["history", "sparklines", "viewers", "tracks"]) {
        const answer = await page.request.get(`${base}/api/rankings/${route}?${item}`);
        assert([403, 404].includes(answer.status()), `${route} for ${key} answers ${answer.status()}`);
        assert.deepEqual(traces(await answer.text()), []);
      }
    };
    await closed(maja, "tomas", "Keeps their lists private"); // a friend, and still private
    await closed(stranger, "tomas", "Keeps their lists private");
    sql(`delete from friendships where user_id='${idOf("stranger")}'`);
    await closed(stranger, "noah", "Only friends see");
    sql(`insert into friendships(user_id,friend_id,status) values ('${idOf("stranger")}','${idOf("noah")}','pending')`);
    await closed(stranger, "noah", "answered yet"); // asking opens nothing
    for (const query of asked.slice(0, 5)) assert(traces(await sent(stranger, address("iris") + query)).length > 20, "Everyone is everyone who is signed in");
    const waiting = await sent(maja, address("elif"));
    assert(waiting.includes("Accept: Elif Demir") && traces(waiting).length > 20, "somebody public who has asked");

    // The list of friends: the number ones of those who show them, and nothing about Tomas
    const first = (key) => sql(`select r.artist_id from snapshots s join artist_rankings r on r.snapshot_id=s.id and r.rank=1 where s.user_id='${idOf(key)}' and s.time_range='short_term' order by s.created_at desc limit 1`).slice(0, 13);
    const ids = (text) => [...new Set(text.match(/ART\d{3}StandIn/g) ?? [])].sort();
    const shown = [...new Set(["noah", "iris", "long", "worst"].map(first))].sort();
    assert.deepEqual(ids(await sent(maja, "/dashboard/friends")), shown);
    assert.deepEqual(ids(await sent(maja, "/dashboard/friends?q=o")), []);

    // Beside a friend stands only another friend with open lists. Everybody else is as if no one had been asked for.
    const plain = traces(await sent(maja, address("iris"))).sort();
    for (const key of ["tomas", "stranger", "elif"]) {
      const text = await sent(maja, `${address("iris")}?with=${idOf(key)}`), name = accounts.find((a) => a.key === key).name;
      assert.deepEqual(traces(text).sort(), plain, `with=${key} changes the page`);
      assert(!text.includes(name), `with=${key} gives the name away`);
    }
    assert.notDeepEqual(traces(await sent(maja, `${address("iris")}?with=${idOf("noah")}`)).sort(), plain, "a friend with open lists does stand there");

    // All of you: nobody whose lists are closed, not even as a number
    const together = "/dashboard/friends/together", all = await sent(maja, together);
    for (const name of ["Noah", "Iris", "Long", "Wolfeschlegelsteinhausenbergerdorff"]) assert(all.includes(name));
    for (const gone of ["Tomas", idOf("tomas"), "Elif", idOf("elif"), "Majken"]) assert(!all.includes(gone), `${gone} is in the picture of all`);
    assert(/--n:5\b/.test(all), "five lists, and no column for anybody who isn’t there");
    assert.deepEqual(traces(await sent(stranger, together)), [], "without friends there is nothing");
    assert((await sent(await signIn("empty"), together)).includes("It takes two friends"), "and neither is there for somebody without a list");
    // A guess at somebody's number does not give the name away
    const guess = await sent(stranger, "/dashboard/friends/Guess/0058");
    assert(!guess.includes("Tomas"));

    // Your own page says who sees it, and shows a person with closed lists what others see: nothing
    assert((await sent(maja, address("maja"))).includes("Only friends see this"));
    const tomas = await signIn("tomas"), own = await sent(tomas, address("tomas"));
    assert(own.includes("Only you see your lists"));
    assert.deepEqual(traces(own), []);

    sql(`update user_profiles set stats_visibility='private' where user_id='${idOf("noah")}'`);
    await closed(maja, "noah", "Keeps their lists private"); // changing one's mind works at once
    assert(!(await sent(maja, together)).includes("Noah"));
    assert.deepEqual(traces(await sent(maja, `${address("iris")}?with=${idOf("noah")}`)).sort(), plain);
    assert(!ids(await sent(maja, "/dashboard/friends")).includes(first("noah")));
    sql(`update user_profiles set stats_visibility='followers' where user_id='${idOf("noah")}'`);
  },
  async "friends: asking, accepting and unfriending"() {
    const page = await signIn("maja", { width: 390, height: 844 });
    await page.addInitScript(() => localStorage.setItem("pwa-install-dismissed", "true")); // its timer woke a page that Next 16.2 had left stuck, and so hid the fault
    const button = (name) => page.getByRole("button", { name }), between = (a, b) => sql(`select status from friendships where user_id='${idOf(a)}' and friend_id='${idOf(b)}'`);
    await page.goto(`${base}/dashboard/friends`);
    const focused = () => page.evaluate(() => document.activeElement.textContent), said = page.locator("#friend-said");
    await expect(page.locator("#main").getByText("Friends see all your saved lists")).toBeVisible();
    await button("Accept: Elif Demir").press("Enter");
    await expect(button("Accept: Elif Demir")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Elif Demir" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Elif Demir" })).toBeFocused(); // the keyboard goes on from the new friend
    await expect(page.getByText("You are friends now")).toBeVisible();
    assert.equal(between("elif", "maja"), "accepted");
    // Five friends with open lists: everybody has a column
    await page.goto(`${base}/dashboard/friends/together`);
    await expect(page.getByRole("heading", { name: "All of you" })).toBeVisible();
    assert.deepEqual(await page.locator(".all-heads > *").evaluateAll((all) => all.map((one) => one.firstChild.textContent)), ["You", "Elif", "Iris", "Long", "Noah", "Wolfeschlegelsteinhausenbergerdorff-Montgomery"]);
    await page.goto(`${base}/dashboard/friends`);
    // The field keeps the focus, and the answer comes in a region that was there before
    const field = page.getByRole("searchbox"), told = page.locator("#friend-said + [role=status]");
    await expect(told).toHaveCount(1); // the page may still be on its way in
    await told.evaluate((element) => { element.before = true; });
    await field.fill("majken #22");
    await page.keyboard.press("Enter");
    await expect(told).toHaveText("1 found: majken #22");
    await expect(field).toBeFocused();
    assert(await told.evaluate((element) => element.before));
    await field.fill("nobody at all");
    await page.keyboard.press("Enter");
    await expect(told).toHaveText("Nobody goes by that name: nobody at all");
    await page.getByRole("link", { name: "All friends" }).click();
    await expect(field).toHaveValue("");
    await page.goBack();
    await expect(field).toHaveValue("nobody at all");
    await field.fill("majken #22");
    await page.keyboard.press("Enter");
    // Asking is done in one place, on the person's page. The search leads there and says how things stand.
    await expect(button(/Majken Strand/)).toHaveCount(0);
    await page.getByRole("link", { name: "Majken Strand" }).click();
    const list = page.locator(".two-lanes"), before = (await list.boundingBox()).y;
    await button("Ask to be friends: Majken Strand").press("Enter");
    await expect(button("Take back your request: Majken Strand")).toBeInViewport();
    await expect(page.locator(".friend-answer")).toContainText("Asked");
    assert.ok(Math.abs((await list.boundingBox()).y - before) < 1, "the lists stay where they are");
    await expect.poll(focused).toBe("Majken Strand"); // the button is gone, and the keyboard goes on from the person
    await expect(said).toHaveText("Asked");
    assert.equal(between("maja", "stranger"), "pending");
    await page.goto(`${base}/dashboard/friends?q=majken`);
    await expect(page.locator(".friend-one")).toHaveText("Asked");
    await page.getByRole("link", { name: "Majken Strand" }).click();
    await button("Take back your request: Majken Strand").click();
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
    await expect.poll(focused).toBe("Noah Berg");
    assert.equal(between("maja", "noah"), "");
    // A request that is taken back while the page is open
    sql(`insert into friendships(user_id,friend_id,status) values ('${idOf("noah")}','${idOf("maja")}','pending')`);
    await page.goto(`${base}/dashboard/friends`);
    sql(`delete from friendships where user_id='${idOf("noah")}' and friend_id='${idOf("maja")}'`);
    await button("Accept: Noah Berg").click();
    await expect(page.getByText("This request has been taken back")).toBeVisible();
    await expect(button("Accept: Noah Berg")).toHaveCount(0);
    sql(`insert into friendships(user_id,friend_id,status) values ('${idOf("noah")}','${idOf("maja")}','accepted')`);
    assert.deepEqual(page.faults, []);
  },
  async "friends: any day"() {
    const page = await signIn("maja", { width: 390, height: 844 }), iris = `${base}/dashboard/friends/Iris%20Okafor/7702`;
    const day = () => new URL(page.url()).searchParams.get("day"), slider = page.getByRole("slider", { name: "Day" });
    const list = () => page.getByRole("list", { name: "Iris’s list" }).getByRole("listitem").allInnerTexts();
    const requests = [];
    await page.goto(iris);
    await expect(slider).toHaveAttribute("aria-valuetext", /^(Today|Latest), \d+ of \d+ in common$/);
    const today = await list();
    page.on("request", (request) => { if (/friends|rest|rankings/.test(request.url()) && !request.headers()["next-router-prefetch"]) /* the rows further down fetch their pages ahead */ requests.push(request.url()); });
    const track = page.locator(".day-track");
    await track.scrollIntoViewIfNeeded();
    const box = await track.boundingBox(), middle = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.95, middle);
    await page.mouse.down();
    for (let x = 0.95; x > 0.3; x -= 0.05) await page.mouse.move(box.x + box.width * x, middle);
    await page.mouse.up();
    await expect.poll(day).toMatch(/^\d{4}-\d\d-\d\d$/);
    await page.waitForTimeout(800); // a slow computer may still be on its way there
    const [there, then] = [day(), await list()];
    assert.notDeepEqual(then, today);
    assert.deepEqual(requests, [], "the days are already here");
    await page.reload();
    assert.equal(day(), there);
    await expect.poll(list, "the day survives a reload").toEqual(then);
    await page.getByRole("link", { name: /^Most in common: / }).click();
    await expect.poll(day).not.toBe(there);
    await expect(page.getByRole("link", { name: /^Most in common: / }), "the day that is shown has no link to itself").toHaveCount(0);
    const said = await page.getByText(/^Most in common: /).innerText(), most = await slider.getAttribute("aria-valuetext");
    assert.equal(most.replace(/^(.+), \d+ of \d+ in common$/, "Most in common: $1"), said);
    await expect(page.locator(".two-shared")).toHaveText(most.split(", ")[1]);
    // Taking the grip by its date and letting go again changes nothing. An arrow on it, 44 px broad, goes to the saved day before or after
    const gripped = async (at) => { const { x, y, width, height } = await page.locator(".day-grip").boundingBox(); await page.mouse.click(x + (at < 0 ? width + at : at), y + height / 2); await page.waitForTimeout(400); return Number(await slider.inputValue()); };
    const was = Number(await slider.inputValue()), { width: broad } = await page.locator(".day-grip").boundingBox();
    assert.equal(await gripped(broad / 2), was);
    assert.deepEqual([await gripped(5), await gripped(42), await gripped(-5), await gripped(-42), await gripped(-5)], [was - 1, was - 2, was - 1, was, was + 1], "the arrows");
    await page.mouse.click(box.x + 20, middle, { button: "right" });
    assert.equal(await gripped(broad / 2), was + 1, "another button does not repeat the arrow");
    // Dragged by an arrow, it follows the finger as anywhere else
    const { x, y } = await page.locator(".day-grip").boundingBox();
    await page.mouse.move(x + 10, y + 20); await page.mouse.down(); await page.mouse.move(x - 90, y + 20, { steps: 4 }); await page.mouse.up();
    assert(Number(await slider.inputValue()) < was - 1, "dragged by an arrow");
    await slider.press("End");
    await expect.poll(day).toBe(null);
    await slider.press("ArrowLeft");
    await expect.poll(day).not.toBe(null);
    // Another list, period or person keeps the day, and so does the way back from another page
    const kept = day(), shown = await slider.inputValue();
    await page.getByRole("link", { name: "Songs", exact: true }).last().click();
    await page.waitForURL(`${base}/dashboard/tracks`);
    await page.goBack();
    await expect(slider).toHaveValue(shown);
    assert.equal(day(), kept);
    await page.locator("#main").getByRole("link", { name: "Songs", exact: true }).click();
    await expect(page).toHaveURL(/type=track/);
    assert.equal(day(), kept);
    const chosen = page.locator('[role="menuitem"][aria-current]');
    await page.getByRole("button", { name: /Choose another list/ }).click();
    await expect(chosen).toHaveText(["You"]);
    await page.getByRole("menuitem", { name: "Noah Berg" }).click();
    await expect(page).toHaveURL(/with=/);
    assert.equal(day(), kept);
    await page.getByRole("button", { name: /^Noah’s. Choose another list/ }).click();
    await expect(chosen).toHaveText(["Noah Berg"]);
    await page.keyboard.press("Escape");
    await page.goto(`${iris}?day=nonsense&item=nonsense&with=nonsense`);
    await expect.poll(list).toEqual(today);
    // Who had it first, reached from a row, and the way back
    await page.goto(`${iris}?time_range=medium_term&item=ART007StandIn000000000`);
    await expect(page.getByRole("heading", { name: /^You had Ferro Norte 3.months before Iris$/ })).toBeVisible();
    await page.getByRole("link", { name: "Iris’s list" }).click();
    await expect(page.getByRole("heading", { name: "Iris Okafor" })).toBeVisible();
    // When a pause in your lists hides the day it came, nothing is said: the song has a page of its own
    const song = `${iris}?type=track&time_range=short_term&item=TRK057StandIn000000000`;
    await page.goto(song);
    await expect(page.getByRole("heading", { name: /^You had Desk Lamp Romance .*before Iris$/ })).toBeVisible();
    const came = (key) => sql(`select min(created_at)::date from snapshots where id in (select snapshot_id from track_rankings where track_id='TRK057StandIn000000000' and user_id='${idOf(key)}') and time_range='short_term'`);
    sql(`delete from snapshots where user_id='${idOf("maja")}' and time_range='short_term' and created_at between date '${came("maja")}' - 20 and date '${came("iris")}' + 20`);
    await page.goto(song);
    await page.waitForURL(/\/dashboard\/tracks\/TRK057/);
    await expect(page.getByRole("heading", { name: /Desk Lamp Romance/ }).first()).toBeVisible();
    assert.deepEqual(page.faults, []);
  },
  async "friends: every frame between two days is whole"() {
    const page = await signIn("noah");
    /** Looks at every frame: each band one line as broad in its bend as at its ends, each name in its own place or on its band, and none half under another. */
    const film = () => page.evaluate(() => {
      const seen = window.seen = { frames: 0, moving: 0, breadths: 0, shapes: new Set(), wrong: new Set() };
      const look = () => {
        if (window.seen !== seen) return;
        seen.frames++;
        const depth = Number(document.querySelector(".two-time").style.getPropertyValue("--depth")), half = (document.querySelector(".two-lanes").clientHeight / depth - 5) / 2;
        for (const path of document.querySelectorAll(".two-lanes path")) {
          if (!/^M[^MZ]+$/.test(path.getAttribute("d"))) seen.wrong.add(`a band in pieces: ${path.getAttribute("d")}`);
          if (path.matches(".gap") || !path.checkVisibility() || !path.getAttribute("d").includes("C") || seen.shapes.has(path.getAttribute("d"))) continue;
          seen.shapes.add(path.getAttribute("d"));
          // At right angles to its middle: there at 85 % of its breadth, gone at 115 %
          const screen = path.getScreenCTM(), long = path.getTotalLength(), at = (part) => path.getPointAtLength(long * part).matrixTransform(screen);
          for (let part = 0.2; part < 0.85; part += 0.1) {
            const [a, b, c] = [at(part - 0.005), at(part), at(part + 0.005)], step = Math.hypot(c.x - a.x, c.y - a.y);
            for (const side of [-1, 1]) for (const share of [0.85, 1.15]) {
              const x = b.x - (side * share * half * (c.y - a.y)) / step, y = b.y + (side * share * half * (c.x - a.x)) / step;
              if (y < 0 || y >= innerHeight) continue;
              seen.breadths++;
              if (document.elementsFromPoint(x, y).includes(path) !== share < 1) seen.wrong.add(`a band ${share < 1 ? "too thin" : "too broad"} in its bend: ${path.getAttribute("d")}`);
            }
          }
        }
        for (const side of document.querySelectorAll(".two-side")) {
          const lanes = [...side.children].map((lane) => ({ name: lane.innerText, value: lane.value - 1, still: lane.matches(".unprinted"), at: Number(lane.style.transform.match(/calc\(([\d.]+)/)[1]) * depth, seen: getComputedStyle(lane.lastElementChild).opacity === "1" }));
          if (lanes.some(({ at }) => Math.abs(at - Math.round(at)) > 0.02)) seen.moving++;
          for (const lane of lanes) if (lane.still && !lanes.some((other) => !other.still && Math.abs(other.at - other.value) > 0.02) && Math.abs(lane.at - lane.value) > 0.02) seen.wrong.add(`${lane.name} is not at its place`);
          lanes.filter(({ seen }) => seen).forEach((one, i, all) => { for (const other of all.slice(i + 1)) if (Math.abs(one.at - other.at) < 0.95) seen.wrong.add(`${one.name} half under ${other.name}`); });
        }
        requestAnimationFrame(look);
      };
      look();
    });
    for (const reducedMotion of ["no-preference", "reduce"]) for (const [width, height] of [[1440, 900], [390, 844]]) {
      const at = `${width}, ${reducedMotion}`;
      await page.emulateMedia({ reducedMotion });
      await page.setViewportSize({ width, height });
      await page.goto(`${base}/dashboard/friends/Maja%20Lindqvist/0417`);
      await page.locator(".two-lane").first().waitFor();
      const box = await page.locator(".day-track").boundingBox(), y = box.y + 20, slider = page.getByRole("slider", { name: "Day" }), last = await slider.inputValue();
      await film();
      for (let i = 0; i < 8; i++) { await slider.press("ArrowLeft"); await page.waitForTimeout(i % 2 ? 40 : 300); } // some while the last is still on its way
      await page.mouse.click(box.x + box.width * 0.3, y); // far
      await page.waitForTimeout(300);
      await page.mouse.move(box.x + box.width * 0.3, y); await page.mouse.down();
      for (let i = 1; i <= 50; i++) { await page.mouse.move(box.x + box.width * (0.3 + 0.004 * i), y); await page.waitForTimeout(16); } // slowly
      for (let i = 1; i <= 30; i++) { await page.mouse.move(box.x + box.width * (0.5 + 0.03 * Math.sin(i)), y); await page.waitForTimeout(16); } // back and forth
      await page.mouse.up();
      await page.waitForTimeout(400);
      const { frames, moving, breadths, wrong } = await page.evaluate(() => ({ ...seen, wrong: [...seen.wrong].slice(0, 5) }));
      assert(frames > 50 && (await slider.inputValue()) !== last, `${frames} frames at ${at}`);
      assert(breadths > 300, `${breadths} breadths at ${at}`);
      assert.deepEqual(wrong, [], at);
      assert(reducedMotion === "reduce" ? moving === 0 : moving > 10, `${moving} frames move at ${at}`);
      // There and back again, and at rest: the list of a day is the one it was
      await slider.press("End");
      for (const key of ["ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight"]) {
        await slider.press(key);
        await expect.poll(() => page.locator(".two-side").evaluateAll((sides) => { const depth = Number(document.querySelector(".two-time").style.getPropertyValue("--depth")); return sides.flatMap((side) => [...side.children].filter((lane) => Math.abs(Number(lane.style.transform.match(/calc\(([\d.]+)/)[1]) * depth - lane.value + 1) > 0.02).map((lane) => lane.innerText)); }), `out of place after ${key} at ${at}`).toEqual([]);
      }
    }
  },
  async "friends: names with signs in them"() {
    const name = (now) => sql(`update user_profiles set display_name='${now}' where user_id='${idOf("iris")}'`);
    const page = await signIn("maja"), guest = await visitor();
    try {
      for (const odd of ["100% Real", "50%", "100%ab", "AC/DC", "Ça%2Fé", "🎸🎶", "山田 太郎", "a?b#c", "%41"]) {
        name(odd);
        const opened = async (on) => {
          await on.waitForURL(`${base}/dashboard/friends/${encodeURIComponent(odd)}/7702`, { waitUntil: "commit" });
          await expect(on.getByRole("heading", { level: 1 })).toHaveText(odd);
          await expect(on).toHaveTitle(new RegExp(`^${odd.replace(/[?%]/g, "\\$&")}(,|$)`));
        };
        await page.goto(`${base}/dashboard/friends`);
        await page.locator('#main a[href$="/7702"]').first().click();
        await opened(page);
        await guest.context().clearCookies();
        await guest.goto(page.url());
        await guest.goto(`${base}/auth/callback?action=login`);
        await guest.click('[data-account="maja"]');
        await opened(guest);
      }
      // The longest name in the menu of lists stays on the smallest screen
      const small = await signIn("maja", { width: 320, height: 640 });
      await small.goto(`${base}/dashboard/friends/Noah%20Berg/1930`);
      await small.getByRole("button", { name: /Choose another list/ }).click();
      const longest = small.getByRole("menuitem", { name: /Wolfeschlegel/ });
      await longest.scrollIntoViewIfNeeded();
      for (const part of [small.getByRole("menu"), longest]) {
        const box = await part.boundingBox();
        assert(box.x >= 0 && box.x + box.width <= 320 && box.y >= 0 && box.y + box.height <= 641, JSON.stringify(box));
      }
      assert(await longest.evaluate((item) => item.scrollWidth <= item.clientWidth), "the whole name");
    } finally { name("Iris Okafor"); }
  },
  async "friends: months, and a phone on its side"() {
    const page = await signIn("maja", { width: 1280, height: 844 });
    /** The months that are printed, and those that touch each other or lie under the grip. */
    const months = () => page.evaluate(() => {
      const grip = document.querySelector(".day-grip").getBoundingClientRect(), printed = [], bad = [];
      for (const el of document.querySelectorAll(".day-name")) {
        const range = document.createRange(); range.selectNodeContents(el);
        const word = range.getBoundingClientRect(), box = el.getBoundingClientRect();
        if (box.width < 1 || word.top > box.top + box.height / 2) continue; // it did not fit, and stands on the line that is cut off
        if (printed.length && word.left < printed.at(-1).right + 3) bad.push(`${printed.at(-1).text} and ${el.textContent}`);
        if (word.left < box.left || word.right > box.right) bad.push(`${el.textContent} is cut`);
        if (word.right > grip.left && word.left < grip.right) bad.push(`${el.textContent} under the grip`);
        printed.push({ left: word.left, right: word.right, text: el.textContent });
      }
      for (const edge of document.querySelectorAll(".day-edge")) {
        const { left, width } = edge.getBoundingClientRect(), under = width && printed.find((word) => word.left < left + width && word.right > left);
        if (under) bad.push(`${under.text} runs into the next field`);
      }
      return { bad, printed: printed.length };
    });
    for (const at of ["Iris%20Okafor/7702", "Noah%20Berg/1930", "Long%20History/0003"]) {
      await page.goto(`${base}/dashboard/friends/${at}`);
      await page.locator(".day-grip").waitFor();
      for (const size of [100, 200]) for (const width of [320, 390, 768, 1280, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        await page.evaluate((size) => { document.documentElement.style.fontSize = `${size}%`; }, size);
        for (const key of ["Home", "End"]) {
          await page.getByRole("slider", { name: "Day" }).press(key);
          await page.waitForTimeout(250); // the grip glides there
          const { bad, printed } = await months();
          assert.deepEqual(bad, [], `${at} at ${width}, ${size} %, ${key}`);
          if (width >= 1280 && size === 100) assert(printed > 5, `months at ${width}`);
        }
      }
      await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
    }
    for (const at of ["Iris%20Okafor/7702", "Wolfeschlegelsteinhausenbergerdorff-Montgomery/9999"]) for (const [width, height] of [[844, 390], [932, 430], [740, 360]]) {
      await page.setViewportSize({ width, height });
      await page.goto(`${base}/dashboard/friends/${at}`);
      const seen = () => page.locator(".two-side:not(.two-yours) .two-name").evaluateAll((names) => names.filter((name) => {
        const { left, width, top, bottom } = name.getBoundingClientRect();
        return [top + 2, bottom - 2].every((y) => y > 0 && y < innerHeight && document.elementFromPoint(left + width / 2, y)?.closest(".two"));
      }).length);
      await expect.poll(seen, `${at} at ${width} x ${height}`).toBeGreaterThanOrEqual(2);
      for (const top of [80, 120, 160, 200, 240]) {
        await page.keyboard.press("Shift"); // an address opened again goes back to its place until a person does something
        await page.evaluate((top) => scrollTo({ top, behavior: "instant" }), top);
        await expect.poll(seen, `${at} at ${width} x ${height}, ${top} down`).toBeGreaterThanOrEqual(4);
      }
    }
  },
  async "friends: a long name chosen, the date, and the keyboard"() {
    const page = await signIn("maja"), iris = `${base}/dashboard/friends/Iris%20Okafor/7702`;
    for (const [width, height] of [[320, 844], [390, 844], [768, 1024], [844, 390], [1440, 900]]) {
      const at = `at ${width} x ${height}`;
      await page.setViewportSize({ width, height });
      // The tabs stay under the finger, whether you two share a number one in that period or not
      const tabs = [];
      for (const [range, shared] of [["short", 0], ["medium", 1]]) {
        await page.goto(`${iris}?time_range=${range}_term`);
        await expect(page.locator(".two-lane").first()).toBeVisible();
        await expect(page.locator(".friend-same")).toHaveCount(shared);
        tabs.push(await page.locator(".friend-head .tabs a").evaluateAll((all) => all.map((one) => { const { left, top } = one.getBoundingClientRect(); return [Math.round(left), Math.round(top)]; })));
      }
      assert.deepEqual(tabs[0], tabs[1], `the tabs ${at}`);
      await page.goto(iris);
      await page.getByRole("button", { name: /Choose another list/ }).click();
      await page.getByRole("menuitem", { name: /Wolfeschlegel/ }).click();
      await expect(page).toHaveURL(/with=/);
      await expect(page.getByRole("button", { name: /^Wolfeschlegel/ })).toBeVisible();
      const [left, right] = await page.locator(".two-heads .two-whose > :first-child").evaluateAll((all) => all.map((one) => { const { left, right } = one.getBoundingClientRect(); return { left, right }; }));
      assert(left.left >= 0 && left.right < right.left && right.right <= width, `the headings ${at}: ${JSON.stringify([left, right])}`);
      // The date and its arrow are whole inside the grip
      const date = await page.locator(".day-grip").evaluate((grip) => { const box = grip.getBoundingClientRect(); return [...grip.children].every((part) => { const { left, right, top, bottom } = part.getBoundingClientRect(); return left >= box.left && right <= box.right && top >= box.top && bottom <= box.bottom; }) && grip.scrollWidth <= grip.clientWidth; });
      assert(date, `the date ${at}`);
      // Whatever the keyboard reaches is seen whole, forwards and backwards; of a picture that is higher than the room, its middle
      await page.goto(iris);
      await expect(page.locator(".two-lane").first()).toBeVisible(); // or the focus starts among the loading bands
      await page.waitForLoadState("networkidle");
      await page.locator("#main").focus();
      const reached = [], hidden = [];
      for (const key of ["Tab", "Shift+Tab"]) for (let n = 0; n < 45; n++) {
        await page.keyboard.press(key);
        const now = await page.evaluate(() => {
          const it = document.activeElement, { left, top, bottom, width } = it.getBoundingClientRect();
          if (!it.closest("#main") || it.id === "main") return null;
          const seen = it.matches("input") || (bottom - top < 150 ? [top + 3, (top + bottom) / 2, bottom - 3] : [(top + bottom) / 2]).every((y) => { const there = document.elementFromPoint(left + width / 2, y); return there && (it.contains(there) || there.contains(it) && !there.closest(".day")); });
          return { name: it.textContent.slice(0, 30), seen, row: !!it.closest(".rank-row"), lane: !!it.closest(".two-lane") };
        });
        if (!now) continue;
        reached.push(now);
        if (!now.seen) hidden.push(`${key} ${n}: ${now.name}`);
      }
      assert(reached.filter(({ lane }) => lane).length >= 20 && reached.some(({ row }) => row), `${reached.length} reached ${at}`);
      assert.deepEqual(hidden, [], `hidden ${at}`);
    }
  },
  async "friends: all ten and the days are seen together, with the player and without it"() {
    const look = (page) => page.evaluate(() => {
      const strip = document.querySelector(".day-track").getBoundingClientRect(), lanes = [...document.querySelectorAll(".two-side:not(.two-yours) .two-lane, .two-alone .lane")].map((lane) => lane.getBoundingClientRect());
      const floats = [...document.querySelectorAll("#bottom-nav, .player")].map((it) => it.getBoundingClientRect()).filter(({ height }) => height).map(({ top }) => top);
      return { rows: lanes.length, high: Math.round(lanes.at(-1).height), after: strip.top - Math.max(...lanes.map(({ bottom }) => bottom)), over: Math.min(innerHeight, ...floats) - strip.bottom, ten: Math.min(innerHeight, ...floats) - lanes.at(-1).bottom, first: lanes[0].top - document.querySelector(".top-bar").getBoundingClientRect().bottom };
    });
    const pages = await Promise.all(["Noah%20Berg/1930", "Iris%20Okafor/7702", "Iris%20Okafor/7702?type=track", "Majken%20Strand/2201", "Maja%20Lindqvist/0417"].map(async (person) => ({ person, page: await signIn("maja", { width: 390, height: 844 }), high: {} })));
    try {
      for (const plays of [null, 3]) {
        await behave("maja", { open: ["kitchen"], plays });
        await Promise.all(pages.map(async ({ person, page, high }) => {
          await page.setViewportSize({ width: 390, height: 844 });
          await page.goto(`${base}/dashboard/friends/${person}`);
          await page.locator(".two-lanes li").first().waitFor();
          if (plays !== null) await page.locator(".player").waitFor();
          for (const [width, height, all] of [[390, 844, true], [320, 640], [430, 932, true], [768, 1024, true], [844, 390], [1440, 900, true], [1920, 1080, true]]) {
            const at = `${person}, player ${plays === null ? "absent" : "closed"}, ${width} x ${height}`;
            await page.setViewportSize({ width, height });
            await page.waitForTimeout(300);
            const seen = await look(page);
            assert(seen.rows === 10 && seen.after > -4, `the days come after the tenth, or a list seems to end early: ${at}, ${JSON.stringify(seen)}`);
            // Under a question, and where number one is as high as three, they may stand further down. Over the player this phone has room for the ten, at 44 px, but not for the days too
            if (all && !/Majken|Maja/.test(person)) assert((width === 390 && plays !== null ? seen.ten : seen.over) >= 0 && seen.first >= 0, `all ten and the days on one screen: ${at}, ${JSON.stringify(seen)}`);
            if (width < 700) assert(seen.high >= 44, `a lane is lower than a finger: ${at}, ${seen.high} px`);
            assert.equal(seen.high, high[width] ??= seen.high, `nothing moves when the player comes: ${at}`);
          }
        }));
      }
    } finally { await behave("maja", { open: [], plays: null }); }
  },
  async "friends: a page with little on it fills the screen, and is no higher than it needs to be"() {
    const F = "/dashboard/friends", empty = "/Empty%20Account/0002", tomas = "/Tomas%20Vidal/0058";
    sql(`insert into friendships(user_id,friend_id,status) values ('${idOf("empty")}','${idOf("daily")}','pending'),('${idOf("tomas")}','${idOf("daily")}','pending')`);
    try {
      // Who looks, where, what it says, and the one filled way on
      const pages = [
        ["daily", `${F}/together`, "It takes two friends who show their lists", "Find a friend"], ["maja", F + tomas, "Keeps their lists private", "All friends"], ["first", F, "No friends here yet", "Share your link"],
        ["maja", `${F}?q=zzqq`, "Nobody goes by that name", "All friends"], ["first", F + empty, "Only friends see the lists", "Ask to be friends"], ["first", F + tomas, "Keeps their lists private", "All friends"],
        ["empty", F + empty, "No saved artists yet", "Your overview"], ["tomas", F + tomas, "Only you see your lists", "Change who sees them"], ["empty", `${F}/Dagny%20Holm/0365`, "Hasn’t answered yet", "All friends"],
        ["daily", F + empty, "Wants to be friends", "Accept"], ["daily", F + tomas, "Wants to be friends", "Accept"], ["maja", `${F}?q=majken`, null, null],
      ];
      const who = [...new Set(pages.map(([account]) => account))];
      await Promise.all(who.map(async (account) => {
        const page = await signIn(account, { width: 390, height: 844 });
        for (const [, path, says, does] of pages.filter(([one]) => one === account)) {
          await page.goto(base + path);
          await page.locator("#main .friend-lanes").waitFor({ state: "attached" });
          if (says) await expect(page.locator("#main .empty-bands > p")).toContainText(says);
          const filled = page.locator("#main :is(.band-button, .button-main)");
          await expect(filled).toHaveCount(does ? 1 : 0);
          if (does) await expect(filled).toHaveText(does);
          for (const [width, height, zoom] of [[320, 640, 100], [390, 844, 100], [390, 844, 200], [768, 1024, 100], [844, 390, 100], [1440, 900, 100], [1920, 1080, 100]]) {
            await page.setViewportSize({ width, height });
            await page.evaluate((zoom) => { document.documentElement.style.fontSize = `${zoom}%`; }, zoom);
            await page.waitForTimeout(200);
            const [foot, bottom, more, lanes, wide] = await page.evaluate(() => {
              const lanes = document.querySelector(".friend-lanes").getBoundingClientRect(), fill = document.querySelector(".friend-fill").getBoundingClientRect(), bar = document.getElementById("bottom-nav")?.getBoundingClientRect();
              return [bar?.height ? bar.top : innerHeight, fill.bottom, document.documentElement.scrollHeight - innerHeight, lanes.height, document.documentElement.scrollWidth - innerWidth];
            });
            const at = `${account}, ${path}, ${width} x ${height}, ${zoom} %: ${JSON.stringify({ foot, bottom, more, lanes })}`;
            assert(foot - bottom < 24, `it stops before the foot of the screen: ${at}`);
            assert(more <= 1 || lanes < 2, `it is higher than the screen for the sake of its lanes: ${at}`);
            assert(wide <= 0, `it runs out at the side: ${at}`);
          }
          await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
        }
      }));
    } finally { sql(`delete from friendships where friend_id='${idOf("daily")}' and status='pending'`); }
  },
  async "friends: a link leads where it says"() {
    const page = await signIn("maja"), links = new Map();
    for (const kind of ["artist", "track"]) for (const range of ["short", "medium", "long"]) {
      await page.goto(`${base}/dashboard/friends/Iris%20Okafor/7702?type=${kind}&time_range=${range}_term`);
      await page.locator(".two-text").first().waitFor();
      for (const [href, said] of await page.locator("#main a").evaluateAll((all) => all.map((a) => [a.href, a.textContent.includes("Who had it first")])))
        if (said || href.includes("item=")) links.set(href, said);
    }
    assert(links.size > 20, `${links.size} links`);
    const all = [...links], wrong = [];
    await Promise.all([0, 1, 2, 3].map(async (n) => {
      for (const [href, said] of all.filter((_, i) => i % 4 === n)) {
        const html = await (await page.request.get(href)).text();
        if (!said || !/<h1[^>]*>[^<]* had /.test(html) || html.includes("__next-page-redirect")) wrong.push(href);
      }
    }));
    assert.deepEqual(wrong, []);
  },
  async "friends: without JavaScript, and a broken address"() {
    const page = await signIn("maja", { width: 390, height: 844 });
    await page.waitForLoadState();
    const plain = await (await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false, storageState: await page.context().storageState() })).newPage();
    await plain.goto(`${base}/dashboard/friends/Iris%20Okafor/7702`);
    const lanes = async () => (await plain.getByRole("list", { name: "Iris’s list" }).locator(".two-name").allInnerTexts()).join(), full = /^([^,]+,){9}[^,]+$/;
    await expect.poll(lanes).toMatch(full);
    const today = await lanes();
    const links = plain.locator(".day-jumps a");
    assert((await links.count()) > 5, "the closest day and the months");
    await links.filter({ hasText: /^Most in common: / }).click();
    const another = async () => { const now = await lanes(); return full.test(now) && now !== today; };
    await expect.poll(another).toBe(true);
    await links.filter({ hasText: /^(Today|Latest)$/ }).click();
    await expect.poll(lanes).toBe(today);
    await links.nth(2).click();
    await expect.poll(another).toBe(true);
    await expect(plain.locator("[aria-busy], .needs-script").filter({ visible: true })).toHaveCount(0);
    for (const [path, part] of [["/dashboard", ".lane"], ["/dashboard/artists", ".rank-row"], [`/dashboard/artists/${ARTIST}`, "h1"]]) {
      await plain.goto(base + path);
      await expect(plain.locator(part).filter({ visible: true }).first(), `${path} without JavaScript`).toBeVisible();
      await expect(plain.locator("[aria-busy], .needs-script").filter({ visible: true })).toHaveCount(0);
      await expect(plain.locator("h1").filter({ visible: true }), path).toHaveCount(1);
    }
    await plain.goto(`${base}/dashboard/friends/Iris%20Okafor/7702?time_range=medium_term&item=ART007StandIn000000000`);
    await expect(plain.locator(".first .history-shape:first-child path:visible")).not.toHaveCount(0);
    assert.equal(await plain.locator(".first template").count(), 0, "both bands are whole");
    // Searching, with and without an answer
    for (const [word, answer] of [["majken", "Majken Strand"], ["zzzz", "Nobody goes by that name"]]) {
      await plain.goto(`${base}/dashboard/friends`);
      await plain.getByRole("searchbox").fill(word);
      await plain.getByRole("searchbox").press("Enter");
      await plain.waitForURL(/q=/);
      await expect(plain.getByText(answer).first()).toBeVisible();
      await expect(plain.getByText(/needs JavaScript/).filter({ visible: true })).toHaveCount(0);
      await expect(plain.locator(".needs-script").filter({ visible: true })).toHaveCount(0);
      await expect(plain.getByRole("link", { name: "All friends" })).toBeVisible();
    }
    await plain.context().close();
    for (const broken of ["%E0%A4%A/1", "%/1930"]) {
      const answer = await page.goto(`${base}/dashboard/friends/${broken}`);
      assert.equal(answer.status(), 404, broken);
      await expect(page.getByRole("link").first()).toBeVisible(); // our own page, with a way on
    }
  },
  async "friends: a link to your page"() {
    const page = await visitor(), noah = "/dashboard/friends/Noah%20Berg/1930";
    await page.goto(base + noah); // signed out: the start page, and after signing in the friend's
    assert.equal(new URL(page.url()).pathname, "/");
    await page.goto(`${base}/auth/callback?action=login`);
    await page.click('[data-account="stranger"]');
    await page.waitForURL(`${base}${noah}`, { waitUntil: "commit" });
    await expect(page.getByRole("heading", { name: "Noah Berg" })).toBeVisible();
    // The list and the day of the link stay; a question of any other kind does not
    for (const [asked, kept] of [["?type=track&day=2026-12-01", "?type=track&day=2026-12-01"], ["?day=2026-12-01&next=//evil.example", ""]]) {
      await page.context().clearCookies();
      await page.goto(base + noah + asked);
      assert.equal(new URL(page.url()).pathname, "/");
      await page.goto(`${base}/auth/callback?action=login`);
      await page.click('[data-account="stranger"]');
      await page.waitForURL(`${base}${noah}${kept}`, { waitUntil: "commit" });
    }
    // Only that once, and nothing but a friend's page
    await page.context().addCookies([{ name: "after-sign-in", value: "/profile", domain: "localhost", path: "/auth/callback" }]);
    await page.goto(`${base}/auth/callback?action=login`);
    await page.click('[data-account="stranger"]');
    await page.waitForURL(`${base}/dashboard`, { waitUntil: "commit" });
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(`${base}/dashboard/friends`);
    await page.getByRole("button", { name: "Share your link" }).click();
    await expect(page.getByText("Link copied")).toBeVisible();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `${base}/dashboard/friends/Majken%20Strand/2201`);
    // A browser that won't copy: the address stands there, chosen, and nothing lies over it or the button
    await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error("no")); });
    for (const [width, height] of [[1440, 900], [320, 640]]) {
      await page.setViewportSize({ width, height });
      await page.getByRole("button", { name: "Share your link" }).click();
      await expect.poll(() => page.evaluate(() => String(getSelection()))).toBe(`${base}/dashboard/friends/Majken%20Strand/2201`);
      await expect.poll(() => page.locator(".friend-me button, .friend-said span").evaluateAll((parts) => parts.map((part) => { const { left, top, width, height } = part.getBoundingClientRect(); return part.contains(document.elementFromPoint(left + width / 2, top + height / 2)); })), { message: `${width}` }).toEqual([true, true]);
    }
  },
  async "friends: an ink for one only, and New to you on its lines"() {
    const page = await signIn("worst", { width: 1440, height: 900 });
    for (const [width, height] of [[1440, 900], [390, 844]]) for (const kind of ["artist", "track"]) {
      await page.setViewportSize({ width, height });
      await page.goto(`${base}/dashboard/friends/Maja%20Lindqvist/0417?type=${kind}`);
      await page.locator(".two-lanes path").first().waitFor({ state: "attached" });
      const at = `${kind}, ${width}`, inks = await page.locator('.two-lanes path[class*="ink-"]:visible').evaluateAll((paths) => paths.map((path) => path.getAttribute("class")));
      assert.equal(inks.length, Math.min(4, parseInt(await page.locator(".two-shared").innerText())), `${inks}, ${at}`);
      assert.equal(new Set(inks).size, inks.length, `one ink for two: ${inks}, ${at}`);
      const tops = (part) => page.locator(`.fresh ${part}`).evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().top)));
      for (const part of [".fresh-name > :first-child", ".friend-play"]) {
        const lines = await tops(part);
        assert(lines.length > 1 && new Set(lines).size === 1, `${part} at ${lines}, ${at}`);
      }
    }
  },
  async "friends: what is in common stands on the middle"() {
    const page = await signIn("maja", { width: 1440, height: 900 });
    for (const person of ["Noah%20Berg/1930", "Iris%20Okafor/7702", "Majken%20Strand/2201", "Noah%20Berg/1930?with=" + idOf("worst")]) {
      await page.goto(`${base}/dashboard/friends/${person}`);
      await page.locator(".two-name").first().waitFor();
      for (const width of [320, 390, 768, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        for (const step of [0, 1]) {
          if (step) await page.getByRole("slider", { name: "Day" }).press("ArrowLeft");
          const off = await page.evaluate(() => {
            const middle = (part) => { const { left, right } = document.querySelector(part).getBoundingClientRect(); return (left + right) / 2; };
            return middle(".two-shared") - middle(".two-lanes");
          });
          assert(Math.abs(off) < 1, `${off} px off the middle: ${person}, ${width}`);
        }
      }
    }
  },
  async "friends: names have one size on every day, whole, on their own lane and under no other band"() {
    const people = ["Noah%20Berg/1930", "Iris%20Okafor/7702", "Elif%20Demir/4410", "Long%20History/0003"], jobs = people.flatMap((person) => ["artist", "track"].map((kind) => `${person}?type=${kind}`));
    const page = await signIn("maja"), context = page.context();
    await Promise.all([0, 1, 2, 3].map(async () => {
      const page = await context.newPage();
      await page.emulateMedia({ reducedMotion: "reduce" });
      for (let path; (path = jobs.shift()); ) {
        await page.setViewportSize({ width: 390, height: 1400 });
        await page.goto(`${base}/dashboard/friends/${path}`);
        await page.locator(".two-name").first().waitFor();
        for (const width of [390, 768, 1440]) {
          await page.setViewportSize({ width, height: 1400 });
          await page.waitForTimeout(200);
          const [sizes, faults, names] = await page.evaluate(async () => {
            const slider = document.querySelector(".day-track input"), put = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set, sizes = new Set(), faults = new Set();
            let names = 0;
            for (let day = Number(slider.max), step = Math.max(1, Math.ceil(day / 20)); day >= 0; day -= step) {
              put.call(slider, day);
              slider.dispatchEvent(new Event("input", { bubbles: true }));
              await new Promise((done) => requestAnimationFrame(done));
              for (const lane of document.querySelectorAll(".two-lane")) {
                const name = lane.querySelector(".two-name"), range = document.createRange();
                names++;
                sizes.add(getComputedStyle(name).fontSize);
                const { fontSize } = getComputedStyle(name);
                if (name.scrollHeight > name.clientHeight + 0.3 * parseFloat(fontSize) || name.scrollWidth > name.clientWidth + 1) faults.add(`${name.textContent} is cut: ${name.scrollHeight - name.clientHeight} of ${fontSize}, ${name.scrollWidth - name.clientWidth}`); // the typeface has empty room under its letters, a hidden line is more than three times that
                range.selectNodeContents(name);
                for (const { left, right, top, bottom } of range.getClientRects()) for (const x of [left + 1, right - 1]) for (const y of [0.2, 0.5, 0.8].map((part) => top + (bottom - top) * part)) {
                  const band = document.elementsFromPoint(x, y).find((one) => one instanceof SVGPathElement);
                  if (band?.dataset.name !== lane.dataset.name || band.matches(".gap")) faults.add(`${name.textContent} is not on its own band, day ${day}`);
                }
              }
            }
            return [[...sizes], [...faults], names];
          });
          assert(names >= 40, `${names} names`);
          assert.equal(sizes.length, 1, `${sizes}: ${path}, ${width}`);
          assert.deepEqual(faults, [], `${path}, ${width}`);
        }
      }
    }));
  },
  async "friends: going back finds the place and the opened rows"() {
    const phone = { width: 390, height: 844 };
    const pages = [["/dashboard/artists", ".more-rows .rank-row-text"], ["/dashboard/tracks", ".more-rows .rank-row-text"], ["/dashboard", ".more-rows .rank-row-text"], ["/dashboard/friends/Iris%20Okafor/7702", ".more-rows .rank-row-text"], [`/dashboard/artists/${ARTIST}`, ".detail-songs a"], [`/dashboard/artists/${ARTIST}`, ".detail-friends a"]];
    const apple = await webkit.launch();
    try {
      await Promise.all([browser, apple].map(async (engine) => {
        const page = await signIn("maja", phone, engine), y = () => page.evaluate(() => Math.round(scrollY));
        for (const [path, links] of pages) {
          await page.goto(base + path);
          await page.locator(links).first().waitFor({ state: "attached" });
          await page.waitForLoadState("networkidle");
          const more = page.locator(".more-rows"), opens = links.startsWith(".more-rows");
          if (opens) { await more.locator("summary").click(); await expect(more).toHaveAttribute("open", ""); }
          const link = page.locator(links).last();
          await page.keyboard.press("Shift"); // the same address again keeps its place, as a reload does, until a person does something
          await link.evaluate((it) => it.scrollIntoView({ block: "center", behavior: "instant" }));
          await page.waitForTimeout(200);
          const from = await y(), left = page.url();
          assert(from > 100, `${path} is long enough to tell`);
          await link.click();
          await page.waitForURL((url) => url.href !== left);
          await expect.poll(y, `a new page from ${path} starts at its top`).toBe(0);
          await page.waitForTimeout(500);
          await page.goBack();
          // At its foot a page moves a little while the floating bar hides its labels
          await expect.poll(async () => Math.abs(await y() - from), `${path}, ${links}`).toBeLessThan(17);
          await page.waitForTimeout(500);
          assert(Math.abs(await y() - from) < 17, `${path} stays there`);
          if (opens) await expect(more).toHaveAttribute("open", "");
        }
      }));
    } finally { await apple.close(); }
  },
  async "friends: a page keeps its place, and a new one starts at its top"() {
    const openRows = async (page) => { await page.waitForLoadState("networkidle"); await page.locator(".more-rows summary").click(); }; // a list that has just come is there twice for a moment
    const reload = async (page, path, top) => {
      const y = () => page.evaluate(() => Math.round(scrollY));
      await page.reload({ waitUntil: "commit" });
      await expect.poll(async () => Math.abs(await y() - top), { message: `${path} loaded again`, timeout: 10_000 }).toBeLessThanOrEqual(1);
      await page.waitForTimeout(700);
      assert(Math.abs(await y() - top) <= 1, `${path} stays there after a reload: ${await y()}, not ${top}`); // a page can end between two pixels
    };
    const apple = await webkit.launch();
    try {
      const slow = await Promise.all([browser, apple].map(async (engine) => {
        const page = await signIn("maja", { width: 390, height: 844 }, engine), y = () => page.evaluate(() => Math.round(scrollY));
        // Where the page was left counts, not where a link was pressed the last time
        const scrollTo = async (top) => { await page.mouse.move(200, 400); await page.keyboard.press("Shift"); await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), top); await page.waitForTimeout(400); };
        const artists = `${base}/dashboard/artists`;
        await page.goto(artists);
        await openRows(page);
        await page.locator(".more-rows .rank-row-text").nth(12).click();
        await page.waitForURL((url) => url.href !== artists);
        await page.waitForTimeout(500);
        for (const top of [300, 0]) {
          await page.goBack();
          await page.waitForURL(artists);
          await page.waitForTimeout(500);
          await scrollTo(top);
          await page.goForward();
          await page.waitForURL((url) => url.href !== artists);
          await page.waitForTimeout(500);
          await page.goBack();
          await page.waitForURL(artists);
          await page.waitForTimeout(700);
          assert.equal(await y(), top, "back where it was left");
          await page.goForward();
          await page.waitForURL((url) => url.href !== artists);
          await page.waitForTimeout(300);
        }
        // Also after the link that skips the bar, which makes an entry of its own
        await page.goto(artists);
        await page.locator(".skip").focus();
        await page.keyboard.press("Enter");
        await page.waitForURL(`${artists}#main`);
        await scrollTo(500);
        await page.locator(".rank-row-text").nth(8).click();
        await page.waitForURL((url) => !url.href.startsWith(artists + "#"));
        await page.waitForTimeout(500);
        await page.goBack();
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(/artists/i);
        await expect.poll(y).toBeGreaterThan(300);
        for (const [path, far] of [["/dashboard", 900], ["/dashboard/tracks", 9999], ["/dashboard/artists", 9999]]) { // the lists as far as they go
          await page.goto(base + path);
          await openRows(page);
          await scrollTo(far);
          const top = await y();
          assert(top >= 900, `${path} is long enough to try`);
          for (let time = 0; time < 4; time++) await reload(page, path, top);
        }
        // A page from the menu starts at its top: from far down, and from so little that Next finds its top on the screen, where the bar would cover it
        for (const top of [1500, 40]) {
          await page.goto(artists);
          await page.locator(".rank-row").first().waitFor();
          await scrollTo(top);
          await page.getByRole("link", { name: "Songs" }).first().click();
          await page.waitForURL(`${base}/dashboard/tracks`);
          await page.waitForTimeout(700);
          assert.equal(await y(), 0, `songs opened from ${top} down start at their top`);
          await scrollTo(top);
          await page.getByRole("link", { name: "Overview" }).first().click();
          await page.waitForURL(`${base}/dashboard`);
          await page.waitForTimeout(700);
          assert.equal(await y(), 0, `the overview opened from ${top} down starts at its top`);
        }
        await page.goto(artists);
        await openRows(page);
        await scrollTo(1200);
        return page;
      }));
      // The same when Spotify takes its time, and whoever has begun to scroll by then is left alone
      await behave("maja", { api: { path: "/me/top", hang: 3000 } });
      await Promise.all(slow.map(async (page) => {
        await reload(page, "/dashboard/artists", 1200);
        await page.reload({ waitUntil: "commit" });
        await page.locator(".top-bar").waitFor();
        await page.waitForTimeout(300);
        const y = () => page.evaluate(() => Math.round(scrollY)), at = await y();
        await page.keyboard.press(at > 500 ? "PageUp" : "PageDown"); // a browser may already have gone as far as the unfinished page reaches
        await page.waitForTimeout(700);
        const chosen = await y();
        assert.notEqual(chosen, at, "a key moves the page while it loads");
        await page.locator(".rank-row-text").first().waitFor();
        await page.waitForTimeout(1000);
        assert.equal(await y(), chosen, "nobody is pulled back");
      }));
    } finally { await behave("maja", { api: null }); await apple.close(); }
  },
  async "friends: our database does not answer"() {
    const page = await signIn("maja"), before = lists("maja"), said = page.locator("#main").getByText("Nothing is lost").or(page.locator("#main").getByText("Nothing you have saved is lost"));
    try {
      for (const table of ["/snapshots", "/artist_rankings"]) {
        await behave("maja", { saved: { path: table, status: 503 } });
        for (const path of ["/dashboard", "/dashboard/artists", `/dashboard/artists/${ARTIST}`, "/dashboard/friends/Iris%20Okafor/7702"]) {
          await page.goto(base + path);
          await expect(said, `${path} without ${table}`).toBeVisible();
          await expect(page.getByRole("navigation").first(), "the frame stands").toBeVisible();
          await expect(page.locator("#main").getByText(/first (day|list|visit)|come back tomorrow|no history|not been in/i), `${path} calls it empty`).toHaveCount(0);
        }
        if (table === "/snapshots") assert.equal(await page.evaluate(() => fetch("/api/user/export").then((r) => r.status)), 500);
        // The answer has begun, so all that is left is to break it off: a browser keeps no such file
        else assert.equal(await page.evaluate(() => fetch("/api/user/export").then((r) => r.text()).then(() => "whole", () => "broken off")), "broken off");
      }
      assert.equal(lists("maja"), before, "nothing is saved because of it");
    } finally { await behave("maja", { saved: null }); }
    await page.goto(`${base}/dashboard/artists`);
    await expect(page.locator(".rank-row").first()).toBeVisible();
  },
  async "a Spotify that hangs"() {
    await behave("daily", { api: { path: "/me/top", hang: 30_000 } });
    const page = await signIn("daily");
    const calmly = async (path) => {
      const from = Date.now();
      if (path) await page.goto(base + path, { waitUntil: "commit" });
      await expect(page.getByRole("navigation").first(), "the frame does not wait").toBeVisible({ timeout: 2500 });
      await expect(page.locator("#main").getByText(SPOTIFY_MESSAGES.down).first()).toBeVisible({ timeout: 12_000 });
      const took = Date.now() - from;
      assert(took < 9000, `${path ?? "the overview"} took ${took} ms`);
    };
    await calmly(); // the overview, straight after the sign-in
    await behave("daily", { api: { path: "/", hang: 30_000 } });
    await calmly(track(22));
    await shot(page, "spotify-hangs");
    // Spotify has given a new key and is slow to say so: nobody waits, and the key is saved all the same
    const before = await behave("daily", { api: null, expire: true, rotate: true, token: { hang: 12_000 } });
    await page.context().clearCookies({ name: "spotify-key" });
    await calmly(track(23));
    assert.equal(connection("daily"), `connected ${before.refreshToken}`);
    await expect.poll(async () => connection("daily") === `connected ${(await behave("daily")).refreshToken}` && connection("daily") !== `connected ${before.refreshToken}`, { timeout: 15_000 }).toBe(true);
    await behave("daily", { token: null });
    await page.goto(base + track(23));
    await expect(page.locator("#main h1").first()).toBeVisible();
    await expect(page.getByText(SPOTIFY_MESSAGES.down)).toHaveCount(0);
  },
  async "no connection"() {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await context.newPage();
    await page.goto(`${base}/privacy`);
    await page.evaluate(() => navigator.serviceWorker.ready.then(({ active }) => active.state === "activated" || new Promise((done) => active.addEventListener("statechange", done))));
    await page.goto(`${base}/privacy`); // through the worker
    assert.equal(await page.evaluate(() => !!navigator.serviceWorker.controller), true);
    await context.setOffline(true);
    await page.goto(`${base}/terms`);
    await expect(page.getByRole("heading", { name: "No connection" })).toBeVisible();
    await shot(page, "no-connection");
    assert.deepEqual(await page.evaluate(() => caches.keys()), [], "nothing is kept");
    await context.setOffline(false);
    await page.getByRole("link", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { name: "No connection" })).toHaveCount(0);
    assert.equal(new URL(page.url()).pathname, "/terms");
    await context.close();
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
for (const { key } of accounts) await behave(key, { token: null, api: null, saved: null, disallows: null, open: [], plays: null, slow: 0 }); // left over from a run that failed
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
if (sounds.size) console.log(`SOUND IN OUR PAGE:\n  ${[...sounds].join("\n  ")}`);
console.log(outside.size ? `STOPPED OUTSIDE REQUESTS:\n  ${[...outside].join("\n  ")}` : "No request left this computer.");
process.exitCode = failed || outside.size || sounds.size ? 1 : 0;
