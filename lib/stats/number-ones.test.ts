import assert from "node:assert/strict";
import { test } from "node:test";
import { daysText, dayWithYear, fetchSavedNames, inkReigns, labelsOf, monthsText, namedInside, reignsOf, shortStays, showsAYear, stripOf, underNewestIds, withNewestNames, yearsOf } from "./number-ones";

const now = new Date("2026-12-25T10:00:00Z");
const lists = (...all: [string, string][]) => all.map(([name, date]) => ({ id: name, name, at: `${date}T06:00:00Z` }));

test("lists in a row with the same artist are one reign", () => {
  const reigns = reignsOf(lists(["A", "2026-12-01"], ["A", "2026-12-02"], ["B", "2026-12-03"], ["A", "2026-12-04"]), now);
  assert.deepEqual(reigns.map(({ id, from, to }) => [id, from.slice(8, 10), to.slice(8, 10)]), [["A", "01", "02"], ["B", "03", "03"], ["A", "04", "04"]]);
});

test("whoever Spotify has renamed has the new name everywhere", () => {
  const renamed = lists(["A", "2026-12-01"], ["B", "2026-12-02"], ["A", "2026-12-03"], ["A", "2026-12-04"]).map((list, i) => (i === 3 ? { ...list, name: "New A" } : list));
  assert.deepEqual(reignsOf(renamed, now).map(({ id, name }) => [id, name]), [["A", "New A"], ["B", "B"], ["A", "New A"]]);
});

test("whoever was number one earlier has the name of today's list, or else of the newest saved list, whatever the rank", () => {
  const reigns = reignsOf(lists(["Old Sixfold", "2026-04-28"], ["Old Gone", "2026-07-01"], ["Same", "2026-12-25"]), now);
  const today = [{ id: "Same", name: "Same" }, { id: "Old Sixfold", name: "Sixfold" }]; // lower today, under a new name
  const saved = [{ id: "Old Gone", name: "Gone" }, { id: "Old Sixfold", name: "Older Sixfold" }, { id: "Old Gone", name: "Older Gone" }]; // off today's list, renamed at a lower rank
  assert.deepEqual(withNewestNames(reigns, [...today, ...saved]).map(({ name }) => name), ["Sixfold", "Gone", "Same"]);
  assert.deepEqual(withNewestNames(reigns, []).map(({ name }) => name), ["Old Sixfold", "Old Gone", "Same"]);
});

test("whoever left this period before the new name came has it from another period, and never from someone else's lists", async () => {
  const row = (user_id: string, artist_id: string, artist_name: string, created_at: string, time_range: string) => ({ user_id, artist_id, artist_name, created_at, "snapshots.time_range": time_range });
  const saved = [
    row("me", "six", "Old Sixfold", "2026-10-01", "short_term"), row("me", "six", "Old Sixfold", "2026-10-01", "long_term"), row("me", "six", "Sixfold", "2026-12-24", "long_term"),
    row("me", "gone", "Gone", "2026-08-01", "short_term"), row("me", "other", "Other", "2026-12-24", "short_term"), row("you", "six", "Not mine", "2026-12-25", "short_term"),
  ];
  // As much of Supabase as the question needs: it filters, sorts and cuts the rows above
  const ask = (rows: typeof saved) => ({
    select: () => ask(rows), eq: (column: keyof (typeof saved)[0], value: string) => ask(rows.filter((r) => r[column] === value)),
    order: () => ask(rows.toSorted((a, b) => b.created_at.localeCompare(a.created_at))),
    limit: async (count: number) => ({ data: rows.slice(0, count).map((r) => ({ id: r.artist_id, name: r.artist_name })), error: null }),
  });
  const names = await fetchSavedNames({ from: () => ask(saved) } as never, "me", "artist", ["six", "gone", "never"]);
  assert.deepEqual(names, [{ id: "six", name: "Sixfold" }, { id: "gone", name: "Gone" }]);
  const reigns = reignsOf([{ id: "six", name: "Old Sixfold", at: "2026-10-01T06:00:00Z" }, { id: "gone", name: "Gone", at: "2026-10-02T06:00:00Z" }], now);
  assert.deepEqual(withNewestNames(reigns, names).map(({ name }) => name), ["Sixfold", "Gone"]);
});

test("no strip when nothing is left of the year but the last days", () => {
  const shows = (...all: [string, string][]) => showsAYear(stripOf(reignsOf(lists(...all), now), now));
  assert.equal(shows(["A", "2025-10-01"], ["A", "2025-10-02"], ["B", "2026-12-25"]), false);
  assert.equal(shows(["A", "2025-10-01"], ["A", "2025-10-02"]), false); // Spotify is down after a year away
  assert.equal(shows(["A", "2025-10-01"], ["A", "2025-10-02"], ["B", "2026-07-01"], ["B", "2026-07-02"], ["C", "2026-12-25"]), true);
  assert.equal(shows(["A", "2026-12-24"], ["B", "2026-12-25"]), true);
});

