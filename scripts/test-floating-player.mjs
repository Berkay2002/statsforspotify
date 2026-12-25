/* global Bun */
// Run with bun run test:player. Install the browser with bunx playwright install chromium.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";
import { chromium, expect } from "@playwright/test";
import postcss from "postcss";
import tailwindcss from "@tailwindcss/postcss";

if (process.argv.includes("--bundle")) {
  const bundle = await Bun.build({
    entrypoints: ["tests/fixtures/floating-player.tsx"],
    target: "browser",
    define: { "process.env.NODE_ENV": '"development"', "process.env": "{}" },
    plugins: [{
      name: "spotify-test-boundary",
      setup(build) {
        build.onResolve({ filter: /^next\/image$/ }, () => ({
          path: resolve("tests/fixtures/next-image.tsx"),
        }));
        build.onResolve({ filter: /^@\/lib\/spotify\/player-context$/ }, () => ({
          path: resolve("tests/fixtures/spotify-player.tsx"),
        }));
      },
    }],
  });
  if (!bundle.success) throw new Error(bundle.logs.join("\n"));
  const text = await bundle.outputs[0].text();
  await new Promise((written) => process.stdout.write(text, written)); // leaving earlier cuts the script off at 64 KB
  process.exit(0);
}
console.log("Bundling the player browser fixture...");
const javascript = execFileSync("bun", [fileURLToPath(import.meta.url), "--bundle"], { maxBuffer: 20 * 1024 * 1024 });
console.log("Compiling the app stylesheet...");
const css = await postcss([tailwindcss()]).process(await readFile("app/globals.css", "utf8"), { from: resolve("app/globals.css") });
const server = createServer((request, response) => {
  if (request.url === "/player.js") {
    response.writeHead(200, { "Content-Type": "text/javascript" });
    response.end(javascript);
  } else if (request.url === "/player.css") {
    response.writeHead(200, { "Content-Type": "text/css" });
    response.end(css.css);
  } else if (request.url === "/test-album.svg" || request.url.startsWith("/_next/image")) {
    response.writeHead(200, { "Content-Type": "image/svg+xml" });
    response.end('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640"><defs><linearGradient id="sky" x2="1" y2="1"><stop stop-color="#354a62"/><stop offset="1" stop-color="#121f38"/></linearGradient></defs><path fill="url(#sky)" d="M0 0h640v640H0z"/><circle cx="320" cy="260" r="150" fill="#e4b592"/><path d="M0 440 260 240 400 420 640 220v420H0" fill="#203b3a"/><path d="m0 560 230-170 240 210 170-140v180H0" fill="#0e2428"/></svg>');
  } else {
    response.writeHead(200, { "Content-Type": "text/html" });
    response.end('<!doctype html><html class="dark"><head><link rel="stylesheet" href="/player.css"></head><body><div id="root"></div><script type="module" src="/player.js"></script></body></html>');
  }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
console.log("Starting Chromium...");
const browser = await chromium.launch();
const errors = [];
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
context.on("page", page => page.on("pageerror", error => errors.push(error.message)));
const page = await context.newPage();
const player = page.getByRole("region", { name: "Now playing player" });
const button = (name, where = page) => where.getByRole("button", { name, exact: true });
const slider = (name, where = page) => where.getByRole("slider", { name, exact: true });
const url = `http://127.0.0.1:${server.address().port}`;
const screenshotDir = process.env.PLAYER_TEST_SCREENSHOTS;
if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
const report = (detail) => page.evaluate((value) => window.dispatchEvent(new CustomEvent("test-player", { detail: value })), detail);
const everything = { play: true, pause: true, next: true, previous: true, seek: true, volume: true };
const fits = (where) => where.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight);
const rest = () => page.waitForTimeout(550); // the buttons rest a moment after a press
async function openWindow() {
  const created = context.waitForEvent("page");
  if (await button("Expand player").count()) await button("Expand player").click();
  await button("Open in a small window").click();
  return created;
}

try {
  await page.goto(url);
  await expect(player).toBeVisible();
  // At rest only the button, the song, the artist, the time and the cover
  await expect(player.getByRole("button")).toHaveCount(2);
  await expect(player.getByRole("link", { name: "Play Test track on Spotify" })).toHaveAttribute("href", "https://open.spotify.com/track/test");
  await button("Play").click();
  await expect(button("Pause")).toBeVisible();
  const ink = () => player.locator(".player-band").evaluate((band) => Number(getComputedStyle(band).getPropertyValue("--played")));
  const before = await ink();
  await expect.poll(ink, { timeout: 4000 }).toBeGreaterThan(before);
  console.log("PASS at rest, and the ink runs on while it plays");

  await slider("Seek").focus();
  await slider("Seek").press("End");
  await expect.poll(ink).toBe(1);
  const band = await player.locator(".player-band").boundingBox();
  await page.mouse.click(band.x + band.width / 4 * 3, band.y + 3);
  await expect.poll(async () => Math.abs(await ink() - 0.75)).toBeLessThan(0.03);
  await expect(button("Expand player")).toBeVisible();
  console.log("PASS seeking by keyboard and by pressing the band");

  await button("Expand player").focus();
  await page.keyboard.press("Enter");
  await expect(button("Next track")).toBeVisible();
  await expect(slider("Volume")).toHaveValue("0.5");
  await slider("Volume").fill("0.25");
  await slider("Volume").fill("0");
  await button("Unmute").click();
  await page.waitForTimeout(350); // a slider that has not settled must not undo it
  await expect(slider("Volume")).toHaveValue("0.25");
  await rest();
  await button("Next track").click();
  await expect(player).toContainText("Next track");
  await button("Minimize player").click();
  await expect(button("Next track")).toHaveCount(0);
  if (screenshotDir) await player.screenshot({ path: resolve(screenshotDir, "strip.png") });
  console.log("PASS opened: volume, mute and the next song, and closed again");

  assert(await page.evaluate(() => "documentPictureInPicture" in window), "Chromium must support native Document PiP");
  const pip = await openWindow();
  await pip.setViewportSize({ width: 360, height: 480 }); // headless Chromium takes over the size of the page instead
  await expect(pip.getByRole("region", { name: "Now playing player" })).toBeVisible();
  await expect(player).toHaveCount(0);
  await expect.poll(() => pip.locator(".player-ink").evaluate((el) => getComputedStyle(el).position)).toBe("absolute"); // the styles came along
  for (const size of [{ width: 700, height: 600 }, { width: 480, height: 300 }, { width: 240, height: 260 }, { width: 360, height: 480 }]) {
    await pip.setViewportSize(size);
    await expect.poll(() => fits(pip)).toBe(true);
    const cover = await pip.locator(".cover").boundingBox();
    assert(cover.width >= 50 && Math.abs(cover.width - cover.height) < 1 && cover.x >= 0 && cover.y >= 0 && cover.x + cover.width <= size.width && cover.y + cover.height <= size.height, `the cover is not whole at ${size.width}x${size.height}`);
  }
  await expect.poll(() => pip.locator(".cover").evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);
  await button("Pause", pip).click();
  await expect(button("Play", pip)).toBeVisible();
  await slider("Seek", pip).fill("60000");
  await expect(slider("Seek", pip)).toHaveValue("60000");
  await rest();
  await button("Previous track", pip).click();
  await expect(pip.getByText("Previous track").first()).toBeVisible();
  await button("Back to the page", pip).click();
  await expect(player).toContainText("Previous track");
  assert(pip.isClosed());
  console.log("PASS small window: styles, sizes, whole cover, shared state and the way back");

  await (await openWindow()).close();
  await expect(player).toBeVisible();
  const last = await openWindow();
  await button("Unmount player").click();
  await expect.poll(() => last.isClosed()).toBe(true);
  console.log("PASS closing the window restores the player, and leaving closes the window");

  await page.evaluate(() => sessionStorage.setItem("no-window", "1"));
  await context.addInitScript(() => { if (sessionStorage.getItem("no-window")) delete window.documentPictureInPicture; });
  await page.reload();
  await button("Expand player").click();
  await expect(button("Mute")).toBeVisible();
  await expect(button("Open in a small window")).toHaveCount(0);
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await page.evaluate(() => Object.defineProperty(window, "documentPictureInPicture", { value: { requestWindow: () => Promise.reject(new DOMException("Denied", "NotAllowedError")) }, configurable: true }));
  await button("Expand player").click();
  await button("Open in a small window").click();
  await expect(page.getByRole("alert")).toContainText("could not open");
  await expect(player).toBeVisible();
  console.log("PASS no small window: no button for it, or a message and the player stays");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(player).toBeVisible();
  const [strip, bar] = [await player.boundingBox(), await page.locator("#bottom-nav").boundingBox()];
  assert(strip.y + strip.height <= bar.y && strip.x === bar.x && strip.width === bar.width, "the player and the floating bar cover each other");
  const room = () => page.evaluate(() => parseInt(getComputedStyle(document.documentElement).getPropertyValue("--player")) || 0);
  await expect.poll(room).toBeGreaterThanOrEqual(Math.floor(strip.height));
  await page.setViewportSize({ width: 700, height: 375 }); // beside each other, so no room of its own
  await expect.poll(room).toBeLessThan(20);
  await page.setViewportSize({ width: 390, height: 844 });
  await button("Expand player").click();
  await expect.poll(room).toBeGreaterThan(150);
  await expect(page.locator(".cover")).toBeInViewport({ ratio: 1 });
  if (screenshotDir) await page.screenshot({ path: resolve(screenshotDir, "phone-opened.png") });
  console.log("PASS on a phone it stands on the floating bar and the page is told how much room it takes");

  await report({ allowed: { ...everything, next: false, volume: false } });
  await expect(button("Next track")).toBeDisabled();
  await expect(button("Next track")).toHaveAttribute("title", "Spotify does not allow skipping this song");
  await button("Next track").focus(); // it stays reachable, so that it can say why
  await expect(button("Next track")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(player).toContainText("Test track");
  await expect(button("Previous track")).toBeEnabled();
  await expect(button("Mute")).toHaveCount(0);
  await report({ allowed: everything, status: "elsewhere", deviceName: "Kitchen", isPlaying: true });
  await expect(player).toContainText("Playing on Kitchen");
  await expect(button("Play here")).toBeVisible();
  for (const name of ["Play", "Pause", "Next track", "Previous track"]) await expect(button(name)).toHaveCount(0);
  await report({ status: "blocked", isPlaying: false, message: "Tap play once more." });
  await expect(page.getByRole("alert")).toHaveText("Tap play once more.");
  await report({ status: "reconnect", message: "It has ended. Connect again to continue." });
  await expect(page.getByRole("alert")).toHaveText("Your connection to Spotify has ended");
  await expect(page.getByRole("link", { name: "Connect again" })).toBeVisible();
  await report({ status: "loading", message: null, item: null });
  await expect(player).toContainText("Starting");
  await expect(player.getByRole("button")).toHaveCount(0);
  console.log("PASS blocked buttons, music on another device, messages and starting");

  // Hiding the player also stops the music, because Spotify forbids music without its cover and names.
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("player-visibility-change", { detail: { visible: false } })));
  await expect(player).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect.poll(room).toBe(0);
  await report({ status: "failed", message: "This did not work." });
  await expect(page.getByRole("alert")).toHaveText("This did not work.");
  await expect(page.getByRole("link", { name: "Open Spotify" })).toHaveAttribute("href", "https://open.spotify.com/track/test");
  await button("Close").click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  console.log("PASS hiding stops the music, and a failed start can be read and closed");
  assert.deepEqual(errors, []);
  console.log("All floating-player browser checks passed without runtime errors.");
} finally {
  if (errors.length) console.error("Browser errors:", errors);
  await browser.close();
  server.close();
}
