// Presses every band in the top ten, on the start page and the overview, and measures the name of the one that is followed. Faults it knows: a word broken in two or a name
// cut off though it had room, a name smaller than the others, less than 8 px between a figure and its name, a cover on its own name or figure, words that
// stick out of their band or lie on another's, under the old date too, a band too low to press, and anything that lies over it when it is pressed. A first visit has nothing to press, and is measured as it stands.
//   node scripts/stand-in/press.mjs --base http://localhost:3100 [--w 390x844,1440x900] [--as guest,maja,worst,first] [--zoom 200] [--engine webkit] [--theme light] [--out /tmp/press]
// --out photographs number 1 and every fault, --all yes every band.
// Long names on a first visit: empty the lists of worst first, with `delete from snapshots where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'` through `run.sh sql`, and `run.sh reset` afterwards.
import { chromium, webkit } from "@playwright/test";
import { mkdir } from "node:fs/promises";
const args = process.argv.slice(2), opt = {};
for (let i = 0; i < args.length; i += 2) opt[args[i].slice(2)] = args[i + 1];
const { base = "http://localhost:3100", as = "guest,maja,worst,first", engine = "chromium", theme = "dark", zoom, out, w = "320x640,390x844,600x960,768x1024,820x1180,1000x1300,1024x1366,1080x1920,1440x900,1920x1080" } = opt;
const standIn = `http://localhost:${process.env.STAND_IN_PORT ?? 4610}`;
const pages = { guest: ["/"], other: ["/dashboard", "/dashboard?type=track"] };
if (out) await mkdir(out, { recursive: true });

function measure() {
  const seen = (el) => el.getClientRects().length > 0, box = (el) => el.getBoundingClientRect();
  const cols = [...document.querySelectorAll(".col")].filter(seen), say = [];
  const textOf = (el, from = 0, to) => { const node = [...(el.querySelector(":scope > span") ?? el).childNodes].find(({ nodeType }) => nodeType === 3), range = document.createRange(); range.setStart(node, from); range.setEnd(node, to ?? node.length); return range; };
  for (const col of cols) {
  // Which ink is printed at a point: the topmost path there
  const paths = [...col.closest(".pan").querySelectorAll(".pan-bands path")].filter(seen).reverse(), toPaths = paths[0].getScreenCTM().inverse();
  const inkAt = (x, y) => { const point = new DOMPoint(x, y).matrixTransform(toPaths); return paths.find((path) => path.isPointInFill(point))?.getAttribute("class"); };
  const old = !col.matches("[data-last]"), all = [...col.querySelectorAll(".lane")].map((lane) => ({ lane, main: lane.matches(".lane-broad"), name: lane.querySelector(".lane-name"), rank: lane.querySelector(".lane-rank"), slot: lane.querySelector(".lane-picture"), picture: [...lane.querySelectorAll(".lane-picture :is(.cover, .spotify-icon)")].find(seen) ?? lane.querySelector(".lane-picture") }));
  // The letters themselves: a line's box is higher than they are
  const ink = (el, rect) => { const middle = (rect.top + rect.bottom) / 2, half = parseFloat(getComputedStyle(el).fontSize) * 0.37; return { top: middle - half, bottom: middle + half }; };
  const level = (a, b) => a.top < b.bottom && b.top < a.bottom;
  const size = ({ name }) => parseFloat(getComputedStyle(name).fontSize);
  const covers = all.filter(({ main, slot, lane }) => slot && !main && !lane.matches(".lane-lower")).map(({ slot }) => box(slot).width), small = Math.max(0, ...covers);
  for (const { lane, main, name, rank, picture } of all) {
    const lines = [...textOf(name).getClientRects()].filter(({ width }) => width > 1).map((rect) => ({ left: rect.left, right: rect.right, ...ink(name, rect) })), number = ink(rank, box(textOf(rank)));
    const words = name.textContent, inside = box(name), text = box(textOf(name)), figure = box(textOf(rank)), who = `"${words.slice(0, 26)}"${main ? "" : " (not followed)"}${old ? " under the old date" : ""}`;
    const shown = [name, name.parentElement].every((one) => getComputedStyle(one).clipPath === "none"); // otherwise only for those who listen
    const own = [...lane.classList].find((one) => /^ink-|^unprinted/.test(one)), spots = [["figure", number], ...(shown ? lines.filter(({ top }) => top < inside.bottom).map((line) => ["name", { ...line, right: Math.min(line.right, inside.right) }]) : [])];
    for (const [what, { left = figure.left, right = figure.right, top, bottom }] of spots) {
      const wrong = [left + 1, (left + right) / 2, right - 1].map((x) => inkAt(x, (top + bottom) / 2) ?? "nothing").find((one) => one !== own);
      if (wrong) say.push(`${who}: its ${what} lies on ${wrong} and not on its own band`);
    }
    const over = 0.1 - parseFloat(getComputedStyle(name).marginTop); // the box is a little higher than its lines, for the tail of a y
    if (shown && (inside.top < box(lane).top - over || inside.bottom > box(lane).bottom + over)) say.push(`${who}: the name sticks out of its band`);
    if (shown && lines.some((line) => level(line, number)) && text.left - figure.right < 7.5) say.push(`${who}: ${Math.round(text.left - figure.right)} px between the figure and the name`);
    if (innerWidth < 1000 && box(lane).height < 39.5) say.push(`${who}: ${Math.round(box(lane).height)} px high`);
    if (!main || !shown) continue;
    if (picture?.matches(".cover") && box(picture).left > figure.left && figure.right > box(picture).left - 4 && level(number, box(picture))) say.push(`${who}: the cover lies on the figure`);
    if (lines.some((line) => picture?.matches(".cover") && line.top < inside.bottom && level({ top: line.top - 1, bottom: line.bottom }, box(picture)) && Math.min(line.right, inside.right) > box(picture).left - 4 && line.left < box(picture).right + 4)) say.push(`${who}: the cover lies on the name`);
    // How wide the name could be with a cover no larger than the others
    const near = lines.filter((line) => picture && line.top < inside.bottom && level(line, box(picture))), beside = near.length > 0, room = beside ? innerWidth - small - inside.left - 8 : name.parentElement.clientWidth - parseFloat(getComputedStyle(name.parentElement).paddingRight);
    for (const { 0: word, index } of words.matchAll(/[^\s-]+-?/g)) {
      const parts = [...textOf(name, index, index + word.length).getClientRects()].filter(({ width }) => width > 1), wide = parts.reduce((sum, { width }) => sum + width, 0);
      if (new Set(parts.map(({ top }) => Math.round(top / 6))).size > 1 && wide < room) say.push(`${who}: "${word}" is broken, though ${Math.round(wide)} px fit in ${Math.round(room)}`);
    }
    if (name.scrollHeight > name.clientHeight + 6 && words.length <= 32) say.push(`${who}: cut off`);
    const others = Math.max(...all.filter((one) => !one.main && !one.lane.matches(".lane-lower")).map(size));
    if (size({ name }) < others - 0.5) say.push(`${who}: ${size({ name }).toFixed(1)} px beside others of ${others.toFixed(1)}`);
  }
  }
  return say;
}

