import { test } from "node:test";
import assert from "node:assert/strict";
import { closestDay, commonOf, dayIndex, firstText, newNumberOne, sameMonths, sharedDays, span, whoFirst, type DayLists, type First, fetchProven, newToYou, oneIdEach } from "./friends-time";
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

test("what is in common is counted of the shorter list", () => {
  assert.deepEqual(days.map(commonOf), ["2 of 3", "2 of 3", "0 of 1", "1 of 3"]);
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
  assert.deepEqual(whoFirst(daily("2026-01-10", "33333333333333333"), daily("2026-01-01", "44.......................4")), null);
  assert.deepEqual(whoFirst(daily("2026-01-10", "............3333"), daily("2026-01-01", "44..................4")), { first: "yours", days: 1 });
});

test("on the first day that both have a list from, in the same week, on one side only, or never", () => {
  assert.deepEqual(whoFirst(daily("2026-01-01", "3333333333"), daily("2026-01-05", "44..")), { first: "before", day: "2026-01-05" });
  assert.deepEqual(whoFirst(daily("2026-01-01", "...3333333"), daily("2026-01-01", "......4444")), { first: "together" });
  // A few days after a first day on which the other already had it: that may have been for years
  assert.deepEqual(whoFirst(daily("2026-01-01", "3333333333"), daily("2026-01-01", "...4444444")), { first: "theirs", days: 3 });
  assert.equal(whoFirst(daily("2026-01-01", "33"), daily("2026-01-01", "..")), null);
  assert.equal(whoFirst(daily("2026-01-01", "3"), []), null);
});

test("a pause in somebody's lists is never taken for a time without the name", () => {
  const lists = (...some: [string, string][]) => some.flatMap(([from, places]) => daily(from, places)), none = ".".repeat(30), both = (a: Point[], b: Point[]) => [whoFirst(a, b), whoFirst(b, a)];
  const swapped = (what: First | null) => what && (what.first === "theirs" ? { ...what, first: "yours" as const } : what.first === "yours" ? { ...what, first: "theirs" as const } : what);
  const check = (a: Point[], b: Point[], what: First | null, name: string) => assert.deepEqual(both(a, b), [what, swapped(what)], name);
  // Theirs came on 2 March. Without a pause yours came on 11 May, 70 days later
  const theirs = lists(["2026-01-01", none + none + "3".repeat(140)]);
  check(theirs, lists(["2026-01-01", none.repeat(4) + ".........." + "4".repeat(70)]), { first: "theirs", days: 70 }, "no pause");
  check(theirs, lists(["2026-01-01", none], ["2026-05-11", "4".repeat(70)]), null, "the pause of the later one hides the first day");
  check(theirs, lists(["2026-01-01", none], ["2026-04-10", none + "." + "4".repeat(70)]), null, "a pause while the other got it, with lists without it after that");
  check(theirs, lists(["2026-01-01", ".........."], ["2026-02-20", none.repeat(2) + none + "4".repeat(50)]), null, "a pause before the other got it");
  check(theirs, lists(["2026-01-01", none.repeat(3)], ["2026-05-11", "4".repeat(70)]), { first: "theirs", days: 0 }, "a pause after the other got it: the order is certain, the time between is not");
  check(lists(["2026-01-01", none], ["2026-03-02", "3".repeat(140)]), lists(["2026-01-01", none.repeat(4) + "4".repeat(70)]), { first: "theirs", days: 0 }, "a pause of the first one");
  check(lists(["2026-01-01", "."], ["2026-06-10", "333"]), lists(["2026-01-01", "."], ["2026-06-12", "4"]), null, "both came back in the same week");
  check(theirs, lists(["2026-01-01", none.repeat(4)], ["2026-05-10", "4".repeat(70)]), { first: "theirs", days: 69 }, "ten days do little to ten weeks");
  check(lists(["2026-01-01", none + "3".repeat(90)]), lists(["2026-01-01", none + ".........."], ["2026-02-20", "4".repeat(50)]), { first: "theirs", days: 0 }, "but much to three");
  check(lists(["2026-01-01", none], ["2026-02-10", "3".repeat(60)]), lists(["2026-01-01", none + "..............44"]), null, "the first one's pause is longer than the lead");
  // The first day itself: an old list says nothing about it
  check(lists(["2025-01-01", "."], ["2026-06-12", "3"]), lists(["2026-06-01", "444444444444"]), null, "an old list without it, then a pause");
  check(lists(["2025-01-01", "3"], ["2026-06-12", "3"]), lists(["2026-06-01", "444444444444"]), null, "an old list with it, then a pause");
  // A pause when both have had it for long changes nothing
  check(lists(["2026-01-01", none + "33"], ["2026-06-01", "33"]), lists(["2026-01-01", none.repeat(2) + "44"], ["2026-06-01", "44"]), { first: "theirs", days: 30 }, "a pause afterwards");
});

