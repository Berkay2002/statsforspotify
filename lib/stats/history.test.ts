import { test } from "node:test";
import assert from "node:assert/strict";
import { historyOf, SCREENS } from "@/components/bands/history-shapes";
import { drawHistory, monthsOf, recent, THICK, withToday, type Point } from "./history";

const daily = (ranks: (number | null)[], from = "2026-01-10"): Point[] => ranks.map((rank, i) => ({ at: new Date(Date.parse(from) + i * 86_400_000).toISOString(), rank }));
const draw = (points: Point[]) => drawHistory(points, 7, 200);

const figures = (points: Point[]) => draw(points).ranks.map(({ text }) => text);

test("an absence is the same band, unprinted and at the height where it left, and one of a few weeks is no break", () => {
  const { band, off, words } = draw(daily([...Array(90).fill(3), ...Array(300).fill(null), ...Array(90).fill(1)]));
  assert.equal(band.length, 2);
  assert.deepEqual(off.map(({ from, to }) => [from, to]), [[band[0].to, band[1].from]]);
  assert.ok(off[0].path.includes("C") && words.length === 1 && words[0].x > off[0].from && words[0].x < off[0].to && words[0].y === Number(band[0].path.match(/^M\S+ (\d+)/)![1]) + THICK / 2);
  assert.equal(draw(daily([...Array(150).fill(3), ...Array(20).fill(null), ...Array(190).fill(3)])).band.length, 1);
  assert.equal(draw(daily(Array(90).fill(4))).band.length, 1);
  assert.deepEqual(draw(daily([null, null])).band, []);
});

test("a long time without saved lists is guessed, not printed", () => {
  const picture = draw([...daily(Array(30).fill(5)), ...daily(Array(30).fill(2), "2026-06-01")]);
  assert.equal(picture.band.length, 2);
  assert.equal(picture.guessed.length, 1);
});

test("thousands of points become a short drawing near the ranks held around each date", () => {
  const picture = draw(daily(Array.from({ length: 3000 }, (_, i) => (i < 1000 ? 30 : i < 2000 ? 8 : 40) + (i % 3)), "2018-01-01")), shown = picture.ranks.map(({ text }) => Number(text));
  assert.ok(picture.kept.length <= 10 && JSON.stringify(picture.band).length < 1300);
  assert.deepEqual(shown.map((rank) => round10(rank)), [30, 10, 40]);
});

const round10 = (rank: number) => Math.round(rank / 10) * 10;

test("a peak too brief for a level and both its bends is not drawn, but is in the list for screen readers", () => {
  const { band, ranks, kept } = draw(daily([...Array(200).fill(20), 1, 1, 1, ...Array(200).fill(20)]));
  assert.ok(!band[0].path.includes("C"));
  assert.deepEqual(ranks.map(({ text }) => text), ["20"]);
  assert.ok(kept.some(({ rank }) => rank === 1));
});

test("the band ends at today's rank, with its figure in it", () => {
  const last = (...ranks: number[]) => figures(daily(ranks)).at(-1);
  assert.equal(last(...Array(200).fill(20), 21), "21"); // about the same
  assert.equal(last(...Array(200).fill(20), ...Array(90).fill(3)), "3");
  const { band, ranks } = draw(daily([...Array(200).fill(20), 3])); // one calm climb at the end
  assert.deepEqual(ranks.map(({ text }) => text), ["20", "3"]);
  assert.equal((band[0].path.match(/C/g) ?? []).length, 2);
  assert.equal(ranks[1].y, 150);
});

test("the history ends with the list on the page, also while today's is being saved", () => {
  const saved = daily([4, 6]), now = "2026-01-11T18:00:00.000Z";
  assert.deepEqual(withToday(saved, 2, now).map(({ rank }) => rank), [4, 2]);
  assert.deepEqual(withToday(saved, 2, "2026-01-12T00:10:00.000Z").map(({ rank }) => rank), [4, 6, 2]);
});

test("after somebody's last list nobody knows, and the drawing does not say that it was off", () => {
  assert.equal(draw(stays([100, 3], [250, null])).words.length, 1);
  const last = (more: object) => draw([...stays([100, 3]), { at: "2026-12-25T00:00:00.000Z", rank: null, ...more }]), { off, words, guessed } = last({ unknown: true });
  assert.deepEqual([off.length, words, guessed.length], [0, [], 1]);
  // One list after eight months without any does not say it about those months
  assert.deepEqual(last({}).words, []);
});