test("the strip is the last year without holes, except where no list was saved for a long time", () => {
  const parts = stripOf(reignsOf(lists(["A", "2024-01-01"], ["B", "2026-06-01"], ["B", "2026-06-05"], ["C", "2026-06-09"], ["C", "2026-06-13"], ["C", "2026-12-16"], ["C", "2026-12-25"]), now), now);
  assert.deepEqual(parts.map(({ id }) => id), ["B", "C", "C"]); // A ended before this year started
  assert.equal(parts[0].end, parts[1].start);
  assert.ok(parts[1].end < parts[2].start);
  assert.equal(Math.round(parts[2].end), 100);
});

test("a long time without a list ends a reign, also when it lasts up to today", () => {
  const saved = lists(["A", "2026-09-10"], ["A", "2026-09-16"]);
  assert.deepEqual(reignsOf(saved, now).map(({ until }) => until?.slice(0, 10)), ["2026-09-16"]);
  const live = [...saved, { id: "A", name: "A", at: now.toISOString() }];
  assert.deepEqual(reignsOf(live, now).map(({ from, until }) => [from.slice(0, 10), until?.slice(0, 10)]), [["2026-09-10", "2026-09-16"], ["2026-12-25", undefined]]);
  const parts = stripOf(reignsOf(live, now), now);
  assert.ok(parts[0].end < 10 && Math.round(parts[1].end) === 100);
});

const stripOfNames = (names: string) => stripOf(reignsOf(lists(...[...names].map((name, i): [string, string] => [name, `2026-12-${26 - names.length + i}`])), now), now);

test("only the four who were number one the longest have an ink, each their own", () => {
  const inks = inkReigns(stripOfNames("AAABCCDDDDEEF"));
  assert.deepEqual([...inks.keys()].sort(), ["A", "C", "D", "E"]);
  assert.deepEqual([...inks.values()].sort(), [1, 2, 3, 4]);
  assert.deepEqual([...inkReigns(stripOfNames("ABBA")).values()].sort(), [1, 2]);
});

test("only a name on the strip brings an ink, and it goes to the next longest instead", () => {
  const parts = stripOfNames("AAABCCDDDDEEF"), without = parts.filter(({ id }) => id !== "D");
  assert.deepEqual([...inkReigns(parts, without).keys()].sort(), ["A", "B", "C", "E"]);
  assert.equal(inkReigns(parts, []).size, 0);
});

test("a name stands inside its piece when it fits beside the margin of the page, and the one of today always", () => {
  const parts = [[0, 20], [20, 40], [40, 95], [95, 100]].map(([start, end], i) => ({ ...stripOfNames("ABCD")[i], start, end })), named = (need: number, wide: number) => namedInside(parts, () => need, wide).map(({ id }) => id).join("");
  assert.equal(named(10, 100), "ABCD"); // the last one takes 12.75, and the others have 18.4 for each 20
  assert.equal(named(16, 100), "BCD"); // the first piece also holds the margin
  assert.equal(named(18.4, 100), "CD");
  assert.equal(named(90, 100), "D");
});

test("of five who were there equally long the same four have the inks on every visit", () => {
  const parts = stripOfNames("ABCDE").map((part, i) => ({ ...part, start: 20 * i, end: 20 * i + 20 })), later = parts.map((part, i) => ({ ...part, end: part.end + i * 1e-12 }));
  assert.deepEqual(inkReigns(later), inkReigns(parts));
});

test("teal and purple stand beside each other only when nothing else is left", () => {
  const beside = (names: string) => {
    const parts = stripOfNames(names), inks = inkReigns(parts);
    return parts.slice(1).some(({ id }, i) => [inks.get(parts[i].id), inks.get(id)].sort().join("") === "34");
  };
  for (const names of ["ABCD", "ABACAD", "ABCDAB", "DCBAEBD"]) assert.ok(!beside(names), names);
  assert.equal(inkReigns(stripOfNames("ABCDACBDA")).size, 4); // all four beside each other
});

test("a single list between two pauses can still be seen", () => {
  const parts = stripOf(reignsOf(lists(["A", "2026-01-01"], ["A", "2026-01-02"], ["B", "2026-06-01"], ["C", "2026-12-24"], ["C", "2026-12-25"]), now), now);
  assert.deepEqual(parts.map(({ start, end }) => Math.round(end - start)), [2, 2, 2]);
  assert.ok(parts[0].start === 0 && Math.abs(parts[2].end - 100) < 1e-6 && parts[1].start - parts[0].end > 30);
});

test("the months under a piece, and the year only when it is needed", () => {
  const july = new Date("2026-07-10T10:00:00Z"), reigns = reignsOf(lists(["A", "2026-04-20"], ["B", "2026-05-02"], ["B", "2026-05-20"], ["B", "2026-06-05"], ["B", "2026-06-20"], ["C", "2026-07-01"], ["C", "2026-07-10"]), july);
  assert.deepEqual(reigns.map((reign) => monthsText(reign, july)), ["Apr", "May to Jun", "Jul to today"]);
  const text = (from: string, to: string | null) => monthsText({ from, to: to ?? now.toISOString(), until: to }, now);
  assert.deepEqual([text("2025-12-30T06:00:00Z", null), text("2024-06-01T06:00:00Z", "2026-02-01T06:00:00Z"), text("2026-01-02T06:00:00Z", null), text("2026-12-25T06:00:00Z", null)], ["Dec 2025 to today", "Jun 2024 to Feb", "Jan to today", "Today"]);
  assert.deepEqual([dayWithYear("2025-12-30T06:00:00Z", now), dayWithYear("2026-01-20T06:00:00Z", now)], ["30 December 2025", "20 January"]);
});

