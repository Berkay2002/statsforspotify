import assert from "node:assert/strict";
import { test } from "node:test";
import { listBefore } from "./timeline";

/** A database that gives the same answer to every question. */
const database = (answer: { data: unknown; error: unknown }) => {
  const question: unknown = new Proxy(() => question, { get: (_, name) => (name === "maybeSingle" ? async () => answer : () => question) });
  return { from: () => question } as unknown as Parameters<typeof listBefore>[0];
};

test("a database that fails is never an empty history", async () => {
  const down = { code: "", message: "Service Unavailable" };
  await assert.rejects(listBefore(database({ data: null, error: down }), "maja", "short_term"), (error) => error === down);
  assert.deepEqual(await listBefore(database({ data: null, error: null }), "maja", "short_term"), null, "and a first visit is one");
});
