// Presses every band in the top ten, on the start page and the overview, and measures the name of the one that is followed. Faults it knows: a word broken in two or a name
// cut off though it had room, a name smaller than the others, less than 8 px between a figure and its name, a cover on its name or figure, and a band too low to press.
//   node scripts/stand-in/press.mjs --base http://localhost:3100 [--w 390x844,1440x900] [--as guest,maja,worst] [--zoom 200] [--engine webkit] [--visit 2026-01-05] [--out /tmp/press]
// --visit compares with the list of an earlier visit, --out photographs number 1 and every fault, --all yes every band.
import { chromium, webkit } from "@playwright/test";
import { mkdir } from "node:fs/promises";
const args = process.argv.slice(2), opt = {};
for (let i = 0; i < args.length; i += 2) opt[args[i].slice(2)] = args[i + 1];
const { base = "http://localhost:3100", as = "guest,maja,worst", engine = "chromium", zoom, out, w = "320x640,390x844,600x960,768x1024,820x1180,1000x1300,1024x1366,1080x1920,1440x900,1920x1080" } = opt;
const standIn = `http://localhost:${process.env.STAND_IN_PORT ?? 4610}`;
const pages = { guest: ["/"], other: ["/dashboard", "/dashboard?type=track"] };
if (out) await mkdir(out, { recursive: true });

function measure() {
  const seen = (el) => el.getClientRects().length > 0, box = (el) => el.getBoundingClientRect();
  const col = [...document.querySelectorAll(".col[data-last]")].find(seen), say = [];
  const textOf = (el, from = 0, to) => { const node = [...el.childNodes].find(({ nodeType }) => nodeType === 3), range = document.createRange(); range.setStart(node, from); range.setEnd(node, to ?? node.length); return range; };
  const all = [...col.querySelectorAll(".lane")].map((lane) => ({ lane, main: lane.matches(".lane-broad"), name: lane.querySelector(".lane-name"), rank: lane.querySelector(".lane-rank"), slot: lane.querySelector(".lane-picture"), picture: [...lane.querySelectorAll(".lane-picture :is(.cover, .spotify-icon)")].find(seen) ?? lane.querySelector(".lane-picture") }));
  // The letters themselves: a line's box is higher than they are
  const ink = (el, rect) => { const middle = (rect.top + rect.bottom) / 2, half = parseFloat(getComputedStyle(el).fontSize) * 0.37; return { top: middle - half, bottom: middle + half }; };
  const level = (a, b) => a.top < b.bottom && b.top < a.bottom;
  const size = ({ name }) => parseFloat(getComputedStyle(name).fontSize);
  const covers = all.filter(({ main, lane }) => !main && !lane.matches(".lane-lower")).map(({ slot }) => box(slot).width), small = Math.max(0, ...covers);
  for (const { lane, main, name, rank, picture } of all) {
    const lines = [...textOf(name).getClientRects()].filter(({ width }) => width > 1).map((rect) => ({ left: rect.left, right: rect.right, ...ink(name, rect) })), number = ink(rank, box(textOf(rank)));
    const words = name.textContent, inside = box(name), text = box(textOf(name)), figure = box(textOf(rank)), who = `"${words.slice(0, 26)}"${main ? "" : " (not followed)"}`;
    if (lines.some((line) => level(line, number)) && text.left - figure.right < 7.5) say.push(`${who}: ${Math.round(text.left - figure.right)} px between the figure and the name`);
    if (innerWidth < 1000 && box(lane).height < 39.5) say.push(`${who}: ${Math.round(box(lane).height)} px high`);
    if (!main) continue;
    if (picture.matches(".cover") && box(picture).left > figure.left && figure.right > box(picture).left - 4 && level(number, box(picture))) say.push(`${who}: the cover lies on the figure`);
    // How wide the name could be with a cover no larger than the others
    const near = lines.filter((line) => line.top < inside.bottom && level(line, box(picture))), beside = near.length > 0, room = beside ? innerWidth - small - inside.left - 8 : name.parentElement.clientWidth - parseFloat(getComputedStyle(name.parentElement).paddingRight);
    for (const { 0: word, index } of words.matchAll(/[^\s-]+-?/g)) {
      const parts = [...textOf(name, index, index + word.length).getClientRects()].filter(({ width }) => width > 1), wide = parts.reduce((sum, { width }) => sum + width, 0);
      if (new Set(parts.map(({ top }) => Math.round(top / 6))).size > 1 && wide < room) say.push(`${who}: "${word}" is broken, though ${Math.round(wide)} px fit in ${Math.round(room)}`);
    }
    if (name.scrollHeight > name.clientHeight + 6 && words.length <= 32) say.push(`${who}: cut off`);
    const others = Math.max(...all.filter((one) => !one.main && !one.lane.matches(".lane-lower")).map(size));
    if (size({ name }) < others - 0.5) say.push(`${who}: ${size({ name }).toFixed(1)} px beside others of ${others.toFixed(1)}`);
    const right = Math.min(inside.right, Math.max(...near.map((line) => line.right)));
    if (beside && box(picture).left > inside.left && right > box(picture).left - 4) say.push(`${who}: ${Math.round(box(picture).left - right)} px between the name and the cover`);
  }
  return say;
}

