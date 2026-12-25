import assert from "node:assert/strict";
import { test } from "node:test";
import { clockOf, deviceToStartOn, toPlayback } from "./player-state";

const ID = "4uLU6hMCjMI75M1A2tKUQC";
const song = {
  id: ID, uri: `spotify:track:${ID}`, type: "track", name: "Song", duration_ms: 9, artists: [{ name: "Band", uri: `spotify:artist:${ID}` }],
  album: { name: "Record", uri: `spotify:album:${ID}`, images: [{ url: "small", width: 64 }, { url: "large", width: 640 }] },
};
const laptop = { id: "laptop", name: "Laptop", type: "Computer", is_active: true, volume_percent: 40, supports_volume: true };
const playing = { is_playing: true, item: song, progress_ms: 5, device: laptop };

test("a song has the largest picture and a link to Spotify", () => {
  const { item, position, duration, deviceName } = toPlayback(playing, []);
  assert.deepEqual([item?.coverUrl, item?.explicit, item?.url], ["large", false, `https://open.spotify.com/track/${ID}`]);
  assert.deepEqual([position, duration, deviceName], [5, 9, "Laptop"]);
});

test("an advert has no link, and an episode shows its programme", () => {
  const advert = toPlayback({ is_playing: true, item: null, currently_playing_type: "ad" }, []).item;
  assert.deepEqual([advert?.type, advert?.url, advert?.artists], ["ad", null, []]);
  const { item } = toPlayback({ is_playing: true, item: { id: ID, uri: `spotify:episode:${ID}`, type: "episode", name: "One", show: { name: "Talk", uri: `spotify:show:${ID}` }, images: [{ url: "cover" }] } }, []);
  assert.deepEqual([item?.type, item?.artists[0].name, item?.album, item?.coverUrl], ["episode", "Talk", null, "cover"]);
});

test("a song that was just paused stays, and one from long ago does not", () => {
  const paused = (minutes: number) => toPlayback({ ...playing, is_playing: false, timestamp: Date.now() - minutes * 60_000 }, []).item?.name;
  assert.deepEqual([paused(1), paused(30)], ["Song", undefined]);
  assert.equal(toPlayback({ ...playing, timestamp: 0 }, []).item?.name, "Song"); // one that plays always does
  assert.equal(toPlayback(null, []).item, null);
});

test("only what Spotify or the device forbids is turned off", () => {
  const { allowed } = toPlayback({ ...playing, device: { ...laptop, supports_volume: false }, actions: { disallows: { skipping_next: true } } }, []);
  assert.deepEqual(allowed, { play: true, pause: true, next: false, previous: true, seek: true, volume: false });
  const restricted = toPlayback({ ...playing, device: { ...laptop, is_restricted: true } }, []);
  assert(Object.values(restricted.allowed).every((can) => !can));
});

test("a time has hours only from an hour on", () => {
  assert.deepEqual([0, 164_000, 3_599_999, 7_201_000, 11_525_000].map(clockOf), ["0:00", "2:44", "59:59", "2:00:01", "3:12:05"]);
});

test("only a speaker is named beside the song", () => {
  assert.equal(toPlayback(playing, []).isOnSpeaker, false);
  assert.equal(toPlayback({ ...playing, device: { ...laptop, type: "TV" } }, []).isOnSpeaker, true);
});

test("a song starts on the device in use, or else on something a person holds", () => {
  const speaker = { id: "speaker", name: "Kitchen", type: "Speaker" }, phone = { id: "phone", name: "Phone", type: "Smartphone" };
  assert.equal(deviceToStartOn([phone, { ...speaker, is_active: true }]), "speaker");
  assert.equal(deviceToStartOn([speaker, phone]), "phone");
  assert.equal(deviceToStartOn([speaker]), null);
  assert.equal(deviceToStartOn([{ ...phone, is_restricted: true }, { ...phone, id: null }]), null);
});
