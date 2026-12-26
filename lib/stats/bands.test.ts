import { test } from "node:test";
import assert from "node:assert/strict";
import { exampleTimeline } from "@/lib/example";
import { bandPath, bendOf, calm, chooseInks, CROSSING, halfOf, headlineOf, lanes, lifeOf, LOWER, RESTLESS, restless, rowsOf, shortName, signsOf, widthOf, wordOf, type Place, type Placed } from "./bands";
import type { ListItem } from "./lists";

const item = (rank: number, previousRank: number | null, movement: ListItem["movement"], name = `N${rank}`): ListItem =>
  ({ id: name, name, by: null, artistId: null, imageUrl: null, spotifyUrl: "", explicit: false, rank, previousRank, movement });

test("the lanes fill the height, and the followed one is twice as broad", () => {
  const all = lanes(10, 5), plain = lanes(10), more = lanes(10, 5, 2, 3);
  for (const list of [all, plain, more]) assert.ok(Math.abs(list.reduce((sum, lane) => sum + lane.height, 0) - 1) < 1e-9);
  assert.ok(Math.abs(all[5].height - 2 * all[4].height) < 1e-9);
  assert.ok(more.slice(10).every(({ height }) => Math.abs(height - LOWER * more[0].height) < 1e-9));
  assert.ok(plain.every(({ height }) => Math.abs(height - 0.1) < 1e-9));
});

test("a band is one piece while it is on the list, and is cut where it is not", () => {
  const path = (rows: (number | undefined)[]) => bandPath(rows.map((row) => (row === undefined ? undefined : lanes(10)[row - 1])));
  assert.equal(path([1, 4, 9, 2]).match(/M/g)?.length, 1);
  assert.equal(path([1, undefined, 2]).match(/M/g)?.length, 2);
  assert.equal(path([undefined, undefined]), "");
});

test("those who come from below the ten or fall out of it stand under them, best first, and the gone ones last", () => {
  const { at, below } = rowsOf([{ id: "up", places: [14, 8] }, { id: "far", places: [31, 9] }, { id: "down", places: [9, 12] }, { id: "gone", places: [8, null] }, { id: "new", places: [undefined, 10] }, { id: "same", places: [20, 21] }], 2, 10);
  assert.deepEqual(below, [2, 2]);
  assert.deepEqual([...at.values()], [[10, 7], [11, 8], [8, 10], [7, 11], [undefined, 9], [undefined, undefined]]);
});

test("in a great shake-up only four stand below on each side, always with the one that is followed, and no band leaves the picture", () => {
  const items: { id: string; places: Place[] }[] = Array.from({ length: 10 }, (_, i) => ({ id: `in${i}`, places: [20 + i, 1 + i] }));
  for (let i = 0; i < 10; i++) items.push({ id: `out${i}`, places: [1 + i, i % 2 ? null : 30 + i] });
  const { at, below } = rowsOf(items, 2, 10, "in9"), lanesAt = below.map((count) => lanes(10, undefined, 2, count));
  assert.deepEqual(below, [4, 4]);
  assert.deepEqual(at.get("in9"), [13, 9]);
  assert.deepEqual(at.get("in8"), [undefined, 8]);
  for (const rows of at.values()) {
    const path = bandPath(rows.map((row, date) => (row === undefined ? undefined : lanesAt[date][row])));
    const heights = path.replaceAll(/H-?\d+/g, "").replaceAll("V", " 0 ").match(/-?\d+/g)!.filter((_, i) => i % 2).map(Number);
    assert.ok(heights.every((y) => y >= 0 && y <= 1000), path);
  }
});

test("a name is split where its two lines are most alike", () => {
  assert.equal(halfOf("DJ Amber Alley"), widthOf("DJ Amber"));
  assert.equal(halfOf("Sixfold"), widthOf("Sixfold"));
  assert.equal(wordOf("The Understudies"), widthOf("Understudies"));
  assert.equal(wordOf("Wolfe-Montgomery"), widthOf("Montgomery"));
  assert.deepEqual(["ليلة طويلة", "ที่รัก", "कृष्णा", "Ångström", "夜の自動販売機"].map(signsOf), [true, true, true, undefined, undefined]); // whose signs reach far above and below their line
});

test("ink is for the largest moves, four at the most, and the followed band has the first", () => {
  const moves = (id: string, ...places: (number | null)[]) => ({ id, places });
  const items = [moves("a", 9, 1), moves("b", 1, 2), moves("c", 2, 2), moves("d", 3, 8), moves("e", 4, 7), moves("f", 5, 3)];
  const inks = chooseInks(items, "a");
  assert.equal(inks.get("a"), 1);
  assert.deepEqual([...inks.keys()].sort(), ["a", "d", "e", "f"]);
  assert.equal(chooseInks([moves("a", 1, 1), moves("b", 2, 2)], "a").size, 0);
});

