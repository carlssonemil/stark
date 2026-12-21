#!/usr/bin/env bash
# Moves the one existing user and all their data from Supabase to Neon.
#
# Reads SUPABASE_DB_URL, DATABASE_URL and GOOGLE_EMAIL (the address you'll log
# in with) from the environment. Never prints them. Only reads from Supabase.
# Neon must have both migrations applied and no other data, including no seed.

set -euo pipefail
cd "$(dirname "$0")"
umask 077

: "${SUPABASE_DB_URL:?must be set}" "${DATABASE_URL:?must be set}" "${GOOGLE_EMAIL:?must be set}"

stop() {
  echo "Stopped: $1" >&2
  exit 1
}
old() { psql "$SUPABASE_DB_URL" -X -v ON_ERROR_STOP=1 "$@"; }
new() { psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 "$@"; }

echo "Checking Supabase..."
[ "$(old -Atc 'SELECT count(*) FROM public.profiles')" = 1 ] ||
  stop "expected exactly one profile in Supabase."
[ "$(old -Atc "SELECT count(*) FROM public.workout_sessions WHERE status = 'active'")" = 0 ] ||
  stop "a workout is still active. Finish or cancel it first."
email_matches=$(old -At -v email="$GOOGLE_EMAIL" <<'SQL'
SELECT count(*) FROM auth.users u JOIN public.profiles p ON p.id = u.id
WHERE lower(u.email) = lower(:'email');
SQL
)
[ "$email_matches" = 1 ] || [ "${CHANGE_EMAIL:-}" = yes ] ||
  stop "GOOGLE_EMAIL isn't the address stored in Supabase. If that's intended, set CHANGE_EMAIL=yes to move the account to it."

echo "Checking Neon..."
[ "$(new -Atc "SELECT to_regclass('public.profiles') IS NOT NULL AND to_regclass('better_auth.\"user\"') IS NOT NULL")" = t ] ||
  stop "can't reach Neon, or its migrations haven't been applied."
[ "$(new -Atc 'SELECT (SELECT count(*) FROM public.profiles) + (SELECT count(*) FROM public.exercises)')" = 0 ] ||
  stop "Neon already has data."
[ "$(new -Atc 'SELECT count(*) FROM better_auth."user"')" = 0 ] ||
  stop "Neon already has a user."

# In the order the foreign keys need. The push tables stay behind: devices
# subscribe again by themselves, and pending timers are worthless.
tables=(profiles exercises body_weight_logs workout_templates template_exercises
  weekly_schedule workout_sessions session_exercises sets personal_records)
dir="export/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$dir"

columns() {
  "$1" -At -v table="$2" <<'SQL'
SELECT string_agg(quote_ident(column_name), ',' ORDER BY column_name)
FROM information_schema.columns WHERE table_schema = 'public' AND table_name = :'table';
SQL
}

echo "Exporting..."
export_commands=(-c "\\copy (SELECT u.id, p.display_name, lower(u.email), true, u.created_at, now() FROM auth.users u JOIN public.profiles p ON p.id = u.id) TO '$dir/user.csv' CSV")
load_commands=(-c "\\copy better_auth.\"user\" (id, name, email, \"emailVerified\", \"createdAt\", \"updatedAt\") FROM '$dir/user.csv' CSV")
for table in "${tables[@]}"; do
  list=$(columns old "$table")
  [ "$list" = "$(columns new "$table")" ] || stop "$table has different columns in the two databases."
  export_commands+=(-c "\\copy (SELECT $list FROM public.$table) TO '$dir/$table.csv' CSV")
  load_commands+=(-c "\\copy public.$table ($list) FROM '$dir/$table.csv' CSV")
done
# Repeatable read: every table is copied as it was at the same moment.
old -q -c 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' "${export_commands[@]}" -c 'COMMIT'

echo "Loading into Neon..."
# One transaction: either everything arrives or nothing does. The user keeps
# the same id, so no other rows need changing.
# Google logins find the account by its email address.
new -q --single-transaction -v email="$GOOGLE_EMAIL" "${load_commands[@]}" \
  -f <(echo "UPDATE better_auth.\"user\" SET email = lower(:'email');")

echo "Comparing..."
old -At -F ': ' -f verify-counts.sql >"$dir/supabase.txt"
new -At -F ': ' -f verify-counts.sql >"$dir/neon.txt"
diff "$dir/supabase.txt" "$dir/neon.txt" || stop "the two databases differ (Supabase <, Neon >)."

cat "$dir/neon.txt"
echo "Done. Everything matches. The export is in db/$dir."
