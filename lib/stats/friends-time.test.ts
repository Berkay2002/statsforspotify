import { test } from "node:test";
import assert from "node:assert/strict";
import { closestDay, dayIndex, firstText, newNumberOne, sameMonths, sharedDays, span, whoFirst, type DayLists, type First } from "./friends-time";
import type { Point } from "./history";

const on = (day: string, ...ids: string[]) => ({ id: day, at: `${day}T05:00:00Z`, ids });
/** One list a day from `from`: "..3" is two days without it and then number three. */
const daily = (from: string, places: string): Point[] => [...places].map((place, i) => ({ at: new Date(Date.parse(from) + i * 86_400_000).toISOString(), rank: place === "." ? null : Number(place) }));

test("only days on which both have a list, and last the newest list of each", () => {
  const days = sharedDays([on("2026-01-01", "a"), on("2026-01-02", "b"), on("2026-01-04", "c")], [on("2026-01-02", "x"), on("2026-01-03", "y")]);
  assert.deepEqual(days, [{ day: "2026-01-02", left: ["b"], right: ["x"] }, { day: "2026-01-04", left: ["c"], right: ["y"] }]);
  // Saved on the same day at another hour is the same day, and then today is not there twice
  assert.equal(sharedDays([{ id: "1", at: "2026-01-02T23:59:00Z", ids: ["b"] }], [on("2026-01-02", "x")]).length, 1);
});

test("with only one person's lists it is that person's days, and without any there are none", () => {
  assert.deepEqual(sharedDays([on("2026-01-01", "a"), on("2026-01-02", "b")], []).map(({ left, right }) => [left, right]), [[["a"], []], [["b"], []]]);
  assert.deepEqual(sharedDays([], []), []);
});

const days: DayLists[] = [
  { day: "2026-01-01", left: [0, 1, 2], right: [2, 1, 5] }, { day: "2026-01-05", left: [0, 1, 2], right: [1, 0, 5] },
  { day: "2026-01-06", left: [0, 1], right: [5] }, { day: "2026-01-20", left: [0, 1, 2], right: [0, 6, 7] },
];

test("the closest day has the most names in common, the latest when there are several, and is not today", () => {
  assert.deepEqual(closestDay(days), { index: 1, count: 2 });
  assert.equal(closestDay([...days, { day: "2026-01-21", left: [0, 1, 2], right: [2, 1, 0] }]), null);
  assert.equal(closestDay([{ day: "2026-01-01", left: [0], right: [1] }, { day: "2026-01-02", left: [0], right: [1] }]), null);
  assert.equal(closestDay([]), null);
});

test("an address finds its day, or the nearest there is, and nonsense is today", () => {
  assert.equal(dayIndex(days, "2026-01-05"), 1);
  assert.equal(dayIndex(days, "2026-01-07"), 2);
  assert.equal(dayIndex(days, "1999-01-01"), 0);
  assert.equal(dayIndex(days, "2030-01-01"), 3);
  for (const nonsense of [undefined, "", "yesterday", "2026-13-45", "2026-1-5", ["2026-01-05"]]) assert.equal(dayIndex(days, nonsense), 3);
});

test("who had it first is only said when the other had a list without it at that time", () => {
  const long = ".".repeat(80);
  assert.deepEqual(whoFirst(daily("2026-01-01", `..${long}33`), daily("2026-01-01", ".4444".padEnd(84, "4"))), { first: "yours", days: 81 });
  assert.deepEqual(whoFirst(daily("2026-01-01", "3".repeat(90)), daily("2026-01-01", `${long}4444444444`)), { first: "theirs", days: 80 });
  // They had it before you had any list: from your first list on it is proven, and only from then
  assert.deepEqual(whoFirst(daily("2025-06-01", "3".repeat(300)), daily("2026-01-01", `${long}4`)), { first: "theirs", days: 80 });
  // You had it once, before they had any list: nobody knows
  assert.deepEqual(whoFirst(daily("2026-01-10", "33333333333333333"), daily("2026-01-01", "44.......................4")), { first: "unknown" });
  assert.deepEqual(whoFirst(daily("2026-01-10", "............3333"), daily("2026-01-01", "44..................4")), { first: "yours", days: 1 });
});