test("a band that comes and goes for a few days at a time is one band, and every figure is a rank it really had", () => {
  const points = daily(Array.from({ length: 400 }, (_, i) => (i % 60 < 2 ? null : 1 + (i % 23)))), picture = draw(points);
  assert.equal(picture.band.length, 1);
  for (const { text } of picture.ranks) assert.ok(points.some(({ rank }) => rank === Number(text)));
});

test("the months are evenly spaced with every January as its year, and a few days get dates", () => {
  for (const days of [100, 200, 300, 430, 700, 1100, 2500, 6000]) for (const gap of [62, 110, 135]) for (const from of ["2024-02-23", "2023-11-02", "2024-07-30"]) {
    const names = monthsOf(daily(Array(days).fill(1), from), gap), steps = names.slice(1).map(({ x }, i) => ((x - names[i].x) * (days - 1)) / 1000 / 30.4);
    assert.ok(names.length && steps.every((step) => Math.abs(step - Math.round(steps[0])) < 0.12 && step * 30.4 * 1000 / (days - 1) >= gap * 0.93), `${days} ${gap} ${JSON.stringify(names)}`);
    if (days >= 700) assert.ok(names.some(({ text }) => /^20\d\d$/.test(text)));
  }
  assert.deepEqual(monthsOf(daily([1, 1, 2]), 135).map(({ text }) => text), ["10 Jan", "12 Jan"]);
  assert.deepEqual(monthsOf(daily([1]), 135), [{ x: 1000, text: "10 Jan" }]); // under its rank, at the end
  // One month alone says too little
  for (const gap of [80, 130, 160, 260]) for (let days = 1; days < 800; days++) assert.ok(monthsOf(daily([1], "2024-10-24").concat(daily([1], new Date(Date.UTC(2024, 9, 23 + days)).toISOString()).slice(days > 1 ? 0 : 1)), gap).length > (days > 1 ? 1 : 0), `${days} ${gap}`);
});

test("one saved list is one whole band", () => {
  const picture = draw(daily([7]));
  assert.deepEqual(picture.band.map(({ from, to }) => [from, to]), [[0, 1000]]);
  assert.deepEqual(picture.ranks.map(({ text }) => text), ["7"]);
});

/** Made-up stays of so many days at a rank, with the days off the list between them. */
const stays = (...parts: [days: number, rank: number | null][]) => daily(parts.flatMap(([days, rank]) => Array(days).fill(rank)));
const torn = [
  stays([6, 38], [50, null], [3, 44], [40, null], [30, 21], [5, null], [22, 27], [70, null], [2, 48], [60, null], [9, 41], [68, null]),
  stays([20, 17], [9, null], [25, 30], [45, null], [18, 40], [80, null], [4, 33], [8, null], [6, 31], [90, null], [1, 49], [59, null]),
  stays([2, 46], [160, null], [3, 47], [30, null], [1, 50], [100, null], [2, 20], [67, null]),
  stays([1, 41], [30, null], [1, 28], [30, null], [1, 39], [30, null], [1, 45], [240, null], [30, 9]),
  stays([200, 38], [20, null], [1, 50], [150, null]),
  daily(Array.from({ length: 360 }, (_, i) => (i % 9 < 4 || (i > 180 && i < 220) ? null : 45 + (i % 5)))),
];

test("a torn history has no lone slivers: every printed piece has room for its figure or is broad enough to be seen without one, and what is between them is unprinted band", () => {
  for (const points of torn) for (const [levels, broad] of [[7, 200], [8, 150], [14, 110], [14, 82]]) {
    const { band, off, ranks } = drawHistory(points, levels, broad), parts = [...band, ...off].sort((a, b) => a.from - b.from);
    assert.ok(band.length && band.length < 8);
    for (const { from, to } of band) assert.ok(to - from > 365 / levels && !ranks.some(({ x }) => x > from && x < to) || ranks.some(({ x, text }) => x - (163 * text.length) / levels > from && x + (163 * text.length) / levels < to), `${from} to ${to} of ${levels}`);
    [...parts, { from: 1000 }].forEach(({ from }, n) => assert.ok(Math.abs(from - (parts[n - 1]?.to ?? 0)) < 0.2, `a hole at ${from} of ${levels}`));
  }
});

