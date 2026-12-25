import { test } from "node:test";
import assert from "node:assert/strict";
import { drawHistory, monthsOf, recent, withToday, type Piece, type Point } from "./history";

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

test("today's rank is always there: in the band when its last level is there, else beside its end", () => {
  const last = (...ranks: number[]) => draw(daily(ranks)).ranks.at(-1)!;
  assert.deepEqual([last(...Array(200).fill(20), 21).text, last(...Array(200).fill(20), 21).beside], ["21", undefined]); // about the same
  assert.deepEqual([last(...Array(200).fill(20), ...Array(90).fill(3)).text, last(...Array(200).fill(20), ...Array(90).fill(3)).beside], ["3", undefined]);
  assert.deepEqual([last(...Array(200).fill(20), 3).text, last(...Array(200).fill(20), 3).beside], ["3", true]);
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

test("the band lies over no date when it was off the list, but for the 6 px that a day needs, also today", () => {
  const gone = daily([...Array(200).fill(38), ...Array(20).fill(null), 50, ...Array(150).fill(null)]), { band, at, ranks } = draw(gone), pieces = reaches(band);
  assert.equal(pieces.length, 2);
  assert.ok(pieces[0][1] < at[200] && pieces[1][0] > at[215] && pieces[1][1] < at[225], JSON.stringify(pieces));
  assert.ok((pieces[1][1] - pieces[1][0]) * 0.32 > 6);
  assert.deepEqual(ranks.map(({ text }) => text), ["38"]); // the day at 50 is too short for its figure
});

test("a torn band keeps cuts that can be seen, and only the shortest absences close up", () => {
  const flicker = daily(Array.from({ length: 360 }, (_, i) => (i % 9 < 4 || (i > 180 && i < 220) ? null : 45 + (i % 5)))), pieces = reaches(draw(flicker).band);
  assert.ok(pieces.length > 5 && pieces.length < 40, String(pieces.length));
  pieces.forEach(([from, to], i) => assert.ok((to - from) * 0.32 > 5.99 && (!i || (from - pieces[i - 1][1]) * 0.32 > 3)));
  assert.ok(pieces.some(([from], i) => i && from - pieces[i - 1][1] > 90)); // the long one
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

test("a stay without room for bends is level at the rank typical of it", () => {
  const shown = (points: Point[]) => { const { band, ranks } = draw(points); return [band.map(({ path }) => path.includes("C")), ranks.map(({ text, beside }) => text + (beside ? " beside" : ""))]; };
  assert.deepEqual(shown(daily([...Array(12).fill(47), ...Array(4).fill(3), ...Array(40).fill(40), ...Array(250).fill(null)])), [[false], ["40"]]);
  assert.deepEqual(shown(daily([...Array(300).fill(null), ...Array(60).fill(40), ...Array(5).fill(3)])), [[false], ["40", "3 beside"]]);
});

test("a climb of three months is drawn, also in a long history that ends soon after", () => {
  // A made-up artist's ranks, one a week; the last list was a while before today
  const weeks = [49, 41, 42, 43, 43, 44, 43, 44, 45, 45, 46, 47, 47, 45, 45, 45, 46, 48, 49, 48, 49, 48, 47, 48, 48, 49, 48, 49, 49, 48, 48, 46, 46, 45, 38, 34, 32, 30, 27, 26, 25, 26, 26, 27, 26, 27, 30, 33, 35, 36, 37, 40, 41, 43, 45, 47, 49, 50];
  const points = [...weeks.slice(0, 33).flatMap((rank) => [rank, rank, rank]), ...weeks.slice(33), ...Array(14).fill(null)];
  const { band } = drawHistory(points.map((rank, i) => ({ at: new Date(Date.UTC(2025, 0, 1 + 5 * i)).toISOString(), rank })), 14, 82);
  assert.ok(Math.min(...[...band[0].path.matchAll(/C\S+ (\S+) /g)].map(([, y]) => Number(y))) < 150, band[0].path);
});

test("a figure beside the band stands by its end, also after a steep fall", () => {
  const steps: [number, number][] = [[18, 36], [5, 25], [44, 13], [30, 12], [18, 13], [5, 16], [6, 24], [8, 40], [12, 43], [6, 46], [12, 48]];
  const today = draw(daily(steps.flatMap(([days, rank]) => Array<number>(2 * days).fill(rank)))).ranks.at(-1)!;
  assert.deepEqual([today.text, today.beside], ["48", true]);
  assert.ok(today.x > 1000 - 1000 / 7, String(today.x));
});

test("a short absence closes only where its pieces and cuts have no room", () => {
  const gaps = (off: number, on: number) => draw(daily([...Array(300).fill(47), ...Array(off).fill(null), ...Array(on).fill(48), ...Array(off).fill(null), ...Array(60).fill(47)])).band;
  assert.equal(gaps(1, 20).length, 3);
  gaps(1, 20).slice(1).forEach(({ from }, i) => assert.ok((from - gaps(1, 20)[i].to) * 0.32 >= 3));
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
