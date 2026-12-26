#!/usr/bin/env bash
# Starts a throwaway Postgres, adds our tables, runs every test and removes it again.
set -euo pipefail
cd "$(dirname "$0")/.."
bin=$(ls -d /usr/lib/postgresql/*/bin | tail -1)
dir=$(mktemp -d)
as=()
if [ "$(id -u)" = 0 ]; then chown postgres "$dir"; as=(runuser -u postgres --); fi
trap '"${as[@]}" "$bin/pg_ctl" -D "$dir/data" -m immediate stop >/dev/null; rm -rf "$dir"' EXIT
"${as[@]}" "$bin/initdb" -D "$dir/data" -U postgres -A trust --no-sync >/dev/null
"${as[@]}" "$bin/pg_ctl" -D "$dir/data" -o "-p 54329 -k $dir -c listen_addresses=127.0.0.1 -c fsync=off -c timezone=Asia/Tokyo" -l "$dir/log" -w start >/dev/null
export DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres
psql "$DATABASE_URL" -qv ON_ERROR_STOP=1 -f tests/supabase-stand-in.sql
for file in migrations/*.sql; do
  # The daily timer needs an extension that only Supabase has.
  case $file in *_daily_job.sql) continue ;; esac
  psql "$DATABASE_URL" -qv ON_ERROR_STOP=1 -1 -f "$file"
done
deno test --allow-net --allow-env --allow-read "$@" tests
# The way back works, and leaves nothing of ours.
psql "$DATABASE_URL" -qv ON_ERROR_STOP=1 -1 -f undo-first-version.sql 2>/dev/null
[ "$(psql "$DATABASE_URL" -Atc "select count(*) from pg_namespace where nspname = 'private'")" = 0 ]