const browser = await { chromium, webkit }[engine].launch();
let pressed = 0; const faults = [];
async function look(size, who) {
  const [width, height] = size.split("x").map(Number);
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: "dark", serviceWorkers: "block" });
  await context.route((url) => url.hostname !== "localhost" && url.protocol.startsWith("http"), async (route) => {
    const url = new URL(route.request().url());
    return url.hostname === "i.scdn.co" ? route.fulfill({ response: await context.request.get(standIn + url.pathname) }) : route.abort();
  });
  const page = await context.newPage();
  if (who !== "guest") { await page.goto(`${base}/auth/callback?action=login`); await page.click(`[data-account="${who}"]`); await page.waitForURL(`${base}/**`); }
  if (opt.visit) await context.addCookies([{ name: "visit", value: `${opt.visit}.${new Date().toISOString().slice(0, 10)}`, url: base }]);
  for (const path of pages[who] ?? pages.other) {
    await page.goto(base + path, { waitUntil: "load" });
    if (zoom) await page.addStyleTag({ content: `html{font-size:${zoom}% !important}` });
    await page.evaluate(() => document.fonts.ready);
    const bands = page.locator(".col[data-last] button.lane-text:visible"), count = await bands.nth(9).waitFor({ timeout: 8000 }).then(() => 10, () => 0);
    if (!count) faults.push(`${path} ${who} ${size}: there are no ten bands to press`);
    for (let i = 0; i < count; i++) {
      await bands.nth(i).evaluate((band) => band.click()); // the picture may lie below the screen or under the bar
      await page.waitForFunction((n) => [...document.querySelectorAll(".col[data-last] button.lane-text")].filter((band) => band.getClientRects().length)[n]?.getAttribute("aria-pressed") === "true", i);
      const say = await page.evaluate(measure); pressed++;
      for (const fault of say) faults.push(`${path} ${who} ${size}, number ${i + 1} pressed: ${fault}`);
      if (out && (i === 0 || say.length || opt.all)) await page.screenshot({ path: `${out}/${who}${path.replace(/\W+/g, "_")}-${size}-${i + 1}.jpg`, type: "jpeg", quality: 80 });
    }
  }
  await context.close();
}
const jobs = as.split(",").flatMap((who) => w.split(",").map((size) => [size, who]));
await Promise.all(Array.from({ length: 3 }, async () => { for (let job; (job = jobs.shift()); ) await look(...job); }));
await browser.close();
console.log([...new Set(faults)].join("\n") || "No faults."); console.log(`${pressed} bands pressed, ${new Set(faults).size} faults.`);
process.exitCode = faults.length ? 1 : 0;
