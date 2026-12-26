import { test } from "node:test";
import assert from "node:assert/strict";
import { accounts, RANGES, topItems, visitsOf } from "@/scripts/stand-in/history.mjs";
import { bendsOf, clearOf, layersOf, maySee, parseSearch, relationOf, shareInks, sharedOf, throughPath } from "./friends";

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
    for (let way = 0.1; way < depth; way += 0.1) for (const bend of [0, phone ? 40 : 60]) {
      const round = Math.min(...pointsOf(throughPath(0, way, depth, bend), depth, (1000 * lane) / drawn).map(({ round }) => round)) / ((500 * (lane - 5)) / drawn);
      assert.ok(round > (phone && depth < 7 ? (bend ? 0.43 : 0.55) : bend ? (phone ? 0.7 : 0.9) : 1), `${round.toFixed(2)} at ${screen}, ${depth} lanes, bend ${bend}, ${way.toFixed(1)} of them on its way`);
    }
  }
});

test("a name gives way to the bend of its own band and of one on top of it, and to no other", () => {
  const all = (...bands: [number, number, number][]) => Object.values({ ...clearOf(1, bands, 10), ...clearOf(1, bands, 10, true) }), none = [0, 0, 0];
  assert.deepEqual(all(), none);
  assert.deepEqual(all([0, 0, 0], [5, 5, 0]), none, "level or far away");
  assert.deepEqual(all([2, 9, 0], [0, 0, 0]), none, "it bends away");
  assert.deepEqual(clearOf(8, [[9, 0, -20]], 10), clearOf(1, [[0, 9, -20]], 10), "up as down");
  // A song's name lies over its artist: each has its own room, on longer lanes
  const words = [["all", 387.5, [0.1, 0.5, 0.9]], ["name", 440, [0.17, 0.5]], ["by", 440, [0.5, 0.84]]] as const;
  for (const bend of [-60, -40, -20, 0, 20, 40, 60]) for (let depth = 2; depth <= 10; depth++) for (const [high, wide] of [[57, 0], [92, 0], [113, 0], [137, 0], [Math.min(330, 1400 / depth), 0], [20, 1], [Math.min(170, 600 / depth), 1]]) for (let way = 1; way < depth; way++) for (const up of [false, true]) {
    if (!wide && Math.abs(bend) > 40) continue;
    const [from, to] = up ? [way, 0] : [0, way], band = pointsOf(throughPath(from, to, depth, bend), depth, high), far = (x: number, lane: number) => Math.min(...band.map((point) => Math.hypot(point.x - x, ((point.y * depth) / 1000) * high - lane * high)));
    for (let lane = 0; lane <= way; lane++) for (const [which, end, parts] of wide ? words.slice(0, 1) : words) {
      const room = clearOf(lane, [[from, to, bend]], depth, !!wide, end, which), clear = wide ? room["--clear-wide"] : Math.max(0, (room["--clear"] ?? room["--by"]) + (room["--clear-lane"] ?? room["--by-lane"]) * high), at = `${which} of lane ${lane}, ${from} to ${to} of ${depth}, ${high} high, bend ${bend}`;
      for (const part of parts) {
        const off = far(end - 2.5 - clear, lane + part) - high / 2;
        assert.ok(lane !== from ? off >= -3 : off <= 3, `${off.toFixed(1)} ${lane !== from ? "under the band" : "off its own band"}: ${at}, part ${part}`);
      }
    }
  }
});

test("bands that go the same way bend apart, the one that ends further on first, and those that part stay where they are", () => {
  assert.deepEqual(bendsOf([[7, 1], [8, 2]], 10), [-40, 40]);
  assert.deepEqual(bendsOf([[1, 7], [2, 8]], 10), [40, -40]);
  assert.deepEqual(bendsOf([[9, 1], [7, 2]], 10), [-40, 40], "they change places");
  assert.deepEqual(bendsOf([[9, 1], [7, 2]], 10, true), [-50, 50], "on a computer");
  for (const apart of [[[3, 1], [5, 8]], [[2, 2], [3, 3]], [[9, 7], [3, 1]], [[4, 0]], []] as [number, number][][]) assert.deepEqual(bendsOf(apart, 10), apart.map(() => 0));
});

