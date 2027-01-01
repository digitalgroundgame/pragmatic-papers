#!/usr/bin/env bash
# Runs the site for the verify skill on someone's own machine: a throwaway Postgres in
# Docker and a dev server, each on a free port, so their dev database and server stay as
# they are.
#
#   local.sh start           database, seed, server; prints the site's URL
#   local.sh run <command>   runs a command against them (shoot.ts, or the seed again)
#   local.sh stop            stops what start started
#
# What it started is recorded in the checkout's .cache/verify, so sessions in separate
# worktrees don't share anything.
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../../.."
state=.cache/verify

load() {
  [ -s $state/env ] || { echo "Nothing is running here: local.sh start" >&2; exit 1; }
  set -a
  . $state/env
  set +a
}

stop() {
  if [ -s $state/server ]; then
    pid=$(cat $state/server)
    # The system may have given the id to another program since.
    if ps -p "$pid" -o command= | grep -q 'next'; then kill "$pid"; fi
  fi
  if [ -s $state/database ]; then docker stop "$(cat $state/database)" > /dev/null || true; fi
  rm -f $state/env $state/server $state/database
}

start() {
  [ ! -e $state/database ] || { echo "Already started here: local.sh stop first" >&2; exit 1; }
  mkdir -p $state /tmp/verify
  trap 'echo "Start failed; logs are in $state" >&2; stop' ERR
  docker run -d --rm -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=pp_verify \
    -p 127.0.0.1::5432 public.ecr.aws/docker/library/postgres:17-alpine > $state/database
  db=$(cat $state/database)
  for try in $(seq 60); do
    if docker exec "$db" pg_isready -q -h 127.0.0.1 -U postgres; then break; fi
    [ "$try" -lt 60 ]
    sleep 1
  done
  address=$(docker port "$db" 5432/tcp)
  port=$(node -e 'const s = require("net").createServer().listen(0, () => { console.log(s.address().port); s.close() })')
  printf '%s\n' "DATABASE_URI=postgres://postgres:postgres@$address/pp_verify" \
    PAYLOAD_SECRET=dev-secret USE_LOCAL_STORAGE=true \
    "SERVER_URL=http://localhost:$port" "VERIFY_URL=http://localhost:$port" > $state/env
  load
  NODE_ENV=development pnpm exec tsx scripts/seed-dev.ts > $state/seed.log 2>&1
  nohup node node_modules/next/dist/bin/next dev -p "$port" --turbopack > $state/dev.log 2>&1 &
  echo $! > $state/server
  curl -s -o /dev/null -w '%{http_code} ' --retry 30 --retry-connrefused --retry-delay 2 \
    --max-time 180 "$SERVER_URL/"
  echo "$SERVER_URL"
}

case "${1:-}" in
  start) start ;;
  run) shift; load; "$@" ;;
  stop) stop ;;
  *) echo "Usage: local.sh start | run <command> | stop" >&2; exit 1 ;;
esac