test("a stay too short to be seen is only in the list for screen readers, but for the last one and the best", () => {
  const shown = stays([2, 46], [150, null], [3, 20], [100, null], [2, 47], [60, null], [2, 41], [60, null]), { kept } = draw(shown);
  assert.deepEqual(figures(shown), ["20"]);
  assert.equal(draw(shown).band.length, 2);
  for (const rank of [46, 20, 47, 41]) assert.ok(kept.some((one) => one.rank === rank), String(rank));
  assert.equal(kept.filter(({ rank }) => rank === null).length, 5); // each time it left, and today
});

test("a stay that is broad enough to be seen is printed at its own dates, also without room for its figure, and the words stand in the middle of the longest absences", () => {
  for (const [levels, broad] of [[7, 200], [8, 150], [14, 110], [14, 82]]) {
    const short = drawHistory(stays([60, 9], [130, null], [24, 50], [90, null], [50, 12]), levels, broad), [, piece] = short.band;
    assert.equal(short.band.length, 3);
    assert.ok(Math.abs(piece.from - (1000 * 190) / 353) < 1 && Math.abs(piece.to - (1000 * 213) / 353) < 1, `${piece.from} to ${piece.to} of ${levels}`);
    assert.ok(short.ranks.every(({ x }) => x < piece.from || x > piece.to));
    // Eight days in the middle of the absence are left out, and do not move the words
    const { band, off, words } = drawHistory(stays([60, 9], [60, null], [8, 50], [230, null], [40, 12]), levels, broad);
    assert.equal(band.length, 2);
    assert.deepEqual(words.map(({ x }) => Math.abs(x - (off[0].from + off[0].to) / 2) < 1000 / levels / 2), [true], `${JSON.stringify(words)} of ${levels}`);
    // Two absences with room each say it
    const both = drawHistory(stays([60, 5], [300, null], [90, 5], [300, null], [60, 5]), levels, broad);
    assert.deepEqual(both.words.map(({ x }, n) => Math.round(x - (both.off[n].from + both.off[n].to) / 2)), [0, 0]);
  }
});

test("the best four weeks are drawn at the rank held then, also between long times at another", () => {
  assert.deepEqual(figures(stays([170, 24], [35, 2], [120, 24], [60, 31])), ["24", "2", "24", "31"]);
  assert.deepEqual(figures(stays([250, 13], [40, 1], [15, 12])), ["13", "1", "12"]);
});

test("it is one ribbon: what is printed ends at the height where the unprinted goes on, also where there is hardly room for a bend", () => {
  const heightAt = (path: string, x: number) => { // of the upper edge
    let [, left, y] = path.match(/^M(\S+) ([\d.-]+)/)!.map(Number);
    for (const [, x0, , y0, , y1, x1] of path.split("V")[0].matchAll(/H(\S+)C(\S+) (\S+) (\S+) (\S+) (\S+) [\d.-]+/g)) {
      if (Number(x0) >= x) return y;
      if (Number(x1) > x) return `in the bend from ${x0} ${y0} to ${x1} ${y1}`;
      [left, y] = [Number(x1), Number(y1)];
    }
    return left && y;
  };
  for (const points of [stays([60, 7], [70, null], [60, 21], [45, null], [60, 2]), stays([40, 1], [30, null], [25, 50], [30, null], [40, 1]), ...torn]) for (const [levels, broad] of [[7, 200], [8, 150], [14, 110], [14, 82]]) {
    const { band, off, guessed } = drawHistory(points, levels, broad), parts = [...band, ...off, ...guessed].sort((a, b) => a.from - b.from);
    parts.slice(1).forEach(({ from, path }, n) => { for (const x of [from - 0.2, from + 0.2]) assert.equal(heightAt(path, x), heightAt(parts[n].path, x), `${x} of ${levels}`); });
  }
});

test("a band takes only the height it needs", () => {
  const room = (points: Point[]) => { const { top, high } = draw(points); return [top, high]; };
  assert.deepEqual(room(stays([200, 1])), [0, THICK]);
  assert.deepEqual(room(stays([100, 5], [90, null], [100, 5])), [0, THICK]);
  assert.deepEqual(room(stays([100, 5], [90, null], [100, 25])), [0, 1000]);
  const [top, high] = room(stays([150, 40], [1, 2], [150, 40])); // one day at 2 is not drawn, and leaves no empty room
  assert.ok(top > 600 && high === THICK);
});

