import assert from "node:assert/strict";
import { test } from "node:test";
import { safeNextPath } from "./next-path";

test("only a path on this site is accepted after sign-in", () => {
  for (const path of ["/", "/profile", "/dashboard/artists?time_range=short_term"]) assert.equal(safeNextPath(path), path);
  for (const bad of [null, "", ".evil.com", "@evil.com", "https://evil.com", "//evil.com", "/\\evil.com", "\\\\evil.com", "/a\\b"]) {
    assert.equal(safeNextPath(bad), "/dashboard", String(bad));
  }
});