const browser = await { chromium, webkit }[engine].launch();
let pressed = 0, seen = 0; const faults = [];
async function look(size, who) {
  const [width, height] = size.split("x").map(Number);
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, serviceWorkers: "block" });
  await context.route((url) => url.hostname !== "localhost" && url.protocol.startsWith("http"), async (route) => {
    const url = new URL(route.request().url());
    return url.hostname === "i.scdn.co" ? route.fulfill({ response: await context.request.get(standIn + url.pathname) }) : route.abort();
  });
  const page = await context.newPage();
  if (who !== "guest") { await page.goto(`${base}/auth/callback?action=login`); await page.click(`[data-account="${who}"]`); await page.waitForURL(`${base}/**`); }
  for (const path of pages[who] ?? pages.other) {
    await page.goto(base + path, { waitUntil: "load" });
    if (zoom) await page.addStyleTag({ content: `html{font-size:${zoom}% !important}` });
    await page.evaluate(() => document.fonts.ready);
    const bands = page.locator(".col[data-last] .lane-text:visible"), found = await bands.nth(9).waitFor({ timeout: 8000 }).then(() => true, () => false);
    if (!found) { faults.push(`${path} ${who} ${size}: there are no ten bands`); continue; }
    const press = await page.locator(".col[data-last] .lane-text:is(button, [aria-expanded]):visible").count() > 0; // with one list each band only leads to its page
    for (let i = 0; i < (press ? 10 : 1); i++) {
      const where = `${path} ${who} ${size}, ${press ? `number ${i + 1} pressed` : "nothing to press"}`;
      if (press) {
        // A press on the one that is open already leads to its page
        const open = await bands.nth(i).getAttribute("aria-expanded") === "true";
        // On its name: the middle of the band may be the cover, which is the link to Spotify
        const position = await bands.nth(i).evaluate((band) => { const all = band.getBoundingClientRect(), name = band.querySelector(".lane-name").getBoundingClientRect(); return { x: name.left - all.left + Math.min(name.width, 60) / 2, y: (name.top + name.bottom) / 2 - all.top }; });
        const hit = open || await bands.nth(i).click({ timeout: 4000, position }).then(() => true, (error) => { faults.push(`${where}: cannot be pressed, ${error.message.match(/<.*intercepts pointer events/)?.[0] ?? error.message.split("\n")[0]}`); });
        if (!hit) continue;
        await page.waitForFunction((n) => [...document.querySelectorAll(".col[data-last] .lane-text")].filter((band) => band.getClientRects().length)[n]?.matches("[aria-pressed=true], [aria-expanded=true]"), i);
        pressed++;
      }
      const say = await page.evaluate(measure); seen++;
      for (const fault of say) faults.push(`${where}: ${fault}`);
      if (out && (i === 0 || say.length || opt.all)) await page.screenshot({ path: `${out}/${who}${path.replace(/\W+/g, "_")}-${size}-${i + 1}.jpg`, type: "jpeg", quality: 80 });
    }
  }
  await context.close();
}
const jobs = as.split(",").flatMap((who) => w.split(",").map((size) => [size, who]));
await Promise.all(Array.from({ length: 3 }, async () => { for (let job; (job = jobs.shift()); ) await look(...job); }));
await browser.close();
console.log([...new Set(faults)].join("\n") || "No faults."); console.log(`${pressed} bands pressed, ${seen} pictures measured, ${new Set(faults).size} faults.`);
process.exitCode = faults.length ? 1 : 0;
