import { test } from "node:test";
import assert from "node:assert/strict";
import { drawHistory, monthsOf, recent, THICK, withToday, type Piece, type Point } from "./history";

const daily = (ranks: (number | null)[], from = "2026-01-10"): Point[] => ranks.map((rank, i) => ({ at: new Date(Date.parse(from) + i * 86_400_000).toISOString(), rank }));
const draw = (points: Point[]) => drawHistory(points, 7, 200);

test("an absence is a cut, and the band is whole where it is on the list", () => {
  assert.equal(draw(daily([...Array(40).fill(3), ...Array(10).fill(null), ...Array(40).fill(1)])).band.length, 2);
  assert.equal(draw(daily(Array(90).fill(4))).band.length, 1);
  assert.deepEqual(draw(daily([null, null])).band, []);
});

test("a long time without saved lists is guessed, not printed", () => {
  const picture = draw([...daily(Array(30).fill(5)), ...daily(Array(30).fill(2), "2026-06-01")]);
  assert.equal(picture.band.length, 2);
  assert.equal(picture.guessed.length, 1);
});

test("thousands of points become a short drawing with the first, the best and the last rank on it", () => {
  const ranks = Array.from({ length: 3000 }, (_, i) => 6 + ((i * 7) % 40));
  ranks[1500] = 1;
  const picture = draw(daily(ranks, "2018-01-01")), shown = picture.ranks.map(({ text }) => text);
  assert.ok(picture.kept.length <= 10 && JSON.stringify(picture.band).length < 1300);
  for (const rank of [ranks[0], 1, ranks.at(-1)!]) assert.ok(shown.includes(String(rank)), String(rank));
});

test("the first, the best and the last rank all show when they lie close together", () => {
  const shown = (...ranks: number[]) => { const { ranks: figures } = draw(daily(ranks)); figures.slice(1).forEach(({ x }, i) => assert.ok(x - figures[i].x >= 90, `${ranks[0]}: ${figures.map((one) => one.x)}`)); return figures.map(({ text }) => text); };
  const first = shown(20, 14, 1, 3, ...Array(400).fill(5), 6);
  assert.deepEqual([first[0], first[1], first.at(-1)], ["20", "1", "6"]);
  assert.deepEqual(shown(...Array(400).fill(9), 4, 1, 2, 7).slice(-2), ["1", "7"]);
  assert.deepEqual(shown(20, 1, 8), ["20", "1", "8"]);
});

test("the history ends with the list on the page, also while today's is being saved", () => {
  const saved = daily([4, 6]), now = "2026-01-11T18:00:00.000Z";
  assert.deepEqual(withToday(saved, 2, now).map(({ rank }) => rank), [4, 2]);
  assert.deepEqual(withToday(saved, 2, "2026-01-12T00:10:00.000Z").map(({ rank }) => rank), [4, 6, 2]);
});

test("a short absence is a cut too, and every figure is a rank it really had", () => {
  const points = daily(Array.from({ length: 400 }, (_, i) => (i % 60 < 2 ? null : 1 + (i % 23)))), picture = draw(points);
  assert.equal(picture.band.length, 7);
  for (const { text } of picture.ranks) assert.ok(points.some(({ rank }) => rank === Number(text)));
});

test("the months are evenly spaced with every January as its year, and a few days get dates", () => {
  for (const days of [100, 200, 300, 430, 700, 1100, 2500, 6000]) for (const gap of [62, 110, 135]) for (const from of ["2024-02-23", "2023-11-02", "2024-07-30"]) {
    const names = monthsOf(daily(Array(days).fill(1), from), gap), steps = names.slice(1).map(({ x }, i) => ((x - names[i].x) * (days - 1)) / 1000 / 30.4);
    assert.ok(names.length && steps.every((step) => Math.abs(step - Math.round(steps[0])) < 0.12 && step * 30.4 * 1000 / (days - 1) >= gap * 0.93), `${days} ${gap} ${JSON.stringify(names)}`);
    if (days >= 700) assert.ok(names.some(({ text }) => /^20\d\d$/.test(text)));
  }
  assert.deepEqual(monthsOf(daily([1, 1, 2]), 135).map(({ text }) => text), ["10 Jan", "12 Jan"]);
});

