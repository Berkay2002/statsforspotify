// Prints the SQL that fills the stand-in database with the made-up accounts and their history.
import { accounts, topItems, visitsOf, RANGES, DAY } from "./history.mjs";

const q = (v) => (v == null ? "null" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const print = (line) => process.stdout.write(line + "\n");
print("begin;");
for (const a of accounts) {
  print(`insert into auth.users(id,email,raw_user_meta_data) values (${q(a.id)},${q(a.key + "@example.test")},${q(JSON.stringify({ name: a.name, full_name: a.name }))});`);
  // The profile gets an id of its own, as every row in production has. A rule that compares "id" with the signed-in user would let nobody through.
  print(`insert into public.user_profiles(user_id,spotify_user_id,spotify_user_name,display_name,discriminator,avatar_url,stats_visibility) values (${q(a.id)},${q("standin" + a.key)},${q(a.key)},${q(a.name)},${q(a.tag)},${q(a.avatar ? `https://i.scdn.co/image/${a.avatar}-640` : null)},${q(a.visibility)}) on conflict (user_id) do nothing;`);
}
const friend = (from, to, status, ago) => print(`insert into public.friendships(user_id,friend_id,status,created_at) values (${q(accounts.find((a) => a.key === from).id)},${q(accounts.find((a) => a.key === to).id)},${q(status)},now()-interval '${ago} days');`);
friend("maja", "noah", "accepted", 120); friend("iris", "maja", "accepted", 64); friend("maja", "tomas", "accepted", 30); friend("elif", "maja", "pending", 1); friend("long", "maja", "accepted", 200); friend("worst", "maja", "accepted", 12); friend("daily", "noah", "accepted", 90);

const today = Math.floor(Date.now() / DAY) * DAY;
const tables = {
  artist_rankings: "id,snapshot_id,user_id,created_at,artist_id,artist_name,artist_image_url,genres,popularity,rank,previous_rank",
  track_rankings: "id,snapshot_id,user_id,created_at,track_id,track_name,track_image_url,artist_id,artist_name,album_id,album_name,duration_ms,popularity,rank,previous_rank",
  album_rankings: "id,snapshot_id,user_id,created_at,album_id,album_name,album_image_url,artist_id,artist_name,track_count,rank,previous_rank",
};
// Through plain tables first: one row at a time through the views' triggers takes minutes.
print(`create schema load; ${Object.keys(tables).map((t) => `create unlogged table load.${t} (like public.${t});`).join(" ")}`);
const insert = (table, rows) => rows.length && print(`insert into load.${table}(${tables[table]}) values\n${rows.join(",\n")};`);
for (const account of accounts) {
  for (const range of Object.keys(RANGES)) {
    let before = { artists: new Map(), tracks: new Map(), albums: new Map() };
    for (const ago of visitsOf(account)) {
      const at = new Date(today - ago * DAY + 18.4 * 3600000).toISOString();
      const { artists, tracks } = topItems(account, range, ago);
      const snapshot = crypto.randomUUID();
      print(`insert into public.snapshots(id,user_id,time_range,created_at) values (${q(snapshot)},${q(account.id)},${q(range)},${q(at)});`);
      const now = { artists: new Map(), tracks: new Map(), albums: new Map() };
      const head = () => `gen_random_uuid(),${q(snapshot)},${q(account.id)},${q(at)}`;
      insert("artist_rankings", artists.map((a, i) => { now.artists.set(a.id, i + 1); return `(${head()},${q(a.id)},${q(a.name)},${q(a.images[0]?.url)},${a.genres.length ? `array[${a.genres.map(q)}]` : "'{}'::text[]"},${a.popularity},${i + 1},${before.artists.get(a.id) ?? "null::int"})`; }));
      insert("track_rankings", tracks.map((t, i) => { now.tracks.set(t.id, i + 1); return `(${head()},${q(t.id)},${q(t.name)},${q(t.album.images[1]?.url)},${q(t.artists[0].id)},${q(t.artists.map((x) => x.name).join(", "))},${q(t.album.id)},${q(t.album.name)},${t.duration_ms},${t.popularity},${i + 1},${before.tracks.get(t.id) ?? "null::int"})`; }));
      const counts = new Map();
      for (const t of tracks) counts.set(t.album.id, { t, n: (counts.get(t.album.id)?.n ?? 0) + 1 });
      insert("album_rankings", [...counts].sort((x, y) => y[1].n - x[1].n).map(([albumId, { t, n }], i) => { now.albums.set(albumId, i + 1); return `(${head()},${q(albumId)},${q(t.album.name)},${q(t.album.images[1]?.url)},${q(t.artists[0].id)},${q(t.artists[0].name)},${n},${i + 1},${before.albums.get(albumId) ?? "null::int"})`; }));
      before = now;
    }
  }
}
const described = {
  artist: ["artist_id,artist_name,artist_image_url,genres", "popularity"],
  track: ["track_id,track_name,track_image_url,artist_id,artist_name,album_id,album_name,duration_ms", "popularity"],
  album: ["album_id,album_name,album_image_url,artist_id,artist_name", "track_count"],
};
for (const [kind, [columns, extra]] of Object.entries(described)) {
  const same = columns.split(",").map((c) => `m.${c} is not distinct from l.${c}`).join(" and ");
  print(`insert into ranking_storage.${kind}_metadata(user_id,${columns}) select distinct user_id,${columns} from load.${kind}_rankings;
analyze ranking_storage.${kind}_metadata;
insert into ranking_storage.${kind}_observations(id,snapshot_id,user_id,created_at,metadata_key,${extra},rank,previous_rank)
select l.id,l.snapshot_id,l.user_id,l.created_at,m.metadata_key,l.${extra},l.rank,l.previous_rank from load.${kind}_rankings l join ranking_storage.${kind}_metadata m on m.user_id=l.user_id and ${same};`);
}
// As live, whoever signs in for the first time gets a profile. The daily copy of the schema leaves triggers on auth.users out.
print("create trigger on_auth_user_created after insert on auth.users for each row execute function public.create_user_profile_on_signup();");
print("drop schema load cascade; commit; analyze;");
