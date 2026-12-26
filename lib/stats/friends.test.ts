import { test } from "node:test";
import assert from "node:assert/strict";
import { clearOf, maySee, parseSearch, relationOf, shareInks, sharedOf, throughPath } from "./friends";

test("only friends see friends-only lists, and nobody sees private ones", () => {
  for (const relation of ["none", "asked", "asks", "friends"] as const) {
    assert.equal(maySee("public", relation), true);
    assert.equal(maySee("followers", relation), relation === "friends");
    assert.equal(maySee("private", relation), false);
    assert.equal(maySee("", relation), false);
  }
});

test("who asked whom", () => {
  const row = (user_id: string, friend_id: string, status: string) => ({ user_id, friend_id, status });
  assert.equal(relationOf("me", [row("me", "you", "pending")], "you"), "asked");
  assert.equal(relationOf("me", [row("you", "me", "pending")], "you"), "asks");
  assert.equal(relationOf("me", [row("you", "me", "accepted")], "you"), "friends");
  assert.equal(relationOf("me", [row("you", "me", "blocked")], "you"), "none");
  assert.equal(relationOf("me", [row("me", "other", "accepted"), row("you", "other", "accepted")], "you"), "none");
});

test("a search is a name and perhaps a number, and its signs are only signs", () => {
  assert.deepEqual(parseSearch(" Noah Berg #1930 "), { name: "Noah Berg", number: "1930" });
  assert.deepEqual(parseSearch("Noah#19"), { name: "Noah", number: "19" });
  assert.deepEqual(parseSearch("#1930"), { name: "", number: "1930" });
  assert.deepEqual(parseSearch("Blink 1982"), { name: "Blink 1982", number: "" });
  assert.deepEqual(parseSearch("C# major"), { name: "C# major", number: "" });
  assert.deepEqual(parseSearch("%_*\\"), { name: "\\%\\__\\\\", number: "" });
});

test("shared places are best first, and the same number one always has ink", () => {
  const shared = sharedOf(["a", "b", "c", "d"], ["a", "d", "x", "c"]);
  assert.deepEqual(shared, [{ id: "a", places: [1, 1] }, { id: "d", places: [4, 2] }, { id: "c", places: [3, 4] }]);
  assert.equal(shareInks(shared).get("a"), 1);
});

test("an ink stands for one only: the four best have one each, and the others none", () => {
  const names = [..."abcdefghij"];
  for (const yours of [names, names.toReversed(), [..."bacedgfihj"], [..."fghijabcde"], [..."jaibhcgdfe"]]) {
    const shared = sharedOf(names, yours), inks = shareInks(shared);
    assert.deepEqual([...inks], shared.slice(0, 4).map(({ id }, i) => [id, i + 1]));
  }
});

test("whoever is still among the four keeps the ink from one day to the next", () => {
  const four = (ids: string) => [...ids].map((id, i) => ({ id, places: [i + 1, i + 1] as [number, number] }));
  const before = shareInks(four("abcde"));
  assert.deepEqual([...shareInks(four("ecab"), before)], [["e", 4], ["c", 3], ["a", 1], ["b", 2]]);
  assert.deepEqual([...shareInks(four("xc"), before)], [["x", 1], ["c", 3]]);
});

/** The points of a band's middle, and how round it is there, in the units of a drawing whose lanes are `high` thousandths of its breadth. */
function pointsOf(path: string, depth: number, high: number) {
  const [from, start, ...rest] = path.match(/-?[\d.]+/g)!.slice(1).map(Number), points: { x: number; y: number; round: number }[] = [{ x: -10, y: from, round: Infinity }];
  for (let [x, y, i] = [start, from, 0]; i + 6 < rest.length; [x, y, i] = [rest[i + 4], rest[i + 5], i + 6]) for (let step = 0; step <= 100; step++) {
    const t = step / 100, u = 1 - t, [xs, ys] = [[x, rest[i], rest[i + 2], rest[i + 4]], [y, rest[i + 1], rest[i + 3], rest[i + 5]].map((y) => (y * high * depth) / 1000)];
    const at = ([a, b, c, d]: number[]) => u ** 3 * a + 3 * u * u * t * b + 3 * u * t * t * c + t ** 3 * d;
    const speed = ([a, b, c, d]: number[]) => 3 * (u * u * (b - a) + 2 * u * t * (c - b) + t * t * (d - c)), turn = ([a, b, c, d]: number[]) => 6 * (u * (c - 2 * b + a) + t * (d - 2 * c + b));
    points.push({ x: at(xs), y: (at(ys) * 1000) / depth / high, round: Math.hypot(speed(xs), speed(ys)) ** 3 / Math.abs(speed(xs) * turn(ys) - speed(ys) * turn(xs)) });
  }
  return points;
}

