#!/usr/bin/env bash
# Saves the database to an encrypted file. Only the private key that belongs to
# backup-key.pub can open it. Runs every night in .github/workflows/backup.yml.
#
#   BACKUP_DATABASE_URL=... db/backup.sh stark.dump.age
#
# Needs age, and a pg_dump that is at least as new as the database.

set -euo pipefail

: "${BACKUP_DATABASE_URL:?must be set}"
out=${1:?"usage: db/backup.sh <file>"}
key="$(dirname "$0")/backup-key.pub"

# Leaves out what is worthless later or shouldn't be kept: logins, signing keys,
# login attempts and pending alerts. The tables themselves are still included.
# Nothing unencrypted is written to disk.
pg_dump "$BACKUP_DATABASE_URL" \
  --format=custom --no-owner \
  --schema=public --schema=better_auth \
  --exclude-table-data=better_auth.session \
  --exclude-table-data=better_auth.jwks \
  --exclude-table-data=better_auth.verification \
  --exclude-table-data='better_auth."rateLimit"' \
  --exclude-table-data=public.push_notification_schedule |
  age --encrypt --recipients-file "$key" --output "$out"

echo "Saved $(wc -c <"$out" | tr -d ' ') bytes."
