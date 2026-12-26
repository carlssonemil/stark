# Stark

A personal workout tracking app. Log workouts, track progress, and manage exercise templates.

Built with Next.js, Neon, Better Auth, and Tailwind CSS. Installable as a PWA.

## Development

```bash
npm run dev
```

Requires a Neon database with the Data API turned on, and Google login credentials. Copy `.env.local.example` to `.env.local` and fill in your credentials.

Neon checks logins against the app's public keys and can't reach `localhost`. For local development, publish the output of `http://localhost:3000/api/auth/jwks` at any public address and use that as the Data API's JWKS URL. Otherwise you can log in, but every page fails to load its data.

## Stack

- **Next.js** — framework
- **Neon** — Postgres database and Data API
- **Better Auth** — Google login
- **Zustand** — client state
- **Radix UI** — dialogs, inside the app's own components (`src/components/stark/`)
- **Sentry** — error reports, in production only
- **Vitest** — tests

## Backups

Every night, GitHub Actions saves an encrypted copy of the database and keeps it for 30 days (`.github/workflows/backup.yml`). GitHub emails you if it fails. To make one right away, run `gh workflow run backup.yml`.

The copies can only be opened with the private key that belongs to `db/backup-key.pub`. **Without that key they are useless.** It's in no repo and not on GitHub, so keep it in a password manager.

Logins and signing keys aren't included.

### Restoring

If something went wrong in the last few hours, try Neon's own restore first. It's quicker and loses less.

1. Install the tools: `brew install age postgresql@18`, and put `/opt/homebrew/opt/postgresql@18/bin` first in your `PATH`.
2. Create a new Neon project in Frankfurt with Postgres 18. Turn on its Data API, with `https://<the app's address>/api/auth/jwks` as the JWKS URL. Don't create any tables.
3. Download a backup. Find the run with `gh run list --workflow backup.yml`, then:
   ```bash
   gh run download <run id> --name backup
   ```
4. Restore it, using the direct address of the new database (without `-pooler`):
   ```bash
   DATABASE_URL="..." db/restore.sh stark-<date>.dump.age <private key file>
   ```
   It stops if the database already has Stark's tables, and prints the row counts when it's done.
5. Run `neonctl data-api refresh-schema`. Then point `DATABASE_URL` and `NEXT_PUBLIC_NEON_DATA_API_URL` on Vercel to the new database and redeploy.
6. Delete again any accounts that were deleted after the backup was made.
7. Set up backups of the new database, as below.

Everyone has to log in again afterwards.

### Setup

1. Create a key pair. Ubuntu's `age` can't read the newer kind, so turn that off:
   ```bash
   age-keygen -pq=false -o backup-key.txt
   age-keygen -y backup-key.txt > db/backup-key.pub
   ```
2. Create the read-only login, as the database owner:
   ```bash
   psql "$DATABASE_URL" -v password="<a long random password>" -f db/backup-role.sql
   ```
3. Save that login's direct connection string (without `-pooler`) with `gh secret set BACKUP_DATABASE_URL`.

## User reports

"Report a problem" in Settings creates an issue labelled `user report` in this repo, where anyone can read it. It never includes the user's name or email address. It's sent by a GitHub app, because you wouldn't be notified about issues made with your own key.

To set it up, [create a GitHub app](https://github.com/settings/apps/new) with webhooks off and one repository permission: **Issues, read and write**. Generate a private key, install the app on this repo only, and fill in the `GITHUB_*` variables.

## Push Notifications

Rest-timer notifications are delivered via server-side Web Push so they fire even when the iOS screen is locked.

### How it works

1. When the user grants notification permission, the browser subscribes to Web Push using a VAPID public key. The subscription (endpoint + keys) is saved to the `push_subscriptions` table.
2. When a rest timer starts, the client calls `POST /api/push/schedule` with the `endsAt` timestamp. This upserts a row into `push_notification_schedule` and enqueues a delayed job via [Upstash QStash](https://upstash.com/docs/qstash).
3. At `endsAt`, QStash calls `POST /api/push/send`. The endpoint verifies the QStash signature, checks the notification hasn't been cancelled (e.g. user skipped the timer), then sends a Web Push to all of the user's subscribed devices via the `web-push` library.
4. Expired subscriptions (HTTP 410 from the push service) are cleaned up automatically.

The service-worker-based fallback (`setTimeout` in `sw.js`) still runs in parallel — on Android/foreground this fires; on iOS locked screen the server push fires. Both use `tag: "rest-timer"` so duplicates collapse into one notification.

### Setup

1. Generate VAPID keys (one-time):
   ```bash
   npx web-push generate-vapid-keys
   ```
2. Create a free account at [console.upstash.com](https://console.upstash.com), create a QStash instance, and copy the token and signing keys.
3. Add all values to `.env.local` (see `.env.local.example`).
4. Set `NEXT_PUBLIC_APP_URL` to your deployed URL so QStash knows where to call back.
