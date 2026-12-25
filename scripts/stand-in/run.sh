#!/usr/bin/env bash
# The app against made-up accounts instead of the real Supabase and Spotify. Needs Docker and Node.
#   scripts/stand-in/run.sh up             start the database, PostgREST and the fake sign-in and Spotify (port 4610)
#   scripts/stand-in/run.sh reset          put the made-up history back as it was
#   scripts/stand-in/run.sh with <command> run a command, such as "bunx next dev -p 3100", against the stand-in
#   scripts/stand-in/run.sh sql            open psql, or run the SQL on standard input
#   scripts/stand-in/run.sh down           stop and remove all of it
# In front of "with", SPOTIFY_CLIENT_ID=stand-in-id SPOTIFY_CLIENT_SECRET=stand-in-secret lets the app renew Spotify's keys.
# STAND_IN_TIER=business in front of "up" adds what Spotify's Personal tier leaves out: genres, popularity, followers, email.
# STAND_IN=2 in front runs a second, separate copy on ports 4620 to 4622.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
n=${STAND_IN:-1}; name=sfs-stand-in-$n
export STAND_IN_PORT=$((4600 + n * 10)) STAND_IN_SECRET=only-for-the-local-stand-in-never-a-real-secret
db_port=$((STAND_IN_PORT + 1)); rest_port=$((STAND_IN_PORT + 2)); export STAND_IN_REST=http://127.0.0.1:$rest_port
run=${XDG_RUNTIME_DIR:-/tmp}/$name
sql() { docker exec -i "$name-db" psql -qAt -v ON_ERROR_STOP=1 -U postgres "$@"; }
stop_server() { [ -f "$run.pid" ] && kill "$(cat "$run.pid")" 2>/dev/null; rm -f "$run.pid"; }
fresh() {
  sql -c 'drop database if exists app with (force)' -c 'create database app template seeded'
  docker restart -t 0 "$name-rest" >/dev/null 2>&1 || true # it waits long before it connects again by itself
}
case ${1:-} in
up)
  stop_server || true
  docker rm -f "$name-rest" "$name-db" >/dev/null 2>&1 || true
  docker run -d --name "$name-db" -e POSTGRES_PASSWORD=stand-in -p 127.0.0.1:$db_port:5432 -p 127.0.0.1:$rest_port:3000 postgres:17-alpine -c fsync=off >/dev/null
  until docker exec "$name-db" pg_isready -q -h 127.0.0.1 -U postgres; do sleep 0.3; done
  sql -c 'create database seeded'
  sql -d seeded <"$here/prelude.sql" 2>/dev/null
  # The production schema as it is, without the extensions that only Supabase has.
  grep -vE 'EXTENSION .*"(pg_cron|pg_net|supabase_vault|pg_stat_statements)"' "$here/../../supabase/schema/schema.sql" | sql -d seeded >/dev/null
  sql -d seeded <"$here/live-fixes.sql" >/dev/null
  node "$here/seed.mjs" | sql -d seeded >/dev/null
  fresh
  docker run -d --name "$name-rest" --network "container:$name-db" -e PGRST_DB_URI=postgres://authenticator:stand-in@127.0.0.1:5432/app -e PGRST_DB_SCHEMAS=public \
    -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET=$STAND_IN_SECRET -e PGRST_DB_MAX_ROWS=1000 -e PGRST_SERVER_PORT=3000 postgrest/postgrest:v14.1 >/dev/null
  nohup node "$here/server.mjs" >"$run.log" 2>&1 & echo $! >"$run.pid"
  until curl -sf "http://${STAND_IN_HOST:-localhost}:$STAND_IN_PORT/rest/v1/snapshots?limit=1" >/dev/null; do sleep 0.3; done
  echo "Stand-in ready on http://${STAND_IN_HOST:-localhost}:$STAND_IN_PORT (log: $run.log)" ;;
reset) fresh; until curl -sf "http://${STAND_IN_HOST:-localhost}:$STAND_IN_PORT/rest/v1/snapshots?limit=1" >/dev/null; do sleep 0.3; done; echo "The made-up history is back" ;;
with)
  shift
  export NEXT_PUBLIC_SUPABASE_URL=http://${STAND_IN_HOST:-localhost}:$STAND_IN_PORT NEXT_PUBLIC_SPOTIFY_API_URL=http://${STAND_IN_HOST:-localhost}:$STAND_IN_PORT/v1 \
    NEXT_PUBLIC_SPOTIFY_PLAYER_URL=http://${STAND_IN_HOST:-localhost}:$STAND_IN_PORT/spotify-player.js SPOTIFY_TOKEN_URL=http://${STAND_IN_HOST:-localhost}:$STAND_IN_PORT/api/token \
    NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS="${NODE_OPTIONS:-} --require=$here/guard.cjs"
  NEXT_PUBLIC_SUPABASE_ANON_KEY=$(NODE_OPTIONS='' node "$here/server.mjs" --anon-key) exec "$@" ;;
sql) shift; docker exec -i "$name-db" psql -U postgres -d app "$@" ;;
down) stop_server || true; docker rm -f "$name-rest" "$name-db" >/dev/null 2>&1 || true; echo "Stopped" ;;
*) sed -n '2,11p' "$0" ;;
esac