test("on the first day that both have a list from, in the same week, on one side only, or never", () => {
  assert.deepEqual(whoFirst(daily("2026-01-01", "3333333333"), daily("2026-01-05", "44..")), { first: "before", day: "2026-01-05" });
  assert.deepEqual(whoFirst(daily("2026-01-01", "...3333333"), daily("2026-01-01", "......4444")), { first: "together" });
  // A few days after a first day on which the other already had it: that may have been for years
  assert.deepEqual(whoFirst(daily("2026-01-01", "3333333333"), daily("2026-01-01", "...4444444")), { first: "theirs", days: 3 });
  assert.deepEqual(whoFirst(daily("2026-01-01", "33"), daily("2026-01-01", "..")), { only: "theirs" });
  assert.deepEqual(whoFirst(daily("2026-01-01", "3"), []), { only: "theirs" });
  assert.equal(whoFirst(daily("2026-01-01", ".."), []), null);
});

test("the headline says what happened, for you and for another friend", () => {
  const say = (what: First, yours: string | null = null) => firstText(what, "Ferro Norte", "Iris", yours).replaceAll("\u00a0", " ");
  assert.equal(say({ first: "theirs", days: 92 }), "Iris had Ferro Norte 3 months before you");
  assert.equal(say({ first: "yours", days: 15 }), "You had Ferro Norte 2 weeks before Iris");
  assert.equal(say({ first: "yours", days: 15 }, "Noah"), "Noah had Ferro Norte 2 weeks before Iris");
  assert.equal(say({ first: "theirs", days: 3 }), "Iris had Ferro Norte before you");
  assert.equal(say({ first: "together" }), "You both got Ferro Norte the same week");
  assert.equal(say({ first: "before", day: "2026-05-10" }), "You both had Ferro Norte by 10 May");
  assert.equal(say({ first: "unknown" }), "You have both had Ferro Norte");
  assert.equal(say({ first: "unknown" }, "Noah"), "Iris and Noah both have had Ferro Norte");
  assert.equal(say({ only: "theirs" }), "Ferro Norte has only been on Iris’s lists");
  assert.equal(say({ only: "yours" }), "Ferro Norte has only been on your lists");
  assert.deepEqual([3, 7, 27, 28, 45, 46, 700, 740].map(span), [null, "1\u00a0week", "4\u00a0weeks", "1\u00a0month", "1\u00a0month", "2\u00a0months", "23\u00a0months", "2\u00a0years"]);
});

test("both bands run through the same months, and what was there on the first day stands there from the start", () => {
  const [theirs, yours] = sameMonths(daily("2026-01-01", "3333333333"), daily("2026-01-05", ".444"));
  assert.deepEqual([theirs[0], yours[0]], [{ at: "2026-01-05T00:00:00.000Z", rank: 3 }, { at: "2026-01-05T00:00:00.000Z", rank: null }]);
  assert.equal(theirs.at(-1)!.at, yours.at(-1)!.at);
  assert.equal(yours.at(-1)!.rank, 4);
  assert.equal(new Set(theirs.map(({ at }) => at)).size, theirs.length);
});

test("a number one is new for seven days after it took over from another", () => {
  const ones = (...rows: [string, string][]) => rows.map(([id, at]) => ({ id, at: `${at}T05:00:00Z` })), now = new Date("2026-01-20T12:00:00Z");
  assert.equal(newNumberOne(ones(["a", "2026-01-19"], ["a", "2026-01-15"], ["b", "2026-01-14"]), now), "2026-01-15T05:00:00Z");
  assert.equal(newNumberOne(ones(["a", "2026-01-19"], ["a", "2026-01-10"], ["b", "2026-01-09"]), now), null);
  assert.equal(newNumberOne(ones(["a", "2026-01-19"], ["a", "2026-01-18"]), now), null);
  assert.equal(newNumberOne(ones(["a", "2026-01-19"]), now), null);
});