test("each level stands at the rank held then", () => {
  const { band: [{ path }], ranks } = drawHistory(daily([...Array(120).fill(25), ...Array(120).fill(2), ...Array(120).fill(25)]), 14, 82);
  const [first, up, down] = [...path.matchAll(/H([-.\d]+)C\S+ \S+ \S+ (\S+) ([-.\d]+)/g)].map((one) => [(Number(one[1]) + Number(one[3])) / 2, Number(one[2])]);
  assert.ok(Math.abs(first[0] - 333) < 35 && Math.abs(up[0] - 667) < 35 && first[1] === 0 && up[1] > 0 && down, JSON.stringify([first, up]));
  assert.deepEqual(ranks.map(({ text }) => text), ["25", "2", "25"]);
});

test("a rank that lasts until today is written once, today", () => {
  const points = Array.from({ length: 60 }, (_, i) => ({ at: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(), rank: i < 20 ? 30 : 12 }));
  const { ranks } = drawHistory(points, 7, 200);
  assert.deepEqual(ranks.map(({ text }) => text), ["30", "12"]);
  assert.ok(ranks[1].x > 850);
});

test("the band does not lie level for weeks at a height far from its lists, also at the left end", () => {
  // The first weeks at the top, then most of the year far below, and back: one more level has room on a phone
  const points = stays([13, 1], [5, 3], [6, 5], [3, 12], [12, 26], [235, 31], [15, 26], [9, 14], [30, 3], [40, 1]);
  for (const [levels, broad] of [[7, 200], [8, 150]]) {
    const { band: [{ path }], ranks } = drawHistory(points, levels, broad), heights = [...path.split("V")[0].matchAll(/^M\S+ (\d+)|C\S+ \S+ \S+ (\d+)/g)].map(([, first, next]) => Number(first ?? next)), [left, low] = heights;
    assert.ok(left < 250 && low >= 650 && heights.at(-1) === 0, `${path} of ${levels}`);
    assert.ok(ranks.some(({ text }) => text === "31") && ranks.at(-1)!.text === "1");
  }
});

test("where a whole year has no room for a fall that just ended, the picture covers fewer months and shows it", () => {
  const points = stays([60, 17], [120, 4], [80, 1], [20, 5], [72, 24], [6, 3]), year = drawHistory(points, 7, 200), { points: shown, pictures } = historyOf(points, SCREENS[0]);
  assert.ok(year.lies >= 14 && shown.length < points.length, `${year.lies} days, ${shown.length} lists`);
  for (const { lies, ranks } of pictures) assert.ok(lies < 14 && ranks.some(({ text }) => text === "24") && ranks.at(-1)!.text === "3", ranks.map(({ text }) => text).join(" "));
  const calm = stays([200, 4], [100, 12]);
  assert.equal(historyOf(calm, SCREENS[0]).points.length, calm.length);
});

test("the band never falls where the lists climbed: a phone rather shows the last months only", () => {
  const { points, pictures } = historyOf(stays([70, 23], [45, 13], [38, 7], [1, 13]), SCREENS[0]);
  for (const { ranks, band } of pictures) {
    assert.deepEqual(ranks.map(({ text }) => text), ["13", "7", "13"]);
    // The seven stands where it was number seven
    assert.equal(points[Math.round((ranks[1].x / 1000) * (points.length - 1))].rank, 7, JSON.stringify(band));
  }
});

test("what left the lists keeps the time it was there, also when a phone has no room for the months since", () => {
  const points = daily([...Array(20).fill(45), ...Array(20).fill(31), ...Array(14).fill(46), ...Array(245).fill(null)]), ranked = (all: Point[]) => all.filter(({ rank }) => rank !== null).length;
  assert.ok(ranked(historyOf(points, SCREENS[0]).points) >= 0.75 * ranked(points));
});

test("a figure is what the list under it says, also where none says the rank of the level", () => {
  const points = daily(Array.from({ length: 300 }, (_, i) => (i < 200 ? 30 + 2 * (i % 5) : 5)));
  for (const { x, text } of draw(points).ranks) assert.equal(String(points[Math.round((x * 299) / 1000)].rank), text);
});

