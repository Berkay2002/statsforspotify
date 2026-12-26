// Turns the made-up catalogue into a believable listening history: a day-by-day play count per song, summed over the
// same three windows that Spotify uses, and ranked.
import { artists, tracks, albums, random, worst } from "./catalog.mjs";

export const DAY = 86400000;
export const RANGES = { short_term: 28, medium_term: 182, long_term: 365 };
export const accounts = [
  { key: "maja", name: "Maja Lindqvist", id: "11111111-1111-4111-8111-111111111111", tag: "0417", visibility: "followers", seed: 11, days: 430, every: 3, lastSeen: 5, note: "14 months of history, last visit five days ago" },
  { key: "noah", name: "Noah Berg", id: "22222222-2222-4222-8222-222222222222", tag: "1930", visibility: "followers", seed: 23, days: 300, every: 4, lastSeen: 1, alsoOn: "maja", avatar: "a11", note: "friend of Maja, friends only" },
  { key: "iris", name: "Iris Okafor", id: "33333333-3333-4333-8333-333333333333", tag: "7702", visibility: "public", seed: 37, days: 200, every: 5, lastSeen: 1, alsoOn: "maja", late: { 7: 105 }, avatar: "a3", note: "friend of Maja, public" },
  { key: "tomas", name: "Tomas Vidal", id: "44444444-4444-4444-8444-444444444444", tag: "0058", visibility: "private", seed: 41, days: 90, every: 6, lastSeen: 9, note: "friend of Maja, private" },
  { key: "elif", name: "Elif Demir", id: "55555555-5555-4555-8555-555555555555", tag: "4410", visibility: "public", seed: 53, days: 60, every: 5, lastSeen: 3, avatar: "a20", note: "has asked Maja to be friends" },
  { key: "stranger", name: "Majken Strand", id: "66666666-6666-4666-8666-666666666666", tag: "2201", visibility: "public", seed: 61, days: 40, every: 7, lastSeen: 3, note: "public, not a friend" },
  { key: "first", name: "First Visit", id: "77777777-7777-4777-8777-777777777777", tag: "0001", visibility: "followers", seed: 71, days: 0, every: 1, lastSeen: 0, note: "has listened, but nothing is saved yet" },
  { key: "empty", name: "Empty Account", id: "88888888-8888-4888-8888-888888888888", tag: "0002", visibility: "followers", seed: 0, days: 0, every: 1, lastSeen: 0, note: "new Spotify account: every list is empty" },
  { key: "long", name: "Long History", id: "99999999-9999-4999-8999-999999999999", tag: "0003", visibility: "public", seed: 83, days: 1100, every: 2, lastSeen: 1, note: "three years, a snapshot every other day" },
  { key: "worst", name: "Wolfeschlegelsteinhausenbergerdorff-Montgomery", id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", tag: "9999", visibility: "public", seed: 97, days: 60, every: 4, lastSeen: 2, note: "names that break layouts, missing pictures" },
  { key: "daily", name: "Dagny Holm", id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", tag: "0365", visibility: "followers", seed: 5, days: 344, every: 1, lastSeen: 1, steady: true, note: "a list every day and a steady taste, as the real accounts are: from one day to the next next to nothing moves" },
  { key: "expired", name: "Expired Token", id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", tag: "0004", visibility: "followers", seed: 11, days: 0, every: 1, lastSeen: 0, fails: 401, note: "Spotify answers 401" },
  { key: "down", name: "Spotify Down", id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", tag: "0005", visibility: "followers", seed: 11, days: 30, every: 3, lastSeen: 2, fails: 503, note: "Spotify answers 503" },
];

/** On which days, counted back from today, a list of this account was saved, oldest first. Friends also have one on the days of `alsoOn`: the nightly job saves everybody's on the same day. */
export function visitsOf(account) {
  const visits = [];
  if (!account.days) return visits;
  for (let ago = account.days; ago >= account.lastSeen; ago -= account.every + (!account.steady && visits.length % 11 === 7 ? account.every * 2 : 0)) visits.push(ago);
  if (visits.at(-1) !== account.lastSeen) visits.push(account.lastSeen);
  const other = account.alsoOn && accounts.find(({ key }) => key === account.alsoOn);
  return other ? [...new Set([...visits, ...visitsOf(other).filter((ago) => ago <= account.days)])].sort((a, b) => b - a) : visits;
}

const spotifyArtist = (a) => ({ id: a.id, name: a.name, genres: a.genres, popularity: a.popularity, images: a.images, followers: { total: 1000 * a.popularity + a.index }, external_urls: { spotify: `https://open.spotify.com/artist/${a.id}` }, uri: `spotify:artist:${a.id}`, type: "artist" });
const named = ({ id, name }) => ({ id, name, uri: `spotify:artist:${id}` });
const spotifyAlbum = (a) => ({ id: a.id, name: a.name, images: a.images, release_date: a.release_date, total_tracks: a.total_tracks, album_type: a.album_type, artists: [named(a.artist)], external_urls: { spotify: `https://open.spotify.com/album/${a.id}` }, uri: `spotify:album:${a.id}`, type: "album" });
const spotifyTrack = (t) => ({ id: t.id, name: t.name, duration_ms: t.duration_ms, popularity: t.popularity, preview_url: null, track_number: t.track_number, explicit: t.explicit, album: spotifyAlbum(t.album), artists: [named(t.artist)], external_urls: { spotify: `https://open.spotify.com/track/${t.id}` }, uri: `spotify:track:${t.id}`, type: "track" });

const cache = new Map();
/** The account's song plays as running totals per day, and its own version of the catalogue. */
function listening(account) {
  if (cache.has(account.key)) return cache.get(account.key);
  const next = random(account.seed);
  const days = Math.max(account.days, 420) + 1;
  const songs = tracks.map((track) => ({ track, sum: new Float64Array(days + 1) }));
  const artistWeight = new Map(artists.map((a) => [a, Math.pow(next(), 3) * 3 + 0.02]));
  const artistBumps = new Map(artists.map((a) => [a, bumps(next, days, next() < 0.55 ? 1 + Math.floor(next() * (days / 220)) : 0, 9)]));
  for (const song of songs) {
    const base = artistWeight.get(song.track.artist) * (0.15 + Math.pow(next(), 2));
    const own = bumps(next, days, next() < 0.35 ? 1 : 0, 5);
    const start = next() < 0.3 ? Math.floor(next() * days) : 0;
    let total = 0;
    const heardFrom = account.late?.[song.track.artist.index] ? days - account.late[song.track.artist.index] : 0; // an artist this person came to later than a friend did
    for (let d = 0; d < days; d++) {
      const plays = d < start ? 0 : base * (d < heardFrom ? 0 : 1 + artistBumps.get(song.track.artist)(d) + own(d)) * (0.45 + next() * 1.1);
      total += plays;
      song.sum[d + 1] = total;
    }
  }
  const result = { songs, days };
  cache.set(account.key, result);
  return result;
}
function bumps(next, days, many, height) {
  const list = Array.from({ length: many }, () => ({ at: next() * days * 1.05, width: 9 + next() * 26, height: height * (0.4 + next()) }));
  return (d) => { let sum = 0; for (const b of list) { const x = (d - b.at) / (d > b.at ? b.width * 1.7 : b.width); if (x > -3 && x < 3) sum += b.height * Math.exp(-x * x); } return sum; };
}

/** What Spotify would answer `ago` days before today. */
export function topItems(account, range, ago = 0) {
  if (account.key === "empty") return { artists: [], tracks: [] };
  const { songs, days } = listening(account);
  const end = days - ago, from = Math.max(0, end - RANGES[range]);
  const scored = songs.map((song) => ({ track: song.track, plays: song.sum[end] - song.sum[from] }));
  const perArtist = new Map();
  for (const s of scored) perArtist.set(s.track.artist, (perArtist.get(s.track.artist) ?? 0) + s.plays);
  let topTracks = scored.sort((a, b) => b.plays - a.plays).slice(0, 50).map((s) => spotifyTrack(s.track));
  let topArtists = [...perArtist].sort((a, b) => b[1] - a[1]).slice(0, 50).map(([a]) => spotifyArtist(a));
  if (account.key === "worst") ({ topArtists, topTracks } = breakNames(topArtists, topTracks));
  return { artists: topArtists, tracks: topTracks };
}
function breakNames(topArtists, topTracks) {
  const names = new Map(artists.map((a) => [a.id, worst.artists[a.index % worst.artists.length] + (a.index >= worst.artists.length ? ` ${a.index}` : "")]));
  return {
    topArtists: topArtists.map((a, i) => ({ ...a, name: names.get(a.id), images: i % 3 === 1 ? [] : a.images, genres: i % 4 === 0 ? [] : a.genres })),
    topTracks: topTracks.map((t, i) => ({ ...t, name: worst.tracks[Number(t.id.slice(3, 6)) % worst.tracks.length], artists: [0, 1, 2].slice(0, 1 + (i % 3)).map((k) => named({ id: k ? artists[(i + k) % 60].id : t.artists[0].id, name: names.get(k ? artists[(i + k) % 60].id : t.artists[0].id) })), album: { ...t.album, name: worst.tracks[(i + 3) % worst.tracks.length], images: i % 5 === 1 ? [] : t.album.images } })),
  };
}
export const byId = {
  artist: new Map(artists.map((a) => [a.id, spotifyArtist(a)])),
  album: new Map(albums.map((a) => [a.id, spotifyAlbum(a)])),
  track: new Map(tracks.map((t) => [t.id, spotifyTrack(t)])),
};

/** Rows as in Spotify's "Extended streaming history", 30 songs a day from one day up to another: each artist has a few good times, so that the lists move. */
export function streamingHistory(from, to) {
  const next = random(11), days = Math.round((to - from) / DAY), rows = [];
  const liked = tracks.map((track) => ({ track, by: track.artist.index, own: 0.3 + next() })), love = artists.map(() => bumps(next, days, 1 + days / 300, 8));
  for (let day = 0; day < days; day++) {
    const today = love.map((of) => 0.15 + of(day)), weights = liked.map(({ by, own }) => today[by] * own), all = weights.reduce((sum, one) => sum + one, 0);
    for (let n = 0; n < 30; n++) {
      let at = next() * all, i = 0;
      while (i < weights.length - 1 && (at -= weights[i]) > 0) i++;
      const { track } = liked[i];
      rows.push({
        ts: new Date(Number(from) + day * DAY + (8 * 60 + n * 25) * 60_000).toISOString().replace(".000", ""), platform: "ios", ms_played: track.duration_ms, conn_country: "SE", ip_addr: "192.0.2.1",
        master_metadata_track_name: track.name, master_metadata_album_artist_name: track.artist.name, master_metadata_album_album_name: track.album.name, spotify_track_uri: `spotify:track:${track.id}`,
        episode_name: null, episode_show_name: null, spotify_episode_uri: null, reason_start: "trackdone", reason_end: "trackdone", shuffle: false, skipped: false, offline: false, offline_timestamp: null, incognito_mode: false,
      });
    }
  }
  return rows;
}