test("the headline says what happened, for you and for another friend", () => {
  const say = (what: First, yours: string | null = null) => firstText(what, "Ferro Norte", "Iris", yours).replaceAll("\u00a0", " ");
  assert.equal(say({ first: "theirs", days: 92 }), "Iris had Ferro Norte 3 months before you");
  assert.equal(say({ first: "yours", days: 15 }), "You had Ferro Norte 2 weeks before Iris");
  assert.equal(say({ first: "yours", days: 15 }, "Noah"), "Noah had Ferro Norte 2 weeks before Iris");
  assert.equal(say({ first: "theirs", days: 3 }), "Iris had Ferro Norte before you");
  assert.equal(say({ first: "together" }), "You both got Ferro Norte the same week");
  assert.equal(say({ first: "before", day: "2026-05-10" }), "You both had Ferro Norte by 10 May");
  assert.deepEqual([3, 7, 27, 28, 45, 46, 700, 740].map(span), [null, "1\u00a0week", "4\u00a0weeks", "1\u00a0month", "1\u00a0month", "2\u00a0months", "23\u00a0months", "2\u00a0years"]);
});

test("both bands run through the same months, and what was there on the first day stands there from the start", () => {
  const [theirs, yours] = sameMonths(daily("2026-01-01", "3333333333"), daily("2026-01-05", ".444"));
  assert.deepEqual([theirs[0], yours[0]], [{ at: "2026-01-05T00:00:00.000Z", rank: 3 }, { at: "2026-01-05T00:00:00.000Z", rank: null }]);
  assert.equal(theirs.at(-1)!.at, yours.at(-1)!.at);
  assert.equal(yours.at(-1)!.rank, 4);
  assert.equal(new Set(theirs.map(({ at }) => at)).size, theirs.length);
  assert.deepEqual(sameMonths(daily("2026-01-01", "3333333333"), daily("2026-01-01", "44"))[1].at(-1), { at: "2026-01-10T00:00:00.000Z", rank: null, unknown: true }); // a list from long ago says nothing about today
});

test("a number one is new for seven days after it took over from another", () => {
  const ones = (...rows: [string, string][]) => rows.map(([id, at]) => ({ id, at: `${at}T05:00:00Z` })), now = new Date("2026-01-20T12:00:00Z");
  assert.equal(newNumberOne(ones(["a", "2026-01-19"], ["a", "2026-01-15"], ["b", "2026-01-14"]), now), "2026-01-15T05:00:00Z");
  assert.equal(newNumberOne(ones(["a", "2026-01-19"], ["a", "2026-01-10"], ["b", "2026-01-09"]), now), null);
  assert.equal(newNumberOne(ones(["a", "2026-01-19"], ["a", "2026-01-18"]), now), null);
  assert.equal(newNumberOne(ones(["a", "2026-01-19"]), now), null);
});

const cry = (id: string, artistId = "x") => ({ id, name: "Cry", artistId });
const tens = (...lists: string[][]) => lists.map((ids, i) => on(`2026-01-0${i + 1}`, ...ids));