test("a band is one line that nothing cuts, and what is not shared stops on its own side", () => {
  for (const [left, right] of [[0, 9], [9, 0], [2.37, 2.4], [3, 3], [3, 3.0001]]) assert.match(throughPath(left, right, 10), /^M-10 [\d.]+H348C([\d.]+ ){11}[\d.]+H1010$/);
  assert.equal(throughPath(2, null, 10), "M-10 250H398");
  assert.equal(throughPath(null, 2, 10), "M1010 250H602");
});

// The stroke has one breadth wherever its middle is rounder than half of it: a sharper bend has a corner on its inside
test("a band is as broad in its bend as at its ends, on every screen, also on its way from one day to the next", () => {
  for (const [screen, height] of [[320, 640], [390, 844], [480, 900], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]]) for (let depth = 2; depth <= 10; depth++) {
    const phone = screen < 768, drawn = phone ? screen : 1.5 * screen, room = height - (phone ? 458 : 470); // the measures of .two-time in friends.css
    const lane = Math.min(Math.max(room / depth, phone ? 44 : 41), phone ? 608 / depth : 672 / depth, phone ? 80 + 96 / depth : 96 + 192 / depth);
    for (let way = 0.1; way < depth; way += 0.1) {
      const round = Math.min(...pointsOf(throughPath(0, way, depth), depth, (1000 * lane) / drawn).map(({ round }) => round)) / ((500 * (lane - 5)) / drawn);
      assert.ok(round > (phone && depth < 7 ? 0.55 : 1), `${round.toFixed(2)} at ${screen}, ${depth} lanes, ${way.toFixed(1)} of them on its way`);
    }
  }
});

test("a name gives way to the bend of a band on top of it, and to no other", () => {
  const none = [0, 0], all = (lane: number, band: [number, number], depth: number, high: number) => { const [clear, byLane] = clearOf(lane, [band], depth); return clear + byLane * high; };
  assert.deepEqual(clearOf(1, [], 10), none);
  assert.deepEqual(clearOf(1, [[0, 0], [5, 5]], 10), none, "level or far away");
  assert.deepEqual(clearOf(1, [[1, 9]], 10), none, "its own band");
  assert.deepEqual(clearOf(2, [[1, 0], [3, 9]], 10), none, "they bend away from it");
  assert.deepEqual(clearOf(8, [[9, 0]], 10), clearOf(1, [[0, 9]], 10), "up as down");
  for (let depth = 2; depth <= 10; depth++) for (const high of [25, 60, 110, 140, Math.min(330, 1400 / depth)]) for (let way = 1; way < depth; way++) {
    const band = pointsOf(throughPath(0, way, depth), depth, high), far = (x: number, lane: number) => Math.min(...band.map((point) => Math.hypot(point.x - x, (point.y * depth) / 1000 * high - lane * high)));
    for (let lane = 1; lane <= way; lane++) {
      const clear = all(lane, [0, way], depth, high), at = `lane ${lane}, ${way} of ${depth}, ${high} high`;
      assert.ok(clear <= Math.max(31, 0.36 * high - 18) + 3, `${clear}: friends.css counts on it: ${at}`);
      for (const part of [0.09, 0.5, 0.91]) assert.ok(far(387.5 - clear, lane + part) >= high / 2 - 2, `${far(387.5 - clear, lane + part) - high / 2} under the band: ${at}, part ${part}`);
    }
    for (const part of [0.1, 0.5, 0.9]) assert.ok(far(385, part) <= high / 2, `off its own band: ${way} of ${depth}, ${high} high`);
  }
});