/** Every way in which two of the example accounts share two or more on a saved day: the places in the usual order (any-day.tsx), first those with an ink, and on how many days. */
function savedDays() {
  const [maja, ...others] = accounts.filter(({ key }) => ["maja", "noah", "iris", "elif", "stranger", "long", "daily"].includes(key)), mine = new Set(visitsOf(maja));
  const seen = new Map<string, { places: [number, number][]; inks: number; days: number }>();
  for (const friend of others) for (const range of Object.keys(RANGES)) for (const kind of ["artists", "tracks"]) {
    const came = new Set<string>();
    for (const ago of [...visitsOf(friend).filter((day: number) => mine.has(day)), Math.min(friend.lastSeen, maja.lastSeen)]) {
      const [theirs, yours] = [friend, maja].map((one) => (topItems(one, range, ago) as Record<string, { id: string }[]>)[kind].slice(0, 10).map(({ id }) => id));
      for (const id of [...theirs, ...yours]) came.add(id);
      const shared = sharedOf(theirs, yours), inks = shareInks(shared), order = [...came], under = ({ id }: { id: string }) => order.indexOf(id) + (inks.has(id) ? 0 : 1e5);
      const places = shared.sort((a, b) => under(a) - under(b)).map(({ places: [a, b] }): [number, number] => [a - 1, b - 1]), key = `${places.join(" ")} ${inks.size}`;
      if (places.length > 1) seen.set(key, { places, inks: inks.size, days: (seen.get(key)?.days ?? 0) + 1 });
    }
  }
  assert.ok(seen.size > 200, `${seen.size} days that differ`);
  return [...seen.values()];
}
const saved = savedDays(), said = (places: number[][]) => places.map((two) => two.map((n) => n + 1).join(">")).join(" ");
/** The bands of a day as the page draws them, from the top. */
function drawnOf({ places, inks }: { places: [number, number][]; inks: number }, wide: boolean) {
  const fromTop = places.toSorted((a, b) => a[0] - b[0]), bends = bendsOf(fromTop, 10, wide), bands = places.map((place): [number, number, number] => [...place, bends[fromTop.indexOf(place)]]);
  return [...layersOf(bands.slice(0, inks), 10, wide).map((i) => bands[i]), ...bands.slice(inks)];
}

// The breadth of each shared band that another one, which it never crosses, leaves to be seen
test("no shared band is squeezed to a sliver by its neighbour on any saved day", () => {
  type Dot = { x: number; y: number };
  const between = (dot: Dot, line: Dot[]) => {
    let [least, side] = [Infinity, 0];
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]], [p, q] = [b.x - a.x, b.y - a.y], t = Math.max(0, Math.min(1, ((dot.x - a.x) * p + (dot.y - a.y) * q) / (p * p + q * q || 1)));
      const far = Math.hypot(a.x + t * p - dot.x, a.y + t * q - dot.y);
      if (far < least) [least, side] = [far, p * (dot.y - a.y) - q * (dot.x - a.x)];
    }
    return { far: least, side };
  };
  // The breadth of the drawing and of a lane in px, and the least that is left. A phone has room for two bands whole, not for three
  for (const [screen, wide, lane, floor] of [[320, 320, 44, 17], [390, 390, 44, 21], [430, 430, 47.4, 23], [768, 1152, 55.4, 28], [1440, 2160, 43, 33]]) for (const day of saved) {
    const bands = drawnOf(day, screen >= 768), high = (1000 * lane) / wide, px = wide / 1000;
    const lines = bands.map(([a, b, bend]) => pointsOf(throughPath(a, b, 10, bend), 10, high).filter((_, n) => n % 5 === 1).map(({ x, y }) => ({ x: x * px, y: (y * 10 * lane) / 1000 })));
    bands.forEach((band, i) => {
      const beside = lines.filter((_, j) => j < i && (band[0] - bands[j][0]) * (band[1] - bands[j][1]) > 0);
      for (const dot of lines[i]) {
        const hidden = [0, 0];
        for (const line of beside) { const { far, side } = between(dot, line), n = side > 0 ? 0 : 1; hidden[n] = Math.max(hidden[n], lane - far); }
        const left = lane - 5 - hidden[0] - hidden[1];
        assert.ok(left > floor, `${left.toFixed(1)} px of ${said([band.slice(0, 2)])} at ${screen}: ${said(day.places)}`);
      }
    });
  }
});