test("the example has the inks of the start page: Marta's first, then Ferro, Juno and Harbor", () => {
  const inks = chooseInks(exampleTimeline.items.map(({ id, ranks }) => ({ id, places: ranks })), "marta");
  assert.deepEqual([...inks].sort((a, b) => a[1] - b[1]).map(([id]) => id), ["marta", "ferro", "juno", "harbor"]);
});

test("the headline says the most important change", () => {
  const say = (...items: ListItem[]) => headlineOf({ items, comparedWith: "2026-12-20" }).text.replaceAll("\u00a0", " ");
  assert.equal(say(item(1, 3, "up"), item(2, 1, "down")), "N1 climbed to number 1");
  assert.equal(say(item(1, null, "new")), "N1 is new at number 1");
  assert.equal(say(item(1, 1, "same"), item(2, 3, "up"), item(3, 9, "up")), "N3 climbed 6");
  assert.equal(say(item(1, 1, "same"), item(2, null, "back")), "N2 is back at number 2");
  assert.equal(say(item(1, 1, "same"), item(9, 14, "up")), "N9 climbed into your top ten");
  assert.equal(say(item(1, 1, "same"), item(2, 3, "up"), item(13, 25, "up")), "N1 is still your number 1");
  assert.equal(say(item(1, 1, "same"), item(2, 3, "up"), item(34, null, "back"), item(40, null, "new")), "N34 is back at number 34");
  assert.equal(say(item(1, 1, "same")), "N1 is still your number 1");
  assert.equal(headlineOf({ items: [item(1, null, null)], comparedWith: null }).text, "");
});

test("a name that would fill several lines is cut after a whole word in the headline", () => {
  assert.equal(shortName("Marta Vey"), "Marta Vey");
  assert.equal(shortName("The Extraordinarily Long-Winded Orchestra of the North"), "The Extraordinarily Long-Winded…");
  assert.equal(shortName("Something to Say About This, (Remastered 2009)"), "Something to Say About This…");
  assert.equal(shortName("L".repeat(58)), `${"L".repeat(32)}…`);
});

test("the headline knows whose band it is about", () => {
  assert.equal(headlineOf({ items: [item(1, 1, "same"), item(2, 9, "up")], comparedWith: "2026-12-20" }).id, "N2");
});

test("a followed name gets a true sentence", () => {
  const life = (id: string) => { const { name, ranks } = exampleTimeline.items.find((entry) => entry.id === id)!; return lifeOf(name, exampleTimeline.dates.map((at, i) => ({ at, rank: ranks[i] }))); };
  assert.equal(life("marta"), "Marta Vey was number 9 on 14 February and is now 1.");
  assert.equal(life("ferro"), "Ferro Norte was number 2 on 14 February, got as high as 1 and is now 2.");
  assert.equal(life("sixfold"), "Sixfold was number 6 on 14 February and was last seen on 4 July.");
  assert.equal(life("wren"), "Wren Abbott came in at 8 on 17 October, on the latest list.");
  assert.equal(lifeOf("A", [{ at: "2026-01-01", rank: 2 }, { at: "2026-01-02", rank: 2 }]), "A has been number 2 on every list since 1 January.");
  assert.equal(lifeOf("A", [{ at: "2025-12-31", rank: 3 }, { at: "2026-01-02", rank: 2 }]), "A was number 3 on 31 December 2025 and is now 2.");
  assert.equal(lifeOf("A", [{ at: "2026-01-01", rank: null }]), "A is not on any saved list.");
});

/** The breadth of the band as it is seen, across it and not straight down, beside its breadth where it is flat: the least and the most over the whole bend. */
function breadth(from: { top: number; height: number }, to: { top: number; height: number }, wide: number, lane: number, keep: number, room?: number) {
  const [, up, low] = bandPath([from, to], { aspect: 1 / lane / wide, keep, room }).match(/^M-2000 (\S+C.*?)V\d+(.*)Z$/)!, high = 1000 / lane / wide;
  const curve = (part: string) => {
    const [x0, y0] = [+part.match(/H(-?\d+)C/)![1], +part.match(/^\d+/)![0]], [x1, y1, x2, y2, x3, y3] = part.match(/C([^H]+)/)![1].split(" ").map(Number);
    return Array.from({ length: 401 }, (_, i) => { const t = i / 400, u = 1 - t, mix = (a: number, b: number, c: number, d: number) => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; return [mix(x0, x1, x2, x3), mix(y0, y1, y2, y3) * (high / 1000)]; });
  };
  const upper = curve(up), foot = low.match(/^H(-?\d+)C/)!, ends = low.match(/C([^H]+)/)![1].split(" "), lower = curve(`${bottom(to)}H${foot[1]}C${ends.join(" ")}`);
  const across = upper.slice(20, -20).map(([x, y]) => Math.min(...lower.map(([a, b]) => Math.hypot(a - x, b - y))));
  const flat = Math.min(from.height, to.height) * high;
  return [Math.min(...across) / flat, Math.max(...across) / (Math.max(from.height, to.height) * high)];
}
const bottom = ({ top, height }: { top: number; height: number }) => Math.round((top + height - 0.004) * 1000);

