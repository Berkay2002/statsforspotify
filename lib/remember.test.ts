import assert from "node:assert/strict";
import { test } from "node:test";
import { recall, remember } from "./remember";

test("an answer holds also when the browser refuses to keep it", () => {
  const kept = new Map([["consent", "accepted"]]);
  let full = false;
  Object.assign(globalThis, { localStorage: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => { if (full) throw new Error("full"); kept.set(key, value); } } });
  full = true;
  remember("consent", "declined");
  assert.equal(recall("consent"), "declined", "the older yes in the store must not win");
  full = false;
  remember("consent", "accepted");
  assert.equal(recall("consent"), "accepted");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new Error("denied"); } });
  assert.equal(recall("consent"), null);
  remember("consent", "declined");
  assert.equal(recall("consent"), "declined");
  delete (globalThis as { localStorage?: unknown }).localStorage;
});
