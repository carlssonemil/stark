# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # Start dev server
npm run build        # Production build
npm run lint         # ESLint
npm test             # Run tests once (Vitest)
npm run test:watch   # Vitest in watch mode
```

To run a single test file: `npx vitest run src/lib/workout-math.test.ts`

## Environment

Copy `.env.local.example` to `.env.local`. Required variables:
- `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY`
- VAPID keys for Web Push (`npx web-push generate-vapid-keys` to generate)
- Upstash QStash token and signing keys
- `NEXT_PUBLIC_APP_URL` — deployed URL (QStash callback target)

## Architecture

**Stark** is a PWA workout tracker: Next.js 16 App Router + Supabase (auth & DB) + Zustand + shadcn/ui.

### Route structure

- `src/app/(app)/` — authenticated app shell (dashboard, exercises, history, planner, profile, stats)
- `src/app/workout/[id]/` — active workout session (separate from the app shell, no nav)
- `src/app/auth/` — login/signup
- `src/app/onboarding/` — first-run setup
- `src/app/api/push/` — Web Push API routes (`subscribe`, `schedule`, `send`, `cancel`)

### Middleware

`src/proxy.ts` acts as Next.js middleware (note: not the standard `middleware.ts` name). It calls `updateSession` from `src/lib/supabase/middleware.ts` to refresh the Supabase session cookie on every request. Auth redirects for the app shell happen in `src/app/(app)/layout.tsx` (server component that checks user and `onboarded` flag).

### State management

Three Zustand stores in `src/stores/`:

- **`workout-store`** — entire active session: exercises, sets, status. Most mutations do optimistic updates with rollback. Sets use a dual-ID pattern: `localId` (UUID created client-side) + `supabaseId` (set after the DB insert confirms). `previousSets` on each exercise is pre-populated from the user's last completed session for auto-fill.
- **`template-store`** — workout templates CRUD + sync from session.
- **`timer-store`** — rest timer, persisted to `localStorage` via Zustand `persist` middleware. Coordinates both the service-worker notification and the server-side push.

`UserPreferencesContext` (`src/contexts/user-preferences-context.tsx`) provides `weightUnit` and `distanceUnit` globally. Values are read from the DB in the `(app)` layout and passed down.

### Supabase clients

- `src/lib/supabase/client.ts` — browser client (`createBrowserClient`)
- `src/lib/supabase/server.ts` — server client (`createServerClient`) for Server Components and API routes
- All tables use RLS; the service-role key is only used in push API routes that need to bypass RLS

### Database schema (key tables)

`profiles` → `workout_templates` → `template_exercises` → `exercises`  
`profiles` → `workout_sessions` → `session_exercises` → `sets`  
`profiles` → `personal_records`  
`push_subscriptions`, `push_notification_schedule` (Web Push)

Exercises have a `tracking_type`: `weight_reps` | `duration` | `cardio`.

### Push notifications

Rest-timer notifications use two parallel paths so they fire on iOS locked screen:
1. Service worker (`public/sw.js`) — handles foreground/Android via `setTimeout`
2. Server-side Web Push via QStash — `timer-store` calls `POST /api/push/schedule` → QStash delays → calls `POST /api/push/send` at `endsAt`

Both paths use `tag: "rest-timer"` so duplicates collapse into one notification.

### React Compiler

Enabled via `reactCompiler: true` in `next.config.ts`. Avoid manual `useMemo`/`useCallback` — the compiler handles memoization.

### UI components

`src/components/ui/` contains shadcn/ui components. Add new ones with `npx shadcn add <component>`. Domain components live in `src/components/workout/`, `src/components/exercises/`, and `src/components/templates/`.
