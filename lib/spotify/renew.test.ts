import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { SpotifyAPIError, spotifyErrorFrom, spotifyMessageFromDigest, SPOTIFY_MESSAGES } from "./errors";
import { isSpotifyId, spotifyUriType, spotifyUrl } from "./ids";
import { renewKey, type ConnectionStore } from "./renew";

const credentials = { id: "id", secret: "secret" };
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

/** Answers token calls in order, and remembers which refresh tokens were sent. */
function spotify(...answers: Array<[number, object, Record<string, string>?]>) {
  const sent: string[] = [];
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
    sent.push(new URLSearchParams(String(init.body)).get("refresh_token") ?? "");
    const [status, body, headers] = answers.shift() ?? [500, {}];
    return new Response(JSON.stringify(body), { status, headers });
  }) as typeof fetch;
  return sent;
}
function store(token: string | null) {
  const row = { token, revoked: false };
  const connection: ConnectionStore = {
    read: async () => (row.revoked ? null : row.token),
    replace: async (used, next) => { if (row.token === used) { row.token = next; row.revoked = false; } },
    revoke: async (used) => { if (row.token === used) row.revoked = true; },
  };
  return { row, connection };
}
const problem = (name: string) => (error: unknown) => error instanceof SpotifyAPIError && error.problem === name;

test("one renewal serves every request until the key runs out or is refused", async () => {
  const sent = spotify([200, { access_token: "A", expires_in: 3600 }], [200, { access_token: "B", expires_in: 3600 }]);
  const { connection } = store("shared");
  const keys = await Promise.all([1, 2, 3].map(() => renewKey(connection, credentials)));
  assert.deepEqual(keys.map((key) => key.value), ["A", "A", "A"]);
  const renewed = await Promise.all([1, 2].map(() => renewKey(connection, credentials, "A")));
  assert.deepEqual(renewed.map((key) => key.value), ["B", "B"]);
  assert.deepEqual(sent, ["shared", "shared"]);
});

test("a key that has run out is not used again", async () => {
  spotify([200, { access_token: "A", expires_in: 1 }], [200, { access_token: "B", expires_in: 3600 }]);
  const { connection } = store("short");
  assert.equal((await renewKey(connection, credentials)).value, "A");
  assert.equal((await renewKey(connection, credentials)).value, "B");
});

test("a new refresh token is saved, but never over one that somebody else saved", async () => {
  spotify([200, { access_token: "A", expires_in: 3600, refresh_token: "new" }]);
  const { row, connection } = store("old");
  await renewKey(connection, credentials);
  assert.equal(row.token, "new");
  assert.equal((await renewKey(connection, credentials)).value, "A", "the key also belongs to the new token");

  spotify([200, { access_token: "C", expires_in: 3600, refresh_token: "late" }]);
  const other = store("first");
  const renewing = renewKey(other.connection, credentials);
  await Promise.resolve();
  other.row.token = "theirs";
  await renewing;
  assert.equal(other.row.token, "theirs");
});

test("a refused refresh token ends the connection and the person must connect again", async () => {
  spotify([400, { error: "invalid_grant" }]);
  const { row, connection } = store("dead");
  await assert.rejects(renewKey(connection, credentials), problem("reconnect"));
  assert.ok(row.revoked);
  await assert.rejects(renewKey(connection, credentials), problem("reconnect"));
});

test("a refresh token that another server replaced a moment ago is no reason to connect again", async () => {
  const sent = spotify([400, { error: "invalid_grant" }], [200, { access_token: "D", expires_in: 3600 }]);
  const { row, connection } = store("used");
  const renewing = renewKey(connection, credentials);
  setTimeout(() => { row.token = "replacement"; }, 2000); // the other server can be slow to save
  assert.equal((await renewing).value, "D");
  assert.deepEqual(sent, ["used", "replacement"]);
  assert.ok(!row.revoked);
});

test("a replacement that is saved after the connection was marked as ended brings it back", async () => {
  // The slow server got its answer from Spotify, and the other one gave up before that was saved.
  const { row, connection } = store("raced");
  spotify([200, { access_token: "E", expires_in: 3600, refresh_token: "survivor" }]);
  await renewKey({ ...connection, replace: async (used, next) => { await connection.revoke(used); await connection.replace(used, next); } }, credentials);
  assert.deepEqual(row, { token: "survivor", revoked: false });
  assert.equal((await renewKey(connection, credentials)).value, "E");
});

test("a token call that never answers is given up, and the connection stays", async () => {
  let signal: AbortSignal | null | undefined;
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => { signal = init.signal; throw new DOMException("", "TimeoutError"); }) as typeof fetch;
  const { row, connection } = store("stuck");
  await assert.rejects(renewKey(connection, credentials), problem("down"));
  assert.ok(signal instanceof AbortSignal);
  assert.ok(!row.revoked);
});

test("a busy or broken Spotify does not end the connection", async () => {
  spotify([429, {}, { "retry-after": "7" }], [503, {}], [400, { error: "invalid_client" }]);
  const { row, connection } = store("kept");
  await assert.rejects(renewKey(connection, credentials), (error) => problem("slow_down")(error) && (error as SpotifyAPIError).retryAfterSeconds === 7);
  await assert.rejects(renewKey(connection, credentials), problem("down"));
  await assert.rejects(renewKey(connection, credentials), problem("reconnect"));
  assert.deepEqual(row, { token: "kept", revoked: false });
});

test("Spotify's answers become named problems", async () => {
  const of = async (status: number, body?: object) => (await spotifyErrorFrom(new Response(JSON.stringify(body), { status }))).problem;
  assert.equal(await of(401), "reconnect");
  assert.equal(await of(403, { error: { status: 403, message: "the user may not be registered" } }), "not_allowed");
  assert.equal(await of(429, { error: { status: 429, reason: "QUOTA_EXCEEDED" } }), "quota");
  assert.equal(await of(429, { reason: "QUOTA_EXCEEDED" }), "quota");
  assert.equal(await of(429), "slow_down");
  assert.equal(await of(503), "down");
  assert.equal(spotifyMessageFromDigest(new SpotifyAPIError("quota", 429).digest), SPOTIFY_MESSAGES.quota);
  assert.equal(spotifyMessageFromDigest("1234567"), null);
});

test("only real ids and addresses pass", () => {
  assert.ok(isSpotifyId("7a3LWj5xSFhFRYmztS8wgK"));
  for (const bad of ["../me", "7a3LWj5xSFhFRYmztS8wg", "7a3LWj5xSFhFRYmztS8wgK?x=1", "", null]) assert.ok(!isSpotifyId(bad));
  assert.equal(spotifyUriType("spotify:track:7a3LWj5xSFhFRYmztS8wgK"), "track");
  assert.equal(spotifyUriType("spotify:user:7a3LWj5xSFhFRYmztS8wgK"), null);
  assert.equal(spotifyUrl("spotify:album:7a3LWj5xSFhFRYmztS8wgK"), "https://open.spotify.com/album/7a3LWj5xSFhFRYmztS8wgK");
});
