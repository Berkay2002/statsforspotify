// Photographs and checks pages of a local run. Never signs in to the real Spotify: every request outside this computer is stopped and printed.
//   node scripts/stand-in/shoot.mjs --base http://localhost:3100 --as maja --out /tmp/shots [--w 390,1440] [--h 844] [--theme dark]
//        [--full] [--check] [--reduced] [--nojs] [--engine webkit] [--zoom 200] [--scroll 0,600,1200] / /dashboard /dashboard/artists
// --full photographs the whole page, --check prints sideways overflow, controls narrower than their words, too small targets and axe faults, --zoom sets the text size in per cent.
import { chromium, webkit } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
const args = process.argv.slice(2), opt = {}, paths = [];
const flags = ["full", "check", "reduced", "nojs"];
for (let i = 0; i < args.length; i++) { const key = args[i].startsWith("--") && args[i].slice(2); if (key) opt[key] = flags.includes(key) ? true : args[++i]; else paths.push(args[i]); }
const { base = "http://localhost:3100", out, as, theme = "dark", h, engine = "chromium", zoom, scroll } = opt;
const standIn = `http://localhost:${process.env.STAND_IN_PORT ?? 4610}`;
if (out) await mkdir(out, { recursive: true });
const browser = await { chromium, webkit }[engine].launch();
const outside = new Set(); let faults = 0;
await Promise.all((opt.w ?? "390,1440").split(",").map(Number).map(async (width) => {
  const context = await browser.newContext({ viewport: { width, height: Number(h ?? (width < 700 ? 844 : 900)) }, colorScheme: theme, reducedMotion: opt.reduced ? "reduce" : "no-preference", deviceScaleFactor: width < 700 ? 2 : 1, hasTouch: width < 700, isMobile: width < 700, javaScriptEnabled: true, serviceWorkers: "block" });
  await context.addInitScript((t) => { try { localStorage.setItem("theme", t); } catch {} }, theme);
  await context.route((url) => !["localhost", "127.0.0.1"].includes(url.hostname) && url.protocol.startsWith("http"), async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "i.scdn.co") return route.fulfill({ response: await context.request.get(standIn + url.pathname) });
    outside.add(url.origin + url.pathname); return route.abort();
  });
  if (as) { const page = await context.newPage(); await page.goto(`${base}/auth/callback?action=login`); await page.click(`[data-account="${as}"]`); await page.waitForURL(`${base}/**`); await page.close(); }
  for (const path of paths) {
    const c = opt.nojs ? await browser.newContext({ viewport: { width, height: 844 }, javaScriptEnabled: false, colorScheme: theme, storageState: await context.storageState() }) : context;
    const page = await c.newPage(); const errors = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 300))); page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
    await page.goto(base + path, { waitUntil: "load" }); await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
    if (zoom) await page.addStyleTag({ content: `html{font-size:${zoom}% !important}` });
    await page.waitForTimeout(700);
    const name = `${out}/${as ?? "guest"}${path.replace(/[/?=&:%]+/g, "_")}-${width}${theme === "dark" ? "" : `-${theme}`}`;
    if (out && scroll) for (const y of scroll.split(",").map(Number)) {
      await page.evaluate((top) => { const m = document.querySelector("main"); (m && m.scrollHeight > m.clientHeight + 1 && getComputedStyle(m).overflowY !== "visible" ? m : document.scrollingElement).scrollTo({ top, behavior: "instant" }); }, y);
      await page.waitForTimeout(500); await page.screenshot({ path: `${name}-y${y}.jpg`, type: "jpeg", quality: 82 });
    } else if (out) {
      if (opt.full) { // signed-in pages scroll inside <main>, so the window grows to hold all of it
        const tall = await page.evaluate(() => { const m = document.querySelector("main"); return m ? Math.max(0, m.scrollHeight - m.clientHeight) : 0; });
        if (tall && as) { const v = page.viewportSize(); await page.setViewportSize({ width: v.width, height: Math.min(v.height + tall, 9000) }); await page.waitForTimeout(500); }
      }
      await page.screenshot({ path: `${name}.jpg`, type: "jpeg", quality: 82, fullPage: !!opt.full });
    }
    const say = [];
    if (opt.check && !opt.nojs) {
      const found = await page.evaluate(() => {
        const wide = innerWidth, over = [], small = [];
        const scrolls = (el) => { for (let p = el.parentElement; p; p = p.parentElement) if (p.tagName !== "MAIN" && p.tagName !== "BODY" && p.tagName !== "HTML" && /auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)) return true; return false; };
        const what = (el) => `<${el.tagName.toLowerCase()}> "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40)}"`;
        for (const el of document.querySelectorAll("body *")) { const r = el.getBoundingClientRect(); if (r.width && (r.right > wide + 1 || r.left < -1) && !scrolls(el) && getComputedStyle(el).visibility !== "hidden" && r.height > 1) over.push(`${what(el)} ${Math.round(r.left)}..${Math.round(r.right)}`); }
        for (const el of document.querySelectorAll("a[href],button,input,select,[role=button],[role=tab]")) { const r = el.getBoundingClientRect(); if (r.width > 1 && el.tabIndex >= 0 /* else it is a second way to the same */ && (r.width < 44 || r.height < 44) && !el.closest("p,li p,small") && getComputedStyle(el).opacity !== "0") small.push(`${what(el)} ${Math.round(r.width)}x${Math.round(r.height)}`); }
        const tight = [...document.querySelectorAll(".tab,.nav-link,.button,.band-button")].filter((el) => { const box = el.getBoundingClientRect(), text = document.createRange(); text.selectNodeContents(el); const r = text.getBoundingClientRect(); return el.checkVisibility() && box.width > 1 && (r.right > box.right + 1 || r.left < box.left - 1); }).map((el) => `${what(el)} ${Math.round(el.getBoundingClientRect().width)}`);
        const main = document.querySelector("main");
        return { tight, sideways: document.scrollingElement.scrollWidth > wide || (main && main.scrollWidth > main.clientWidth + 1), over: over.slice(0, 6), small: [...new Set(small)].slice(0, 8) };
      });
      if (found.sideways) say.push(`SIDEWAYS SCROLL ${found.over.join(" | ")}`); else if (found.over.length) say.push(`outside the screen: ${found.over.join(" | ")}`);
      if (found.tight.length) say.push(`NARROWER THAN ITS WORDS ${found.tight.slice(0, 6).join(" | ")}`);
      if (width < 700 && found.small.length) say.push(`under 44 px: ${found.small.join(" | ")}`);
      await page.addScriptTag({ path: createRequire(import.meta.url).resolve("axe-core/axe.min.js") });
      const axe = await page.evaluate(() => window.axe.run(document, { resultTypes: ["violations"] }));
      for (const v of axe.violations) say.push(`axe ${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")} (${v.nodes.length})`);
      faults += axe.violations.length + (found.sideways ? 1 : 0) + found.tight.length;
    }
    if (errors.length) say.push(`console: ${[...new Set(errors)].slice(0, 4).join(" || ")}`);
    console.log(`${path} ${width} ${new URL(page.url()).pathname !== path.split("?")[0] ? `(ended at ${page.url()}) ` : ""}${say.length ? `\n  ${say.join("\n  ")}` : "ok"}`);
    await page.close();
  }
}));
await browser.close();
console.log(outside.size ? `STOPPED OUTSIDE REQUESTS:\n  ${[...outside].join("\n  ")}` : "No request left this computer."); if (opt.check) process.exitCode = faults ? 1 : 0;