test("the higher the band, the better the figure in it", () => {
  let seed = 7;
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 100; i++) {
    let rank = 1 + random(12);
    const points = daily(Array.from({ length: 200 + random(200) }, (_, day) => { if (!(day % 3)) rank = Math.max(1, Math.min(50, rank + random(5) - 2)); return rank; }));
    for (const [levels, broad] of [[7, 200], [8, 150], [14, 82]]) {
      const { ranks } = drawHistory(points, levels, broad);
      for (const a of ranks) for (const b of ranks) assert.equal(Math.sign(a.y - b.y), Math.sign(Number(a.text) - Number(b.text)), `${i} of ${levels}: ${ranks.map(({ y, text }) => `${text} at ${y}`)}`);
    }
  }
});

test("a stay without room for bends is level at the rank typical of it", () => {
  const shown = (points: Point[]) => [draw(points).band.map(({ path }) => path.includes("C")), figures(points)];
  assert.deepEqual(shown(stays([12, 47], [4, 3], [40, 40], [250, null])), [[false], ["40"]]);
  assert.deepEqual(shown(stays([300, null], [60, 40], [5, 3])), [[true], ["3"]]); // two months at 40 are not level at today's height
  assert.deepEqual(shown(stays([300, null], [12, 3])), [[false], ["3"]]);
});

test("a climb of three months is drawn, also in a long history that ends soon after", () => {
  // A made-up artist's ranks, one a week; the last list was a while before today
  const weeks = [49, 41, 42, 43, 43, 44, 43, 44, 45, 45, 46, 47, 47, 45, 45, 45, 46, 48, 49, 48, 49, 48, 47, 48, 48, 49, 48, 49, 49, 48, 48, 46, 46, 45, 38, 34, 32, 30, 27, 26, 25, 26, 26, 27, 26, 27, 30, 33, 35, 36, 37, 40, 41, 43, 45, 47, 49, 50];
  const points = [...weeks.slice(0, 33).flatMap((rank) => [rank, rank, rank]), ...weeks.slice(33), ...Array(14).fill(null)];
  const { band } = drawHistory(points.map((rank, i) => ({ at: new Date(Date.UTC(2025, 0, 1 + 5 * i)).toISOString(), rank })), 14, 82);
  assert.ok(Math.min(...[...band[0].path.matchAll(/C\S+ (\S+) /g)].map(([, y]) => Number(y))) < 150, band[0].path);
});

test("the drawing holds the last months, or those when it was on the list", () => {
  const long = daily([...Array(500).fill(7), ...Array(300).fill(2)]), year = recent(long, 12);
  assert.deepEqual([year[0].at.slice(0, 10), year[0].rank, year.length], ["2027-03-19", 7, 367]);
  assert.equal(recent(long, 36).length, 800);
  const left = recent(daily([null, ...Array(100).fill(7), ...Array(900).fill(null)]), 12);
  assert.deepEqual([left[0].rank, left.length], [7, 130]);
  assert.deepEqual(recent(daily([null, null]), 12).length, 2);
  assert.match(monthsOf(year, 160)[0].text, /^[A-Z][a-z]+ 2027$/);
});

test("a rise in the summer and a fall in the autumn are both seen, on a phone as on a computer", () => {
  // From one number to the next, so many days each: 21 in spring, 12 in July, 25 in September, and then to the top
  const course = [[3, 40], [4, 14], [18, 28], [21, 60], [20, 32], [15, 16], [12, 26], [16, 21], [21, 22], [25, 16], [20, 22], [10, 9], [3, 26], [1, 30]].flatMap(([rank, days]) => Array<number>(days).fill(rank));
  for (const screen of SCREENS) for (const { band } of historyOf(daily(course), screen).pictures) {
    const heights = [Number(band[0].path.match(/^M\S+ (\d+)/)![1]), ...[...band[0].path.split("V")[0].matchAll(/C\S+ \S+ \S+ (\S+) /g)].map(([, y]) => Number(y))];
    // The top is at 0: down to spring, up in July, down in September, up to today, each in one step or more
    const ways = heights.slice(1).map((y, i) => Math.sign(y - heights[i])).filter((way, i, all) => way !== all[i - 1]);
    assert.deepEqual(ways.slice(-4), [1, -1, 1, -1], `${heights}`);
  }
});
