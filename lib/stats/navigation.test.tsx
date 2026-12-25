import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { TabLinks } from "@/components/page-heading";
import { statsDetailHref } from "./navigation";

const friendId = "00000000-0000-0000-0000-000000000002";

test("related detail links preserve the friend origin while viewing your own history", () => {
  for (const type of ["artist", "track", "album"] as const) {
    const url = new URL(statsDetailHref(type, "spotify-id", "long_term", friendId, true), "http://localhost");
    assert.equal(url.searchParams.get("user_id"), friendId);
    assert.equal(url.searchParams.get("view"), "me");
    assert.equal(url.searchParams.get("time_range"), "long_term");
  }
});

test("own detail links do not inherit a friend or a view override", () => {
  assert.equal(statsDetailHref("artist", "kent", "medium_term"), "/dashboard/artists/kent?time_range=medium_term");
  assert.equal(statsDetailHref("artist", "kent"), "/dashboard/artists/kent"); // then the page chooses the period
});

test("a period where it never was is read aloud and seen, but cannot be pressed", () => {
  const html = renderToStaticMarkup(<TabLinks label="Period" tabs={[{ href: "/a", title: "4 weeks", current: true, none: "never on your list" }, { href: "/b", title: "6 months", spoken: "About 6 months", current: false, none: "never on your list" }, { href: "/c", title: "Year", current: false }]} />);
  assert.deepEqual([...html.matchAll(/href="([^"]+)"/g)].map(([, href]) => href), ["/a", "/c"]);
  assert.match(html, /role="link" aria-disabled="true" aria-label="About 6 months, never on your list"/);
});
