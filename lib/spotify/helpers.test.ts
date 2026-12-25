import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchComparisonSnapshots } from "./helpers";

/** A database that gives the same answer to every question. */
const database = (answer: { data: unknown; error: unknown }) => {
  const question: unknown = new Proxy(() => question, { get: (_, name) => (name === "maybeSingle" ? async () => answer : () => question) });
  return { from: () => question } as unknown as Parameters<typeof fetchComparisonSnapshots>[0];
};

test("a database that fails is never an empty history", async () => {
  const down = { code: "", message: "Service Unavailable" };
  await assert.rejects(fetchComparisonSnapshots(database({ data: null, error: down }), "maja"), (error) => error === down);
  assert.deepEqual(await fetchComparisonSnapshots(database({ data: null, error: null }), "maja"), {}, "and a first visit is one");
});
