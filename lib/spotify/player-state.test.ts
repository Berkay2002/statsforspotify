import assert from "node:assert/strict";
import { test } from "node:test";
import { allowedFrom, INITIAL_STATE, playingElsewhere, playingHere, toPlayerItem, type PlayerState } from "./player-state";

const ID = "4uLU6hMCjMI75M1A2tKUQC";
const song = {
  id: ID, uri: `spotify:track:${ID}`, type: "track", name: "Song", artists: [{ name: "Band", uri: `spotify:artist:${ID}` }],
  album: { name: "Record", uri: `spotify:album:${ID}`, images: [{ url: "small", width: 64 }, { url: "large", width: 640 }] },
};
const report = (paused: boolean) =>
  ({ paused, position: 5, duration: 100, disallows: {}, track_window: { current_track: song, next_tracks: [], previous_tracks: [] } }) as unknown as Spotify.PlaybackState;
const having = (status: PlayerState["status"], message: string | null = null): PlayerState => ({ ...INITIAL_STATE, status, message });

test("an item has the largest picture and a link to Spotify", () => {
  const item = toPlayerItem(song);
  assert.equal(item?.coverUrl, "large");
  assert.equal(item?.explicit, null);
  assert.equal(item?.url, `https://open.spotify.com/track/${ID}`);
  assert.equal(toPlayerItem(null), null);
});

test("an advert has no link, and an episode shows its programme", () => {
  const advert = toPlayerItem(null, "ad");
  assert.deepEqual([advert?.type, advert?.url, advert?.artists], ["ad", null, []]);
  const episode = toPlayerItem({ id: ID, uri: `spotify:episode:${ID}`, type: "episode", name: "One", show: { name: "Talk", uri: `spotify:show:${ID}` }, images: [{ url: "cover" }] });
  assert.deepEqual([episode?.type, episode?.artists[0].name, episode?.album, episode?.coverUrl], ["episode", "Talk", null, "cover"]);
});

test("only what Spotify forbids is turned off", () => {
  assert.deepEqual(allowedFrom({ skipping_next: true }, false), { play: true, pause: true, next: false, previous: true, seek: true, volume: false });
  assert.equal(allowedFrom(undefined, true).next, true);
});

test("a pause does not end loading or hide a fault, and music does", () => {
  assert.equal(playingHere(having("loading"), report(true), true).status, "loading");
  assert.equal(playingHere(having("blocked", "Tap"), report(true), true).message, "Tap");
  assert.equal(playingHere(having("playing"), report(true), true).status, "paused");
  const after = playingHere({ ...having("failed", "No"), item: { ...toPlayerItem(song)!, explicit: true } }, report(false), true);
  assert.deepEqual([after.status, after.message, after.isPlaying, after.item?.explicit], ["playing", null, true, true]);
});

test("another device is shown without buttons, and never replaces what happens here", () => {
  const now = { is_playing: true, item: { ...song, duration_ms: 9 }, device: { id: null, name: "Kitchen" } };
  const shown = playingElsewhere(INITIAL_STATE, now, false);
  assert.deepEqual([shown.status, shown.deviceName, shown.allowed.play], ["elsewhere", "Kitchen", false]);
  assert.equal(playingElsewhere(having("loading"), now, true).status, "loading");
  assert.equal(playingElsewhere(having("elsewhere"), {}, false).status, "idle");
  assert.equal(playingElsewhere(having("elsewhere"), {}, true).status, "ready");
});
