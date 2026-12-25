import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { ArtistsList } from "@/components/artists-list";
import { TracksList } from "@/components/tracks-list";
import { AlbumsList } from "@/components/albums-list";
import { HeroBanner } from "@/components/dashboard/hero-banner";
import { TabLinks } from "@/components/page-heading";
import { statsDetailHref } from "./navigation";

const friendId = "00000000-0000-0000-0000-000000000002";
const item = { id: "kent", name: "Kent", rank: 8, imageUrl: null, genres: [], artistName: "Kent", albumName: "Album", durationMs: 180000, trackCount: 1 };
const data = { short_term: [item], medium_term: [item], long_term: [item] };

test("friend artist, track and album cards carry their owner and selected range into detail links", () => {
  const lists = [
    { type: "artist", component: <ArtistsList artistsByTimeRange={data} userId={friendId} /> },
    { type: "track", component: <TracksList tracksByTimeRange={data} userId={friendId} /> },
    { type: "album", component: <AlbumsList albumsByTimeRange={data} userId={friendId} /> },
  ];
  for (const { type, component } of lists) {
    const html = renderToStaticMarkup(component).replaceAll("&amp;", "&");
    const links = [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]).filter((href) => href.startsWith("/dashboard/"));
    assert.ok(links.length > 0);
    for (const href of links) {
      const url = new URL(href, "http://localhost");
      assert.equal(url.pathname, `/dashboard/${type}s/kent`);
      assert.equal(url.searchParams.get("user_id"), friendId);
      assert.equal(url.searchParams.get("time_range"), "short_term");
    }
  }
});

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

test("a shared friend dashboard range controls all lists without duplicate range selectors", () => {
  const ranges = { ...data, long_term: [{ ...item, id: "all-time-favorite" }] };
  const lists = [
    { type: "artist", component: <ArtistsList artistsByTimeRange={ranges} userId={friendId} timeRange="long_term" /> },
    { type: "track", component: <TracksList tracksByTimeRange={ranges} userId={friendId} timeRange="long_term" /> },
    { type: "album", component: <AlbumsList albumsByTimeRange={ranges} userId={friendId} timeRange="long_term" /> },
  ];
  for (const { type, component } of lists) {
    const html = renderToStaticMarkup(component).replaceAll("&amp;", "&");
    assert.ok(html.includes(`/dashboard/${type}s/all-time-favorite?time_range=long_term&user_id=${friendId}`));
    assert.ok(!html.includes(`/dashboard/${type}s/kent`));
    assert.ok(!html.includes('role="tablist"'));
  }
});

const overviewArtist = { ...item, id: "artist-one", popularity: 0, explicit: false, previous_rank: null };

test("the shared hero opens the friend's artist history and uses friend wording", () => {
  const html = renderToStaticMarkup(<HeroBanner artist={overviewArtist} timeRange="medium_term" userId={friendId} label="Their #1 Artist" />).replaceAll("&amp;", "&");
  assert.ok(html.includes(`/dashboard/artists/artist-one?time_range=medium_term&user_id=${friendId}`));
  assert.ok(html.includes("Their #1 Artist"));
  assert.ok(!html.includes("Your #1 Artist"));
});

function renderedDetailLinks(component: React.ReactNode) {
  const html = renderToStaticMarkup(component).replaceAll("&amp;", "&");
  return [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
}

test("the hero opens the artist in the selected range", () => {
  for (const range of ["short_term", "medium_term", "long_term"] as const)
    assert.deepEqual(renderedDetailLinks(<HeroBanner artist={overviewArtist} timeRange={range} />), [`/dashboard/artists/artist-one?time_range=${range}`]);
});

test("a period where it never was is read aloud and seen, but cannot be pressed", () => {
  const html = renderToStaticMarkup(<TabLinks label="Period" tabs={[{ href: "/a", title: "4 weeks", current: true, none: "never on your list" }, { href: "/b", title: "6 months", spoken: "About 6 months", current: false, none: "never on your list" }, { href: "/c", title: "Year", current: false }]} />);
  assert.deepEqual([...html.matchAll(/href="([^"]+)"/g)].map(([, href]) => href), ["/a", "/c"]);
  assert.match(html, /role="link" aria-disabled="true" aria-label="About 6 months, never on your list"/);
});