test("names on a phone never cover each other", () => {
  const parts = stripOf(reignsOf(lists(...Array.from({ length: 12 }, (_, i): [string, string] => [`N${i}`, `2026-12-${String(i + 10)}`])), now), now), labels = labelsOf(parts, () => 30, 3);
  assert.ok(!labels.has(parts.at(-1)!)); // the margin would push it over the pieces before it
  for (const row of [true, false]) {
    const at = [...labels.values()].filter(({ below }) => below === row).map((label) => label.at).sort((a, b) => a - b);
    assert.ok(at.length > 1 && at.every((x, i) => x >= 15 && x <= 85 && (i === 0 || x - at[i - 1] >= 30)));
  }
});

test("a name that would not stand over its own piece is left out, also the one of today", () => {
  const parts = stripOf(reignsOf(lists(["A", "2026-12-06"], ["B", "2026-12-08"], ["C", "2026-12-24"], ["C", "2026-12-25"]), now), now);
  assert.deepEqual([...labelsOf(parts, () => 62, 3).keys()].map(({ id }) => id), ["B"]);
  const last = (start: number) => [...labelsOf([{ ...parts[0], start: 0, end: start }, { ...parts[1], start, end: 100 }], () => 24, 4).keys()].some(({ end }) => end === 100);
  assert.deepEqual([last(96), last(86), last(80), last(60)], [false, false, true, true]);
});

test("a number one who was there all along needs no strip, and short stays lose their ink only when there are many", () => {
  assert.equal(showsAYear(stripOf(reignsOf(lists(["A", "2026-12-05"], ["A", "2026-12-15"], ["A", "2026-12-25"]), now), now)), false);
  const daily = Array.from({ length: 300 }, (_, i): [string, string] => [i < 100 ? "A" : i < 299 ? `N${i % 20}` : "Z", new Date(Date.UTC(2026, 2, 1 + i)).toISOString().slice(0, 10)]);
  const many = stripOf(reignsOf(lists(...daily), now), now), short = shortStays(many);
  assert.deepEqual(many.filter((part) => !short.has(part)).map(({ id }) => id), ["A", "Z"]);
  assert.equal(shortStays(many.slice(0, 12)).size, 0);
});

test("a song that got another id at the top stayed there, but not where the new one stood beside it", async () => {
  const day = (n: number, id: string, artistId = "x") => ({ id, name: "Cry", artistId, at: `2026-12-0${n}T06:00:00Z`, list: `list ${n}` }), firsts = [day(1, "old"), day(2, "old"), day(3, "other", "y"), day(4, "old"), day(5, "new"), day(6, "new")];
  const beside = { list: "list 4", id: "new", rank: 7, artistId: "x" }, places = [...firsts.map((one) => ({ ...one, rank: 1 })), beside];
  const from = (table: string) => {
    let rows: Record<string, unknown>[] = table === "snapshots" ? firsts.map(({ list, at }) => ({ id: list, created_at: at })) : places.map((one) => ({ ...one, name: "Cry", snapshot_id: one.list, track_id: one.id }));
    const query = { select: () => query, order: () => query, range: () => query, in: () => query, filter: () => query, not: () => query, then: (done: (answer: unknown) => void) => done({ data: rows, error: null }),
      eq: (column: string, value: string) => { if (column === "track_id") rows = rows.filter((row) => row.track_id === value); return query; } };
    return query;
  };
  assert.deepEqual((await underNewestIds({ from } as never, "me", "track", "short_term", firsts)).map(({ id }) => id), ["new", "new", "other", "old", "new", "new"]);
});

test("a stay says once what its first and last day have in common", () => {
  const now = new Date("2026-12-26T12:00:00Z"), days = (from: string, to: string) => daysText(`${from}T06:00:00Z`, `${to}T06:00:00Z`, now);
  assert.deepEqual([days("2025-12-25", "2025-12-31"), days("2025-11-03", "2025-12-02"), days("2025-12-25", "2026-01-02"), days("2026-03-03", "2026-03-09"), days("2026-03-03", "2026-03-03")],
    ["25 to 31 December 2025", "3 November to 2 December 2025", "25 December 2025 to 2 January", "3 to 9 March", "3 March"]);
});

test("every past year has the number one of its last December list, newest first, and a year without one is left out", () => {
  const years = yearsOf(lists(["A", "2022-12-03"], ["B", "2022-12-31"], ["C", "2023-11-30"], ["D", "2024-12-14"], ["E", "2025-01-02"], ["F", "2026-12-20"]), now);
  assert.deepEqual(years.map(({ year, id }) => [year, id]), [[2024, "D"], [2022, "B"]]);
});