test("a song that two people have from different releases is one song, under your id", () => {
  const ids = (left: string[][], right: string[][], below: string[][] = []) => oneIdEach([cry("a"), cry("b"), cry("c", "y")], tens(...left), tens(...right), below.flatMap((ids, i) => ids.map((id) => ({ list: `2026-01-0${i + 1}`, id })))).map((lists) => lists.map(({ ids }) => ids));
  assert.deepEqual(ids([["a"], ["a", "c"]], [["c"], ["b"]]), [[["b"], ["b", "c"]], [["c"], ["b"]]]);
  assert.deepEqual(ids([[], ["a"]], [["b"], []]), [[[], ["b"]], [["b"], []]]); // theirs is newer, but a link on your side needs yours
  assert.deepEqual(ids([["a", "b"], ["a"]], [[], ["b"]]), [[["a", "b"], ["b"]], [[], ["b"]]]); // on one list they are two
});

test("a release in their top ten is not yours when yours stands further down on the same list", () => {
  const [left] = oneIdEach([cry("a"), cry("b")], [{ ...on("2026-01-01", "a"), id: "theirs" }], [on("2026-01-01", "b")], [{ list: "theirs", id: "b" }]);
  assert.deepEqual(left[0].ids, ["a"]);
});

/** A database that answers with these lists for each person, and with these places of other releases. */
const people = (lists: Record<string, { at: string; places: Record<string, number> }[]>, others: { user: string; list: string; id: string; rank: number }[] = []) => ({ from: (table: string) => {
  let user = "", ids: string[] = [], one: string | undefined, named = false;
  const query = {
    select: () => query, order: () => query, limit: () => query, range: () => query, filter: () => query, not: () => query, or: (what: string) => { one = what.match(/track_id\.eq\."(\w+)"/)![1]; named = what.includes("track_name"); return query; },
    eq: (column: string, value: string) => { if (column === "user_id") user = value; return query; },
    in: (column: string, values: string[]) => { if (column.startsWith("places")) ids = values; return query; },
    then: (done: (answer: { data: unknown[]; error: null }) => void) => done({ error: null, data: table === "snapshots"
      ? lists[user].map(({ at, places }) => ({ id: `${user} ${at}`, created_at: `${at}T05:00:00Z`, places: ids.filter((id) => id in places).map((id) => ({ id })) }))
      : one ? lists[user].filter(({ places }) => one! in places || (named && Object.keys(places).length)) : others.map((row) => ({ ...cry(row.id), ...row })) }),
  };
  return query;
} }) as unknown as Parameters<typeof fetchProven>[0];

test("who had it first is known also when a friend has another release", async () => {
  const lists: Parameters<typeof people>[0] = { me: [{ at: "2026-01-01", places: {} }, { at: "2026-01-02", places: { mine: 3 } }], noah: [{ at: "2026-01-01", places: { theirs: 5 } }, { at: "2026-01-02", places: { theirs: 4 } }] };
  const others = [{ user: "noah", list: "noah 2026-01-01", id: "theirs", rank: 5 }, { user: "noah", list: "noah 2026-01-02", id: "theirs", rank: 4 }];
  assert.deepEqual(await fetchProven(people(lists, others), "noah", "me", "track", "short_term", [cry("mine")]), ["mine"]);
  assert.deepEqual(await fetchProven(people(lists), "noah", "me", "track", "short_term", [cry("mine")]), []);
});

test("of two releases on a friend's list the one you never had is new to you, also when the other stands far below it", async () => {
  const theirs = [cry("one"), cry("other")].map((item, i) => ({ ...item, by: "X", imageUrl: null, rank: 1 + 14 * i })), lists = { me: [{ at: "2026-01-01", places: { one: 3 } }] };
  assert.deepEqual((await newToYou(people(lists), "me", "track", theirs, [])).map(({ id }) => id), ["other"]);
});
