import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { SpotifyAPIError, spotifyErrorFrom, spotifyMessageFromDigest, SPOTIFY_MESSAGES, whyMissing } from "./errors";
import { isSpotifyId, spotifyUriType, spotifyUrl } from "./ids";
import { orGiveUp, renewKey, type ConnectionStore } from "./renew";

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
    replace: async (used, next) => { if (row.token === used) { row.token = next; row.revoked = false; } return true; },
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
  await renewKey({ ...connection, replace: async (used, next) => { await connection.revoke(used); return connection.replace(used, next); } }, credentials);
  assert.deepEqual(row, { token: "survivor", revoked: false });
  assert.equal((await renewKey(connection, credentials)).value, "E");
});

test("a new refresh token that the database does not take is saved a moment later", async () => {
  spotify([200, { access_token: "F", expires_in: 3600, refresh_token: "kept at last" }]);
  const { row, connection } = store("unsaved");
  let tries = 0;
  const key = await renewKey({ ...connection, replace: async (used, next) => ++tries > 2 && connection.replace(used, next) }, credentials);
  assert.equal(key.value, "F");
  assert.equal(tries, 3, "and not again once it is saved");
  assert.deepEqual(row, { token: "kept at last", revoked: false });
});

test("nobody waits for a token call that hangs, the next request asks again, and a late answer is still saved", async () => {
  const answers: Array<(answer: Response) => void> = [], realTimeout = globalThis.setTimeout;
  let init: RequestInit | undefined, forget = () => {};
  globalThis.fetch = ((_url: unknown, sent: RequestInit) => { init = sent; return new Promise((answer) => answers.push(answer)); }) as typeof fetch;
  globalThis.setTimeout = ((run: () => void, ms: number) => (ms === 10_000 ? void (forget = run) : realTimeout(run, ms))) as typeof setTimeout;
  try {
    const { row, connection } = store("stuck"), renewing = renewKey(connection, credentials);
    await assert.rejects(orGiveUp(renewing, AbortSignal.timeout(20)), problem("down"));
    await assert.rejects(orGiveUp(renewKey(connection, credentials), AbortSignal.timeout(20)), problem("down"));
    assert.equal(answers.length, 1, "the same question serves everybody while it is fresh");
    assert.equal(init?.signal, undefined, "the call is never broken off");
    assert.deepEqual(row, { token: "stuck", revoked: false });

    forget(); // ten seconds later
    const second = renewKey(connection, credentials);
    while (answers.length < 2) await new Promise((done) => realTimeout(done, 1));
    answers[0](new Response(JSON.stringify({ access_token: "late", expires_in: 3600, refresh_token: "rotated" })));
    assert.equal((await renewing).value, "late");
    assert.equal(row.token, "rotated");
    answers[1](new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 })); // Spotify had already replaced it
    assert.equal((await second).value, "late");
    assert.deepEqual(row, { token: "rotated", revoked: false });
  } finally { globalThis.setTimeout = realTimeout; }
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
  assert.equal(whyMissing(new SpotifyAPIError("down", 503)), SPOTIFY_MESSAGES.down);
  assert.match(whyMissing({ code: "57014" }), /^Not all of your saved lists can be read .* Nothing is lost\. Try again/, "our own database is not Spotify");
});

test("only real ids and addresses pass", () => {
  assert.ok(isSpotifyId("7a3LWj5xSFhFRYmztS8wgK"));
  for (const bad of ["../me", "7a3LWj5xSFhFRYmztS8wg", "7a3LWj5xSFhFRYmztS8wgK?x=1", "", null]) assert.ok(!isSpotifyId(bad));
  assert.equal(spotifyUriType("spotify:track:7a3LWj5xSFhFRYmztS8wgK"), "track");
  assert.equal(spotifyUriType("spotify:user:7a3LWj5xSFhFRYmztS8wgK"), null);
  assert.equal(spotifyUrl("spotify:album:7a3LWj5xSFhFRYmztS8wgK"), "https://open.spotify.com/album/7a3LWj5xSFhFRYmztS8wgK");
});
