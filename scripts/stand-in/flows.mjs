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
import { chromium, expect } from "@playwright/test";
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
/** Nothing may sound from our page: no player script of Spotify's, and no sound or video of our own. */
const sounds = new Set();
async function visitor(viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport, serviceWorkers: "block", isMobile: viewport.width < 700, hasTouch: viewport.width < 700, acceptDownloads: true });
  await context.route((url) => !["localhost", "127.0.0.1"].includes(url.hostname) && url.protocol.startsWith("http"), async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "i.scdn.co") return route.fulfill({ response: await context.request.get(standIn + url.pathname) });
    outside.add(url.origin + url.pathname); return route.abort();
  });
  await context.addInitScript(() => localStorage.setItem("cookie-consent", "declined")); // the question covers buttons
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
async function signIn(key, viewport) {
  const page = await visitor(viewport);
  await page.goto(`${base}/auth/callback?action=login`);
  await page.click(`[data-account="${key}"]`);
  await page.waitForURL(`${base}/**`, { waitUntil: "commit" }); // signed in; the overview's recaps can take many seconds more
  return page;
}
const shot = (page, name) => out && page.screenshot({ path: `${out}/${name}.png` });
const alertSays = (page, text) => expect(page.getByRole("alert").filter({ hasText: text }).first()).toBeVisible({ timeout: 25_000 });
const endsAtStart = async (page, code) => { await page.waitForURL(`${base}/?error=${code}`); await alertSays(page, SIGN_IN_MESSAGES[code]); };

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
    assert.match(connection("maja"), /^connected stand-in-refresh-maja~/);
    await page.goto(`${base}/profile`);
    await page.getByRole("button", { name: "Sign Out" }).last().click();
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
    await expect(page.getByText(SPOTIFY_MESSAGES.slow_down)).toBeVisible();
    assert.match(connection("iris"), /^connected /, "a busy Spotify is no reason to end the connection");
    await shot(page, "slow-down");

    await behave("iris", { token: { status: 400, message: "invalid_grant" } });
    await page.goto(base + track(21));
    await endsAtStart(page, "session_ended");
    assert.match(connection("iris"), /^revoked /);
    await shot(page, "session-ended");
    await page.goto(`${base}/profile`); // where a person deletes their data, so it has to open without Spotify
    await expect(page.getByRole("link", { name: "Connect Spotify again" })).toBeVisible();
    await behave("iris", { token: null });
    await page.getByRole("link", { name: "Connect Spotify again" }).click();
    await page.click('[data-account="iris"]');
    await page.waitForURL(`${base}/dashboard`);
    assert.match(connection("iris"), /^connected stand-in-refresh-iris~/);

    const age = () => sql(`select now() - connected_at < interval '1 minute' from spotify_connections where user_id='${idOf("iris")}'`);
    sql(`update spotify_connections set connected_at = now() - interval '5 months 10 days' where user_id='${idOf("iris")}'`);
    assert.equal(age(), "f");
    await page.goto(`${base}/profile`);
    await shot(page, "connect-before");
    await page.getByRole("link", { name: /^Connect again before \d+ [A-Z]/ }).click();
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
    await page.goto(`${base}${track(3)}`);
    await expect(page.getByText(SPOTIFY_MESSAGES.down)).toBeVisible();
    await page.goto(`${base}/profile`);
    await expect(page.getByText("Spotify is not answering").first()).toBeVisible();
  },
  async "over quota"() {
    const page = await signIn("maja"), call = `GET ${track(4).replace("/dashboard", "")}`;
    const { [call]: before = 0 } = (await behave("maja")).calls;
    await behave("maja", { api: { path: "/tracks", status: 429, reason: "QUOTA_EXCEEDED", retryAfter: 1 } });
    await page.goto(`${base}${track(4)}`);
    await expect(page.getByText(SPOTIFY_MESSAGES.quota)).toBeVisible();
    assert.equal((await behave("maja")).calls[call], before + 1, "no second try once the quota is used up");
    await behave("maja", { api: { path: "/tracks", status: 429, retryAfter: 1, times: 1 } }); // a short pause is waited out
    await page.goto(`${base}${track(5)}`);
    await expect(page.getByRole("link", { name: /^Play / }).first()).toBeVisible();
    await behave("maja", { api: null });
    for (const id of ["short", "..%2F..%2Fme"]) assert.equal(await page.evaluate((x) => fetch(`/api/spotify/tracks/${x}`).then((r) => r.status), id), 404);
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
    assert.equal(await asksOf("stranger"), asks, "an advert has no length, and is no reason to ask faster");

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
    await page.waitForLoadState("networkidle"); // what was already asked
    const asked = async () => Object.entries((await behave("stranger")).calls).filter(([call]) => call.includes("/me/player")), before = await asked();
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
        const letters = document.createRange(); letters.selectNodeContents(document.querySelector(".player-band > .player-names"));
        const ring = box(inFocus).left + parseFloat(getComputedStyle(inFocus, "::after").left), icon = box(document.querySelector("button.player-play svg"));
        if (!(ring + 6 <= letters.getBoundingClientRect().left && ring >= icon.right)) found.push("the ring of the keyboard lies over the names or Pause");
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
  async friends() {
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
    await expect.poll(async () => (await again.locator("main").last().innerText()).length, { message: "the Business tier has genres to show", timeout: 15_000 }).toBeGreaterThan(without + 100);
    await shot(again, "genres-business");
    await behave("worst", { business: false });
    assert.deepEqual([...empty.faults, ...page.faults, ...again.faults], []);
  },
  async "export, privacy and delete data"() {
    const page = await signIn("tomas");
    await page.goto(`${base}/profile`);
    for (const format of ["JSON", "CSV"]) {
      const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), page.getByRole("button", { name: `Export as ${format}` }).click()]);
      const text = await readFile(await download.path(), "utf8");
      assert(text.length > 10_000 && !/popularity|genres|refresh_token|stand-in-/.test(text), `${format} holds what it should not`);
      if (format === "JSON") assert(JSON.parse(text));
    }

    const visibility = () => sql(`select stats_visibility from user_profiles where user_id='${idOf("tomas")}'`);
    const choosePublic = async () => { await page.getByRole("radio", { name: /^Public/ }).click(); await page.getByRole("button", { name: "Save Changes" }).click(); };
    const policy = (column) => sql(`alter policy "Users can update their own profile" on public.user_profiles using (${column} = (select auth.uid())) with check (${column} = (select auth.uid()))`);
    policy("id"); // the rule as it once was: the row is not the person's by it, and nothing is saved
    await choosePublic();
    await alertSays(page, "Your privacy setting was not changed");
    assert.equal(visibility(), "private");
    await shot(page, "privacy-not-saved");
    policy("user_id");
    await page.reload();
    await choosePublic();
    await expect(page.getByRole("button", { name: /^Sav(e Changes|ing)/ })).toHaveCount(0);
    assert.equal(visibility(), "public");

    assert(lists("tomas") > 0);
    await page.getByRole("button", { name: "Delete Data" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("new lists are saved every morning");
    await page.getByPlaceholder("DELETE").fill("DELETE");
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete Data" }).click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0, { timeout: 20_000 });
    assert.equal(lists("tomas"), 0);
    assert.match(connection("tomas"), /^connected stand-in-refresh/);
  },
  async "disconnect with a long history"() {
    const page = await signIn("long");
    const before = lists("long"), took = [];
    assert(before > 500);
    page.on("requestfinished", (request) => { if (request.url().endsWith("/api/user/disconnect")) took.push(request.timing().responseEnd); });
    await page.goto(`${base}/profile`);
    await page.getByRole("button", { name: "Disconnect Spotify" }).click();
    const from = Date.now();
    await page.getByRole("button", { name: "Disconnect and Delete" }).click();
    await expect.poll(() => connection("long")).toBe(""); // the key goes first, so nothing is collected meanwhile
    await expect(page.getByRole("button", { name: "Disconnecting." })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Cancel" })).toBeDisabled(); // it is too late for that
    await page.keyboard.press("Escape");
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expect.poll(() => lists("long")).toBeLessThan(before);
    await page.reload(); // stopped half-way
    assert(lists("long") > 0);
    await page.getByRole("button", { name: "Disconnect Spotify" }).click();
    await page.getByRole("button", { name: "Disconnect and Delete" }).click();
    await page.waitForURL(`${base}/`, { timeout: 120_000 });
    assert.equal(lists("long"), 0);
    console.log(`     ${before} snapshots in ${Math.round((Date.now() - from) / 1000)} s, slowest request ${Math.round(Math.max(...took))} ms`);
  },
  async disconnect() {
    const page = await signIn("elif");
    await expect.poll(() => lists("elif"), { timeout: 20_000 }).toBeGreaterThan(0);
    await page.goto(`${base}/profile`);
    await page.getByRole("button", { name: "Disconnect Spotify" }).click();
    await shot(page, "disconnect");
    await page.getByRole("button", { name: "Disconnect and Delete" }).click();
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
    await back.getByRole("button", { name: "Delete Account" }).click();
    await back.getByPlaceholder("DELETE MY ACCOUNT").fill("DELETE MY ACCOUNT");
    await back.getByRole("button", { name: "Delete My Account" }).click();
    await back.waitForURL(`${base}/`);
    assert.equal(sql(`select (select count(*) from auth.users where id='${idOf("elif")}') + (select count(*) from spotify_connections where user_id='${idOf("elif")}') + (select count(*) from snapshots where user_id='${idOf("elif")}')`), "0");
    assert.deepEqual((await back.context().cookies()).filter((c) => /spotify-key|auth-token/.test(c.name)), []);
  },
};

for (const { key } of accounts) await behave(key, { token: null, api: null, disallows: null, open: [], plays: null, slow: 0 }); // left over from a run that failed
const only = option("only");
const chosen = Object.entries(flows).filter(([name]) => !only || name.includes(only));
let failed = 0;
// Three at a time: each flow has an account of its own, and one browser shares the processor.
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let next; (next = chosen.shift()); ) {
    const [name, flow] = next, from = Date.now();
    try { await flow(); console.log(`PASS ${name} (${((Date.now() - from) / 1000).toFixed(1)} s)`); }
    catch (error) { failed++; console.log(`FAIL ${name}\n  ${error.stack.split("\n").filter((l) => !l.includes("node_modules")).slice(0, 12).join("\n  ")}`); }
  }
}));
await browser.close();
if (sounds.size) console.log(`SOUND IN OUR PAGE:\n  ${[...sounds].join("\n  ")}`);
console.log(outside.size ? `STOPPED OUTSIDE REQUESTS:\n  ${[...outside].join("\n  ")}` : "No request left this computer.");
process.exitCode = failed || outside.size || sounds.size ? 1 : 0;
