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
- **Vitest** — tests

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