// Every day is drawn dot by dot, with the space between two bands, and what hangs together is counted
test("bands that cross leave no splinter between them", () => {
  for (const [screen, wide, lane, dot, from, to, most] of [[390, 390, 44, 1.5, 136, 253, 10], [1440, 2160, 43, 3, 752, 1409, 1]]) {
    const across = (to - from) / dot, down = Math.floor((lane * 10) / dot), fields = new Map<string, Float32Array>();
    /** How far every dot is from the middle of a band, squared. */
    const field = ([a, b, bend]: [number, number, number]) => {
      const known = fields.get(`${a} ${b} ${bend}`);
      if (known) return known;
      const far = new Float32Array(across * down).fill(Infinity), reach = lane / 2 + 3, high = (1000 * lane) / wide;
      const points = [...pointsOf(throughPath(a, b, 10, bend), 10, high).filter((_, n) => n % 10 === 1), { x: 1010, y: 100 * (b + 0.5) }].map(({ x, y }) => [(x * wide) / 1000, (y * lane) / 100]);
      points.unshift([-10, points[0][1]]);
      for (let i = 1; i < points.length; i++) {
        const [[ax, ay], [bx, by]] = [points[i - 1], points[i]], run = bx - ax, fall = by - ay, long = run * run + fall * fall || 1;
        for (let y = Math.max(0, Math.floor((Math.min(ay, by) - reach) / dot)); y < Math.min(down, (Math.max(ay, by) + reach) / dot); y++) for (let x = Math.max(0, Math.floor((ax - reach - from) / dot)); x < Math.min(across, (bx + reach - from) / dot); x++) {
          const px = from + (x + 0.5) * dot - ax, py = (y + 0.5) * dot - ay, t = Math.max(0, Math.min(1, (px * run + py * fall) / long));
          far[y * across + x] = Math.min(far[y * across + x], (px - t * run) ** 2 + (py - t * fall) ** 2);
        }
      }
      fields.set(`${a} ${b} ${bend}`, far);
      return far;
    };
    let days = 0;
    const which: string[] = [], gap = ((lane + 5) / 2) ** 2, ink = ((lane - 5) / 2) ** 2;
    for (const day of saved) {
      const bands = drawnOf(day, screen >= 768).slice(0, day.inks).map(field), owner = new Int8Array(across * down).fill(-1); // what has no ink lies under them all
      for (let i = 0; i < owner.length; i++) for (let top = 0; top < bands.length; top++) if (bands[top][i] < gap) { if (bands[top][i] < ink) owner[i] = top; break; }
      let loose = false;
      for (let first = 0; first < owner.length; first++) {
        const band = owner[first], piece = [first];
        if (band < 0) continue;
        let [left, right, top, bottom] = [across, 0, down, 0];
        owner[first] = -1;
        for (const i of piece) {
          const x = i % across, y = (i - x) / across;
          [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
          for (let p = Math.max(0, x - 1); p <= Math.min(across - 1, x + 1); p++) for (let q = y - 1; q <= y + 1; q++) {
            const next = q * across + p;
            if (owner[next] === band) { owner[next] = -1; piece.push(next); }
          }
        }
        // One dot is the tip of a wedge; what reaches a side hangs together with its lane
        loose ||= piece.length > 1 && left > 0 && right < across - 1 && Math.hypot(right - left + 1, bottom - top + 1) * dot < lane;
      }
      if (loose) { days += day.days; which.push(said(day.places)); }
    }
    assert.ok(days <= most, `${days} days with a splinter at ${screen}: ${which.join(" | ")}`);
  }
});
