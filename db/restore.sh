#!/usr/bin/env bash
# Puts a backup into an empty database. See "Backups" in the README.
#
#   DATABASE_URL=... db/restore.sh <file.dump.age> <private key file>
#
# Needs age, and Postgres tools at least as new as the database. The database
# needs the Neon Data API turned on first, because the access rules use it.

set -euo pipefail
umask 077

: "${DATABASE_URL:?must be set}"
file=${1:?"usage: db/restore.sh <file.dump.age> <private key file>"}
key=${2:?"usage: db/restore.sh <file.dump.age> <private key file>"}

query() { psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -Atc "$1"; }

[ "$(query "SELECT to_regclass('public.profiles') IS NULL AND to_regclass('better_auth.\"user\"') IS NULL")" = t ] || {
  echo "Stopped: this database already has Stark's tables. Use an empty one." >&2
  exit 1
}
[ "$(query "SELECT to_regprocedure('auth.uid()') IS NOT NULL")" = t ] || {
  echo "Stopped: turn on the Neon Data API for this database first." >&2
  exit 1
}

dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
age --decrypt --identity "$key" --output "$dir/dump" "$file"

# Every database already has the public schema, and Neon's own settings, which
# only Neon may change.
pg_restore --list "$dir/dump" |
  grep -v -e ' SCHEMA - public ' -e ' DEFAULT ACL .* cloud_admin$' >"$dir/list"
pg_restore --dbname="$DATABASE_URL" --use-list="$dir/list" \
  --no-owner --exit-on-error --single-transaction "$dir/dump"

psql "$DATABASE_URL" -X -f "$(dirname "$0")/verify-counts.sql"
echo "Restored. Everyone has to log in again."