test("one saved list is one whole band", () => {
  const picture = draw(daily([7]));
  assert.deepEqual(picture.band.map(({ from, to }) => [from, to]), [[0, 1000]]);
  assert.deepEqual(picture.ranks.map(({ text }) => text), ["7"]);
});

/** From where to where each printed piece goes. */
const reaches = (band: Piece[]) => band.map(({ from, to }) => [from, to]);

test("the band never lies over a date when it was off the list, also today", () => {
  const gone = daily([...Array(200).fill(38), ...Array(20).fill(null), 50, ...Array(150).fill(null)]), { band, at, ranks } = draw(gone), pieces = reaches(band);
  assert.equal(pieces.length, 2);
  assert.ok(pieces[0][1] < at[200] && pieces[1][0] > at[219] && pieces[1][1] < at[221], JSON.stringify(pieces));
  assert.ok(pieces[1][1] - pieces[1][0] > 1);
  assert.deepEqual(ranks.map(({ text }) => text), ["38"]); // the day at 50 is too short for its figure
});

test("short stays beside each other keep every cut", () => {
  const flicker = daily(Array.from({ length: 1100 }, (_, i) => ((i * 7919) % 97 < 9 || i === 1099 ? 45 + (i % 5) : null)));
  const stays = flicker.filter(({ rank }, i) => rank !== null && flicker[i - 1]?.rank == null).length, pieces = reaches(draw(flicker).band);
  assert.equal(pieces.length, stays);
  pieces.slice(1).forEach(([from], i) => assert.ok(from > pieces[i][1]));
});

test("a stay with room for it begins at the rank it came in at and ends at the one it left at", () => {
  const heights = (points: Point[], levels = 14) => drawHistory(points, levels, 82).band.map(({ path }) => [Number(path.match(/^M\S+ (\d+)/)![1]), Number(path.match(/V(\d+)/)![1]) - THICK]);
  const [[low, high], [, end]] = heights(daily([...Array(60).fill(25), 50, null, ...Array(30).fill(null), 1, 25]));
  assert.ok(high > low);
  assert.equal(end, low);
});

test("a rank that lasts until today is written once, today", () => {
  const points = Array.from({ length: 60 }, (_, i) => ({ at: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(), rank: i < 20 ? 30 : 12 }));
  const { ranks } = drawHistory(points, 7, 200);
  assert.deepEqual(ranks.map(({ text }) => text), ["30", "12"]);
  assert.ok(ranks[1].x > 850);
});

test("a stay too short to climb to its best and back is level there, and at today's rank when it is on the list today", () => {
  const shown = (points: Point[]) => { const { band, ranks } = draw(points); return [band.map(({ path }) => path.includes("C")), ranks.map(({ text }) => text)]; };
  assert.deepEqual(shown(daily([...Array(20).fill(47), ...Array(10).fill(3), ...Array(20).fill(40), ...Array(250).fill(null)])), [[false], ["3"]]);
  assert.deepEqual(shown(daily([...Array(300).fill(null), ...Array(20).fill(47), ...Array(10).fill(3), ...Array(20).fill(40)])), [[false], ["40"]]);
  // With more room it bends once, from its best into today's
  assert.deepEqual(shown(daily([...Array(200).fill(null), ...Array(20).fill(47), ...Array(50).fill(3), ...Array(50).fill(40)])), [[true], ["3", "40"]]);
});

test("torn pieces share a level, today's when it is one of them", () => {
  const { band } = draw(daily([...Array(340).fill(null), 47, 47, 47, 47, 47, null, 50, 50, 50, 50, 50, null, 49, 49, 49, 49, 45]));
  assert.equal(band.length, 3);
  assert.equal(new Set(band.map(({ path }) => path.match(/^M\S+ (\d+)/)![1])).size, 1);
  band.slice(1).forEach(({ from }, i) => assert.ok((from - band[i].to) * 0.32 >= 3));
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