test("a steep bend keeps half of its breadth on a phone and 70 % on a computer, the followed one more, and none gets a knot", () => {
  const plain = lanes(10), broad = lanes(10, 0);
  for (const [wide, least, main, keep, keepMain, room] of [[5.4, 0.5, 0.65, 0.6, 0.8], [5.4, 0.5, 0.65, 0.6, 0.8, 0.07], [10.4, 0.6, 0.7, 0.7, 0.85], [12.5, 0.7, 0.8, 0.75, 0.9], [19, 0.7, 0.8, 0.75, 0.9]]) {
    for (let row = 1; row < 10; row++) {
      const seen = [[breadth(plain[row], plain[0], wide, 0.1, keep, room), least], [breadth(plain[0], plain[row], wide, 0.1, keep, room), least], [breadth(broad[row], broad[0], wide, broad[1].height, keepMain, room), main]] as const;
      for (const [[thin, thick], limit] of seen) assert.ok(thin >= limit && thick < 1.25, `${wide} wide, ${row} rows: ${thin.toFixed(2)}, ${thick.toFixed(2)}`);
    }
  }
});

test("the start page's climb from 9 to 1 has the slope of a plain curve, and its breadth from room outside the crossing", () => {
  const then = lanes(10, 8), now = lanes(10, 0);
  for (const [wide, keep] of [[7.8, 0.37], [15.5, 0.55], [24, 0.8]]) {
    const bend = { aspect: 1 / now[1].height / wide, keep, room: 0.06 };
    assert.equal(bendOf(then[8], now[0], bend).wide, CROSSING);
    assert.ok(breadth(then[8], now[0], wide, now[1].height, keep, 0.06)[0] >= keep - 0.05);
  }
});

test("drawn calmly, today's ten are whole lanes and at most three bands come from somewhere, two of them from below", () => {
  const year = [1, null, 29, 34, 11, null, 16, 25, 33, 2].map((then, i): Placed => ({ id: `n${i + 1}`, places: [then, i + 1] })), left: Placed[] = [3, 4, 5].map((rank) => ({ id: `out${rank}`, places: [rank, null] }));
  for (const followed of ["n4", "n2", "n8", undefined]) {
    const { today, lanes: floor, inks, at, below } = calm([...year, ...left], 10, followed), from = [...at].filter(([, [then]]) => then);
    assert.equal(today.length, 10);
    assert.equal(floor.length, 10);
    assert.ok(inks.size <= 3 && below <= 2 && from.every(([id]) => inks.has(id)), `${[...inks]}`);
    assert.ok(followed ? inks.get(followed) === 1 : !inks.has("n2"));
  }
  assert.equal(calm(year, 10, "n2").at.get("n2")![0], undefined); // new: printed, but it comes from nowhere
  assert.deepEqual([...calm(year, 10, "n2").inks.keys()], ["n2", "n4", "n9"]); // the third song runs beside the fourth all the way
  assert.equal(calm(year, 10, "n1").inks.has("n1"), false);
});

test("a band that another would hide on its way makes room for the next", () => {
  const list = (...then: number[]): Placed[] => then.map((rank, i) => ({ id: `${i + 1}`, places: [rank, i + 1] }));
  // 20 to 2 beside 8 to 1, which is followed; then 10 to 1 beside 9 to 2, and 2 to 9 beside 1 to 10, while those that cross stay
  const beside = calm(list(8, 20, 2, 5, 4, 3, 1, 30, 6, 12), 10, "1");
  assert.deepEqual([...beside.inks.keys()], ["1", "8", "7"]);
  assert.equal(beside.at.get("2")![0], undefined);
  const both = calm(list(10, 9, 3, 4, 5, 6, 7, 8, 2, 1), 10, "2");
  assert.deepEqual([...both.inks.keys()], ["2", "10"]);
  // One that goes the same way at a distance stays
  assert.equal(calm(list(5, 2, 3, 4, 1, 10, 7, 8, 9, 6), 10, "1").inks.size, 3);
  // One place is no reason to take the ink of a move of eighteen
  assert.deepEqual([...calm(list(8, 20, 3, 4, 6, 5, 7, 9, 10, 11), 10, "1").inks.keys()], ["1"]);
});

test("a week changes little and is drawn whole; a shake-up is drawn calmly", () => {
  const list = (...then: (number | null)[]): Placed[] => then.map((rank, i) => ({ id: `${i}`, places: [rank, i + 1] }));
  assert.ok(restless(list(1, 3, 2, 4, 5, 6, 10, 7, 8, 9), 10, "6") <= RESTLESS);
  assert.ok(restless(list(40, 1, 2, 3, 4, 5, 6, 7, 8, 9), 10, "0") <= RESTLESS);
  assert.ok(restless(list(10, 9, 8, 7, 6, 5, 4, 3, 2, 1), 10, "0") > RESTLESS);
  assert.ok(restless(list(...Array(10).fill(null)), 10, "0") > RESTLESS);
});
