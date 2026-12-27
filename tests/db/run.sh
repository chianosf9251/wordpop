#!/bin/sh
# Apply every migration to a throwaway local Postgres and test the policies.
set -eu
export LC_ALL=C
cd "$(dirname "$0")/../.."
bin=${PG_BIN:-/opt/homebrew/opt/postgresql@18/bin}
dir=$(mktemp -d "${TMPDIR:-/tmp}/wp.XXXXXX")
trap '"$bin/pg_ctl" -D "$dir/data" stop -m immediate >/dev/null 2>&1; rm -rf "$dir"' EXIT
"$bin/initdb" -D "$dir/data" -U postgres --auth=trust --no-locale -E UTF8 >/dev/null
"$bin/pg_ctl" -D "$dir/data" -l "$dir/log" -w \
  -o "-c listen_addresses='' -k $dir" start >/dev/null
run() { "$bin/psql" -h "$dir" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -o /dev/null -f "$1"; }
run tests/db/stub.sql
for migration in supabase/migrations/*.sql; do run "$migration"; done
"$bin/psql" -h "$dir" -U postgres -d postgres -q -o /dev/null -f tests/db/policies.sql
