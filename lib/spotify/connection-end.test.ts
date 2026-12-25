import assert from "node:assert/strict";
import { test } from "node:test";
import { reconnectBefore } from "./connection-end";

const ends = (connectedAt: string, now: string) => reconnectBefore(connectedAt, new Date(now))?.toISOString().slice(0, 10) ?? null;

test("the end is only told in the last month", () => {
  assert.equal(ends("2026-01-15T10:00:00Z", "2026-06-15T09:59:59Z"), null);
  assert.equal(ends("2026-01-15T10:00:00Z", "2026-06-15T10:00:00Z"), "2026-07-15");
  assert.equal(ends("2026-01-15T10:00:00Z", "2026-09-01T00:00:00Z"), "2026-07-15");
});

test("a day that the month does not have becomes its last day, never a later one", () => {
  assert.equal(ends("2026-08-31T12:00:00Z", "2027-02-10T00:00:00Z"), "2027-02-28");
});
