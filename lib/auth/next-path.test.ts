import assert from "node:assert/strict";
import { test } from "node:test";
import { isFriendPage, safeNextPath } from "./next-path";

test("only a path on this site is accepted after sign-in", () => {
  for (const path of ["/", "/profile", "/dashboard/artists?time_range=short_term"]) assert.equal(safeNextPath(path), path);
  for (const bad of [null, "", ".evil.com", "@evil.com", "https://evil.com", "//evil.com", "/\\evil.com", "\\\\evil.com", "/a\\b"]) {
    assert.equal(safeNextPath(bad), "/dashboard", String(bad));
  }
});

test("only a friend's page is remembered while somebody signs in", () => {
  for (const page of ["/dashboard/friends/Noah%20Berg/1930", "/dashboard/friends/100%25%20Real/1", "/dashboard/friends/AC%2FDC/1930?type=artist&time_range=short_term&day=2026-09-14"]) assert(isFriendPage(page), page);
  for (const other of ["/profile", "/dashboard", "/dashboard/friends", "/dashboard/friends/together", "/dashboard/friends/a/1930/x", "/dashboard/friends/a/1930?next=/profile", "/dashboard/friends/a/1930?day=2026-09-14&next=/profile", "/dashboard/friends/a/1930?day=//evil.com", "/dashboard/friends/a/1930?", "/dashboard/friends/a/1930#x", "/dashboard/friends/a?b/1", "/dashboard/friends/a\\b/1", "//evil.com/dashboard/friends/a/1", "/dashboard/friends/a/1\n"]) assert(!isFriendPage(other), other);
});
