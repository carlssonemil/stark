# Neon and Better Auth Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move Stark from Supabase to Neon, with Google login through self-hosted Better Auth that keeps you logged in on your phone.

**Architecture:** Better Auth runs inside the Next.js app and stores logins in a `better_auth` schema in Neon. Browser and server code keep their current queries, now sent to Neon's Data API with a 15-minute token issued by Better Auth. Auth and the QStash-triggered push route use a direct, server-only database connection.

**Tech Stack:** Next.js 16.1.6, React 19, Better Auth 1.7.x, Neon Postgres and Data API, `@neon/postgrest-js`, `pg`, Kysely, Vitest, Vercel.

**Spec:** [docs/superpowers/specs/2026-12-21-neon-migration-design.md](../specs/2026-12-21-neon-migration-design.md)

## Global Constraints

- Production address: `https://stark.emca.app`.
- Google is the only way to log in, and anyone with a Google account can. No email and password, no sign-up page, and no email sending.
- Logins last 365 days, renew at most once a day, and are cached for 5 minutes. Database tokens last 15 minutes.
- Token payload is `role: "authenticated"` plus standard fields. Never include the whole user.
- User IDs are UUIDs. Emil keeps his existing ID.
- Better Auth's tables live in `better_auth`, never `auth` or `public`.
- Every `public` table has row-level security on. Only the `authenticated` role gets access.
- A failed or slow login check is never treated as a logout.
- Never add Google to `trustedProviders`.
- Pin exact versions of `better-auth` and `@neon/postgrest-js`.
- Never reuse production's signing keys or `BETTER_AUTH_SECRET` elsewhere. Neon branches copy data, so run `TRUNCATE better_auth.jwks;` on any branch made from production before using it.
- Secrets never go in the repo, logs or chat. Data exports go in `db/export/`, which is gitignored.
- Don't write `useMemo` or `useCallback`; the React Compiler is on.
- No visual changes to existing screens, except removing the email form and sign-up link from the login page.
- Until Task 8 is done, the branch builds and passes tests but can't be used end to end. Don't deploy it to production before Task 11.

## Review Focus

1. **The database is slow or down when the app opens:** show a retry screen and stay logged in, never the login page. (Tasks 4, 5)
2. **A token expires mid-workout while several sets save at once:** one token fetch, and every save succeeds. (Task 6)
3. **Your Google address differs from the one stored in Supabase:** the move must stop and ask, not leave you in a new, empty account. (Task 10)
4. **Google login is cancelled or fails:** you're back on the login page with a clear message and a working button. (Task 5)
5. **One person signs out and another signs in on the same phone:** the second never sees or writes the first's data. (Task 6)

## File Structure

| File | Responsibility |
|---|---|
| `db/migrations/0000_better_auth.sql` | Better Auth tables, generated |
| `db/migrations/0001_initial.sql` | All app tables, rules, functions and grants |
| `db/seed.sql` | Default exercises, for fresh databases |
| `db/check-isolation.mjs` | Proves two users can't reach each other's data |
| `db/verify-counts.sql` | Row counts and totals, for comparing databases |
| `src/lib/db/pool.ts` | Direct Postgres connection, server only |
| `src/lib/db/client.ts`, `server.ts` | Data API clients for browser and server |
| `src/lib/auth/server.ts` | Better Auth configuration |
| `src/lib/auth/session.ts` | Server helpers: current user, database token |
| `src/lib/auth/client.ts` | Better Auth browser client |
| `src/lib/auth/browser-session.ts` | Browser helpers: session check, current user, token |
| `src/lib/auth/token-cache.ts` | Reuses tokens until shortly before they expire |
| `src/components/session-keep-alive.tsx` | Renews the login when the app opens |

---

### Task 1: Measure today's slow open

**Files:**
- Create: `scripts/measure-open.mjs`, `docs/superpowers/plans/2026-12-21-neon-migration-notes.md`

- [ ] **Step 1: Write the script.** It takes no arguments and reads `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from the environment. It times each request below twice, in order, and prints `name, first ms, second ms, status`:
  - `hosting`: `GET https://stark.emca.app/auth/login`
  - `auth`: `GET {SUPABASE_URL}/auth/v1/health`
  - `query`: `GET {SUPABASE_URL}/rest/v1/exercises?select=id&limit=1`

  The two Supabase requests send the anon key as the `apikey` header.
- [ ] **Step 2: Run it after Stark has been unused for at least 24 hours.**

  Run: `node --env-file=.env.local scripts/measure-open.mjs`
  Expected: three rows. A first time far above the second shows which part is slow to wake.
- [ ] **Step 3: Write the numbers in the notes file**, with the date and how long the app had been idle. State which part dominates. If it's `hosting`, tell Emil that Neon will fix the pausing but not most of the slowness, and ask whether to continue.
- [ ] **Step 4: Commit** with `chore: measure how long Stark takes to open`.

---

### Task 2: Prove the risky parts (throwaway)

Nothing here is merged. Work on a separate `spike/neon` git branch and a `spike` Neon branch. **This is a gate:** if a check fails with no fix below, stop and go back to Emil.

**Needs from Emil:** a Neon project in the region closest to the Vercel functions. Ask for its connection string with `request_secret`.

- [ ] **Step 1: Turn on the Data API** on the `spike` branch, without Neon Auth. Confirm it's available on the free plan.
- [ ] **Step 2: Create two small tables**, `parent(id uuid, user_id uuid)` and `child(id uuid, parent_id uuid)`, with the same style of rules as `workout_sessions` and `session_exercises`, plus the `get_exercise_session_counts`-style function using `auth.uid()`.
- [ ] **Step 3: Build a minimal Next.js app** with Better Auth and the `jwt` plugin, using the options in Task 4. Deploy it as a Vercel preview without deployment protection, because Neon must be able to read `/api/auth/jwks`.
- [ ] **Step 4: Register the JWKS address in Neon** under Data API settings, as "Other Provider".
- [ ] **Step 5: Check each item and record pass or fail in the notes file** (copy that file to the main work branch):

| Check | Pass means | If it fails |
|---|---|---|
| Token accepted | A query returns 200 | Try `keyPairConfig: { alg: "ES256" }`, then `RS256` |
| Rules apply | User B gets no rows from user A | Stop |
| Nested `!inner` query | Returns nested rows | Stop |
| `upsert` with `onConflict` | Second call updates the row | Stop |
| `rpc()` | Returns the caller's rows only | Stop |
| Local development | A query from `localhost` succeeds | Serve the dev branch's public keys from a public address, or use a tunnel |
| Pooled connection | Better Auth works through the `-pooler` address with `schemaName` | Use the direct address |
| Renewal on iPhone | With `expiresIn` 10 minutes and `updateAge` 1 minute, the installed app is still logged in after 15 minutes of occasional use | Stop |
| Wake-up | First request after 10 idle minutes succeeds | Record the time and error, then adjust the timeout in Task 4 |

- [ ] **Step 6: Record the decisions** in the notes: signing method, local development setup and connection address. Delete the preview deployment, the Neon `spike` branch and the `spike/neon` git branch.
- [ ] **Step 7: Commit the notes** with `docs: record Neon test results`.

---

### Task 3: Database baseline

**Files:**
- Create: `db/migrations/0000_better_auth.sql` (filled in Task 4), `db/migrations/0001_initial.sql`, `db/check-isolation.mjs`
- Move: `supabase/seed.sql` to `db/seed.sql`
- Modify: `.gitignore` (add `/db/export/`)

**Interfaces:**
- Produces: the same tables, columns and functions as today, and `profiles.id` referencing `better_auth."user"(id)`.

- [ ] **Step 1: Write `0001_initial.sql`** as the end state of all seven files in `supabase/migrations/`, folding later `ALTER TABLE` changes into the table definitions. Differences from Supabase:
  - `profiles.id` is `UUID PRIMARY KEY REFERENCES better_auth."user"(id) ON DELETE CASCADE`.
  - Leave out `handle_new_user()` and the `on_auth_user_created` trigger.
  - End with these grants:

```sql
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_exercise_session_counts() TO authenticated;
GRANT EXECUTE ON FUNCTION set_profile_preference(TEXT, JSONB) TO authenticated;
REVOKE ALL ON SCHEMA better_auth FROM PUBLIC;
```

- [ ] **Step 2: Check the columns match Supabase.** Apply the old migrations and the new file to two local Docker Postgres databases, each with stand-in `auth.uid()`, `auth.users`, `better_auth."user"` and `authenticated` definitions. Run this on both and compare:

```sql
SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns WHERE table_schema = 'public' ORDER BY 1, 2;
```

  Expected: no differences.
- [ ] **Step 3: Check every table has row-level security.**

```sql
SELECT relname FROM pg_class
WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND NOT relrowsecurity;
```

  Expected: no rows.
- [ ] **Step 4: Write `db/check-isolation.mjs`.** It reads `NEXT_PUBLIC_NEON_DATA_API_URL`, `TOKEN_A` and `TOKEN_B`. As user A it creates a profile, a custom exercise and one row in every other table, using fixed values. As user B it then tries to select, update and delete each row, and to insert a row owned by A. It cleans up A's rows, prints one line per table and exits with code 1 if B succeeds at anything. It also asserts that a request with `Accept-Profile: better_auth` is refused. It runs in Task 5, once accounts exist.
- [ ] **Step 5: Commit** with `feat: add Neon database baseline`.

---

### Task 4: Better Auth on the server

**Files:**
- Create: `src/lib/db/pool.ts`, `src/lib/auth/server.ts`, `src/lib/auth/session.ts`, `src/app/api/auth/[...all]/route.ts`
- Modify: `package.json`, `.env.local.example`, `db/migrations/0000_better_auth.sql`
- Test: `src/lib/auth/session.test.ts`, `src/lib/auth/server.test.ts`

**Interfaces:**
- Produces:
  - `pool: Pool` from `src/lib/db/pool.ts`
  - `auth` from `src/lib/auth/server.ts`
  - `type AuthUser = { id: string; email: string; name: string }`
  - `getCurrentUser(): Promise<AuthUser | null>` and `getDataToken(): Promise<string>` from `src/lib/auth/session.ts`, both wrapped in React `cache()`

**Needs from Emil:** Google credentials with `https://stark.emca.app/api/auth/callback/google` and `http://localhost:3000/api/auth/callback/google` as callback addresses. Set the Google login screen to "External" and publish it ("In production"). Request only name, email and profile. Also needed: a second Google account for the isolation check.

- [ ] **Step 1: Install packages.** `npm install --save-exact better-auth @neon/postgrest-js` and `npm install pg kysely`, then `npm install -D @types/pg`.
- [ ] **Step 2: Write the failing tests.**
  - `session.test.ts` (mock `./server` and `next/headers`):

```ts
it("returns null when there is no session", async () => {
  getSession.mockResolvedValue(null);
  expect(await getCurrentUser()).toBeNull();
});

it("throws instead of returning null when the check fails", async () => {
  getSession.mockRejectedValue(new Error("database unavailable"));
  await expect(getCurrentUser()).rejects.toThrow("database unavailable");
});
```

  - `server.test.ts`: assert on `auth.options` that `session.expiresIn` is `31536000`, `session.updateAge` is `86400`, `session.deferSessionRefresh` is `true`, `rateLimit.storage` is `"database"`, `emailAndPassword` is undefined, and `account?.accountLinking?.trustedProviders` is undefined.
- [ ] **Step 3: Run** `npx vitest run src/lib/auth`. Expected: FAIL, modules not found.
- [ ] **Step 4: Implement the pool and auth configuration.** The pool uses `DATABASE_URL`, `max: 5` and `connectionTimeoutMillis: 10_000`, unless Task 2 recorded otherwise. Don't import `server-only` in these files, because Better Auth's command-line tool can't load it. The auth options are:

```ts
export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,
  database: { dialect: new PostgresDialect({ pool }), type: "postgres", schemaName: "better_auth" },
  advanced: { database: { generateId: "uuid" } },
  session: {
    expiresIn: 60 * 60 * 24 * 365,
    updateAge: 60 * 60 * 24,
    // GET never renews; only POST /get-session does. Server-rendered pages
    // can't save cookies, so a renewal there would be lost.
    deferSessionRefresh: true,
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  socialProviders: { google: { clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET! } },
  rateLimit: { storage: "database" }, // in-memory counts don't work on serverless
  plugins: [
    jwt({ jwt: { expirationTime: "15m", definePayload: () => ({ role: "authenticated" }) } }),
    nextCookies(), // must be last
  ],
});
```

  Add the signing method if Task 2 changed it.

- [ ] **Step 5: Implement `session.ts`.** `getCurrentUser` calls `auth.api.getSession({ headers: await headers() })` and lets errors through. `getDataToken` calls `auth.api.getToken` with the same headers and returns `token`.
- [ ] **Step 6: Add the route:** `export const { GET, POST } = toNextJsHandler(auth);`
- [ ] **Step 7: Update `.env.local.example`.** Add `DATABASE_URL`, `NEXT_PUBLIC_NEON_DATA_API_URL`, `BETTER_AUTH_SECRET` (`openssl rand -base64 32`), `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, each with a one-line comment. Leave the Supabase ones until Task 9.
- [ ] **Step 8: Generate the auth tables** with `npx auth@latest generate --config src/lib/auth/server.ts --output db/migrations/0000_better_auth.sql`. Check that every table is in `better_auth`, IDs are `uuid`, and the user, session, account, verification, jwks and rate-limit tables are there. Add `CREATE SCHEMA IF NOT EXISTS better_auth;` at the top if missing.
- [ ] **Step 9: Apply both migrations to a Neon `dev` branch** with the Data API on: `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f db/migrations/0000_better_auth.sql -f db/migrations/0001_initial.sql -f db/seed.sql`. Then refresh the Data API's schema cache in the Neon console.
- [ ] **Step 10: Run** `npm test`, `npm run lint` and `npx tsc --noEmit`. Expected: PASS, with no new lint errors compared to `main`.
- [ ] **Step 11: Commit** with `feat: add Better Auth`.

---

### Task 5: Login page, route protection and staying logged in

**Files:**
- Create: `src/lib/auth/client.ts`, `src/lib/auth/browser-session.ts`, `src/components/session-keep-alive.tsx`, `src/app/auth/layout.tsx`
- Modify: `src/app/auth/login/page.tsx`, `src/proxy.ts`, `src/app/(app)/layout.tsx`, `src/app/workout/[id]/layout.tsx`, `src/app/error.tsx`
- Delete: `src/app/auth/signup/`, `src/app/auth/callback/route.ts`
- Test: `src/lib/auth/browser-session.test.ts`, `src/proxy.test.ts`

**Interfaces:**
- Consumes: `getCurrentUser()` from `@/lib/auth/session`; `AuthUser`.
- Produces, from `src/lib/auth/browser-session.ts`:
  - `type SessionCheck = { status: "signed-in"; user: AuthUser } | { status: "signed-out" } | { status: "unavailable" }`
  - `checkSession(): Promise<SessionCheck>`: asks the server, and renews the login if it's due
  - `authClient` from `src/lib/auth/client.ts`

- [ ] **Step 1: Write the failing tests** with `fetch` mocked:

```ts
it("renews with a POST that skips the cache", async () => {
  await checkSession();
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/auth/get-session?disableCookieCache=true",
    expect.objectContaining({ method: "POST" }),
  );
});
// 200 with a session        -> { status: "signed-in", user: { id, email, name } }
// 200 with null             -> { status: "signed-out" }
// 500, 401, 429, bad JSON, or a rejected fetch -> { status: "unavailable" }
```

  `proxy.test.ts`: without a session cookie, `/` redirects to `/auth/login`, while `/auth/login`, `/api/push/send` and `/api/auth/jwks` pass through. With one, `/` and `/auth/login` both pass through.
- [ ] **Step 2: Run** `npx vitest run src/lib/auth/browser-session.test.ts src/proxy.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `client.ts` and `checkSession`.** `authClient` is `createAuthClient()` from `better-auth/react` with `jwtClient()`. Only a 200 response containing `null` means signed out.
- [ ] **Step 4: Rewrite `src/proxy.ts`** to use only `getSessionCookie(request)` from `better-auth/cookies`. Keep the existing `matcher`. Don't redirect signed-in users here, because an expired cookie would loop.
- [ ] **Step 5: Add `src/app/auth/layout.tsx`:** redirect to `/` when `getCurrentUser()` returns a user.
- [ ] **Step 6: Make the login page Google only.** Remove the email form, the "or" divider and the sign-up link. The button calls `authClient.signIn.social({ provider: "google", callbackURL: "/", errorCallbackURL: "/auth/login" })`. If the page opens with an `error` query, or the call fails, show "Couldn't sign in with Google. Try again." and re-enable the button.
- [ ] **Step 7: Delete the sign-up page and old callback.** `grep -rn "auth/signup\|auth/callback" src` prints nothing.
- [ ] **Step 8: Add `SessionKeepAlive`**, a client component that renders nothing. It calls `checkSession()` on load, and again when the app becomes visible if the last successful check was over an hour ago. It goes to `/auth/login` only on `signed-out`, and does nothing on `unavailable`. Render it in the `(app)` layout beside `PushSubscriptionSync`, and in the workout layout.
- [ ] **Step 9: Switch both layouts' login checks** to `getCurrentUser()`. An error must reach `src/app/error.tsx` rather than be caught. Make sure that page says "Stark couldn't load. Check your connection and try again." with a "Try again" button that reloads the page.
- [ ] **Step 10: Run** `npm test`, `npm run lint`, `npx tsc --noEmit` and `npm run build`. Expected: PASS.
- [ ] **Step 11: Check in a browser against the `dev` branch:**
  - Google login works. Cancelling it on Google's screen returns to the login page with the error message.
  - `/auth/login` sends you home when you're already logged in, and `/auth/signup` no longer exists.
  - Setting `DATABASE_URL` to an unreachable host while logged in, then waiting out the 5-minute cache, shows the retry page and not login. Restoring it logs you straight back in.
  - Setting the session's `expiresAt` to 10 days from now in the database, then reopening the app, moves it to about a year away and updates the cookie's expiry.
- [ ] **Step 12: Run the isolation check.** Log in with each of the two Google accounts, get a token for each from `/api/auth/token`, and run `node --env-file=.env.local db/check-isolation.mjs`. Expected: every table passes, exit code 0.
- [ ] **Step 13: Commit** with `feat: switch login to Better Auth`.

---

### Task 6: Database clients

**Files:**
- Create: `src/lib/auth/token-cache.ts`, `src/lib/db/client.ts`, `src/lib/db/server.ts`
- Modify: `src/lib/auth/browser-session.ts`
- Test: `src/lib/auth/token-cache.test.ts`, `src/lib/auth/browser-session.test.ts`

**Interfaces:**
- Consumes: `getDataToken()`, `checkSession()`.
- Produces:
  - `createTokenCache(fetchToken: () => Promise<string>): { getToken(): Promise<string>; clear(): void }`
  - `createClient(): NeonPostgrestClient` from `@/lib/db/client`, and `createClient(): Promise<NeonPostgrestClient>` from `@/lib/db/server`. These match how the Supabase versions are called today.
  - From `browser-session.ts`: `getCurrentUser(): Promise<AuthUser | null>`, `getBrowserToken(): Promise<string>`, `clearBrowserSession(): void`

- [ ] **Step 1: Write the failing token tests** with fake timers and JWT-shaped strings whose `exp` is 15 minutes away:

```ts
it("shares one fetch between simultaneous callers", async () => {
  const cache = createTokenCache(fetchToken);
  const tokens = await Promise.all([cache.getToken(), cache.getToken(), cache.getToken()]);
  expect(new Set(tokens).size).toBe(1);
  expect(fetchToken).toHaveBeenCalledTimes(1);
});
// reuses the token at 13 minutes
// fetches a new one at 14 minutes 1 second (60 seconds before expiry)
// a failed fetch rejects, and the next call tries again
// after clear(), a fetch already in progress is not stored
```

- [ ] **Step 2: Write the failing user tests.** `getCurrentUser()` remembers the user after the first successful check, returns `null` when signed out or unavailable, and doesn't remember either of those. After `clearBrowserSession()`, it and `getBrowserToken()` both ask the server again.
- [ ] **Step 3: Run** `npx vitest run src/lib/auth`. Expected: FAIL.
- [ ] **Step 4: Implement the cache and helpers.** `getBrowserToken` reads `/api/auth/token`. A 401 there must only fail the query: Better Auth also returns it when the database is down. Call `clearBrowserSession()` on sign-out. Google login reloads the page, which clears it anyway.
- [ ] **Step 5: Implement both clients** as `new NeonPostgrestClient({ dataApiUrl: process.env.NEXT_PUBLIC_NEON_DATA_API_URL!, options: { global: { fetch: fetchWithToken(getToken) } } })`, using `getBrowserToken` in the browser and `getDataToken` on the server.
- [ ] **Step 6: Run** `npm test` and `npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 7: Commit** with `feat: add Neon Data API clients`.

---

### Task 7: Switch server pages and push routes

**Files:**
- Modify, pages: `src/app/(app)/layout.tsx`, `src/app/(app)/page.tsx`, and `page.tsx` in `(app)/planner`, `(app)/profile`, `(app)/profile/settings`, `(app)/exercises`, `(app)/exercises/[id]`, `(app)/history` and `(app)/stats`; `src/app/workout/[id]/layout.tsx` and `page.tsx`; `src/app/workout/rate/[id]/page.tsx`; `src/app/workout/summary/[id]/page.tsx`
- Modify, push routes: `cancel`, `claim`, `schedule`, `subscribe` and `send` under `src/app/api/push/`
- Test: `src/app/api/push/send/route.test.ts`

**Interfaces:**
- Consumes: `createClient()` from `@/lib/db/server`, `getCurrentUser()` from `@/lib/auth/session`, `pool`.

- [ ] **Step 1: Write the failing push tests**, mocking `pool.query`, `Receiver` and `web-push`:
  - An invalid signature returns 401 and never touches the database.
  - When the claim returns no rows, nothing is sent and the response has `skipped: true`.
  - A successful claim sends once per subscription.
  - A 410 from one subscription deletes only that endpoint, and the others are still sent.
- [ ] **Step 2: Run** `npx vitest run src/app/api/push`. Expected: FAIL.
- [ ] **Step 3: Rewrite the database calls in `send/route.ts`** using `pool.query` with parameters. Keep the signature check, logging and responses. The claim must stay one statement:

```sql
DELETE FROM push_notification_schedule
WHERE user_id = $1 AND notification_id = $2 AND cancelled = false
RETURNING user_id
```

- [ ] **Step 4: Switch the other files.** Change the `createClient` import and replace `supabase.auth.getUser()` with `getCurrentUser()`. Leave the queries alone. `exercises/page.tsx` needs only the import.
- [ ] **Step 5: Run** `npm test`, `npx tsc --noEmit` and `npm run build`. Expected: PASS.
- [ ] **Step 6: Check nothing was missed:** `grep -rln "supabase/server" src` prints nothing.
- [ ] **Step 7: Commit** with `feat: read server pages and push data from Neon`.

---

### Task 8: Switch browser code

**Files:**
- Modify: every file listed by `grep -rlE "supabase/client|@supabase/supabase-js" src`: 20 files using the browser client, plus `src/lib/workout/detect-prs.ts`

**Interfaces:**
- Consumes: `createClient()` from `@/lib/db/client`; `getCurrentUser()`, `checkSession()` and `clearBrowserSession()` from `@/lib/auth/browser-session`; `authClient`.

- [ ] **Step 1: Switch the imports and user lookups**, leaving queries alone. In `detect-prs.ts`, the parameter type becomes `NeonPostgrestClient`.
- [ ] **Step 2: Update onboarding.** Change `profiles` from `.update({...}).eq("id", user.id)` to `.upsert({ id: user.id, ...sameFields })`.
- [ ] **Step 3: Stop outages from looking like logouts.** `onboarding/page.tsx` and `start-workout-button.tsx` send people to login when there's no user. Use `checkSession()` there: go to login only on `signed-out`. On `unavailable`, show the toast "Couldn't reach Stark. Check your connection and try again." and re-enable the button.
- [ ] **Step 4: Update sign-out** in `settings-client.tsx`: `await authClient.signOut()`, then `clearBrowserSession()`, then the current redirect. If sign-out fails, show "Couldn't sign out. Try again." and stay on the page.
- [ ] **Step 5: Run** `npm test`, `npm run lint`, `npx tsc --noEmit` and `npm run build`. Expected: PASS.
- [ ] **Step 6: Check nothing was missed:** `grep -rnE "supabase/client|\.auth\.getUser|@supabase" src` prints only files in `src/lib/supabase/`.
- [ ] **Step 7: Check in a browser against the `dev` branch:**
  - Onboarding with a new account, then create, edit and reorder a template.
  - Set a weekly schedule, and import a preset and a Fitbod file.
  - Do a full workout with a superset, a drop in weight and a swapped exercise. Leave it 16 minutes, then save three sets quickly: all three save.
  - Finish, rate it, and check the summary, history, records and stats.
  - Change every setting and reload.
  - Sign out and in as a second account: none of the first account's data appears.
- [ ] **Step 8: Commit** with `feat: move browser queries to Neon`.

---

### Task 9: Remove Supabase

**Files:**
- Delete: `src/lib/supabase/`, `supabase/`
- Modify: `package.json`, `.env.local.example`, `CLAUDE.md`, `README.md`, `public/sw.js` (comment only), and files with leftover `supabase` names

- [ ] **Step 1: Delete both folders**, run `npm uninstall @supabase/ssr @supabase/supabase-js`, and remove the three Supabase variables from `.env.local.example`.
- [ ] **Step 2: Update `CLAUDE.md` and `README.md`:** stack, environment variables, middleware, database clients, how login renewal works and why, how to apply `db/migrations/`, clearing the signing keys on Neon branches copied from production, and the local development setup from Task 2.
- [ ] **Step 3: Run** `npm test` and `npm run build`. Expected: PASS. Commit with `chore: remove Supabase`.
- [ ] **Step 4: Rename leftovers with no behavior change:** the `supabase` variables and parameters become `db`, and the `supabaseId` field becomes `dbId`.
- [ ] **Step 5: Run** `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` and `grep -rni supabase src public package.json`. Expected: all pass, and grep prints nothing.
- [ ] **Step 6: Commit** with `refactor: rename leftover Supabase names`.

---

### Task 10: Rehearse the data move

**Files:**
- Create: `db/move-from-supabase.sh`, `db/verify-counts.sql`

**Needs from Emil:** the Supabase connection string, through `request_secret` with file delivery, and no active workout.

- [ ] **Step 1: Write `verify-counts.sql`.** One result with a `name` and `value` column: the row count of every `public` table except the two push tables, plus the sum of `sets.weight * sets.reps`, the sum of `workout_sessions.total_volume`, and the earliest and latest `started_at`. Order by `name`.
- [ ] **Step 2: Write `move-from-supabase.sh`.** It reads `SUPABASE_DB_URL`, `DATABASE_URL` and `GOOGLE_EMAIL` (the address you'll log in with), stops on any error, and never prints either. In order:
  1. Stop if Supabase has more than one row in `profiles`, any workout with status `active`, or an email in `auth.users` that differs from `GOOGLE_EMAIL`, ignoring case. For a different email, ask Emil which address to use before changing anything.
  2. Stop if Neon already has rows in `profiles` or `exercises`.
  3. Export with `pg_dump --data-only --schema=public --exclude-table='public.push_*'` to `db/export/stark-<timestamp>.sql`.
  4. In one transaction, insert the `better_auth."user"` row with the ID, email and creation date from Supabase's `auth.users`, the profile's display name, and `"emailVerified" = true`. Then load the export.
  5. Run `verify-counts.sql` on both databases and compare. Exit with code 1 on any difference.
- [ ] **Step 3: Rehearse on a Neon `rehearsal` branch** with both migrations applied and **no seed file**. Expected: no differences.
- [ ] **Step 4: Run it again on the same branch.** Expected: it stops at check 2 and changes nothing.
- [ ] **Step 5: Run the app against the `rehearsal` branch.** Log in with Google. Expected: straight to the dashboard with no onboarding, and with full history, templates, schedule and records. Check that `better_auth."user"` still has one row, with your original ID.
- [ ] **Step 6: Commit** with `feat: add script to move data from Supabase`. Confirm `git status` shows nothing from `db/export/`.

---

### Task 11: Switch over

Each step here affects the live app. **Get Emil's go-ahead before starting.**

- [ ] **Step 1: Prepare Neon's main branch:** Data API on with `--jwks-url https://stark.emca.app/api/auth/jwks`, migrations 0000 and 0001 applied, `neonctl data-api refresh-schema`, no seed file. Neon accepts the address before it exists (tested on a temporary branch). The Data API must come before the deploy, because the build needs its address, and before 0001, which uses its `auth.uid()`.
- [ ] **Step 2: Add the production variables in Vercel**, with `BETTER_AUTH_URL=https://stark.emca.app` and a new `BETTER_AUTH_SECRET`. Emil saves a copy of the secret in his password manager. Keep the Supabase variables for rollback.
- [ ] **Step 3: Open a pull request** and get checks and review done.
- [ ] **Step 4: Emil finishes any workout and stops using the app.** Run `db/move-from-supabase.sh` against main with `CHANGE_EMAIL=yes`. Expected: no differences. Copy the export somewhere safe outside the repo. Nobody can log in on Neon before the deploy, so the move always comes first.
- [ ] **Step 5: Merge and deploy.** Check that `https://stark.emca.app/api/auth/jwks` loads and that a logged-in page shows data.
- [ ] **Step 6: Check on the iPhone, in the installed app:**
  - Google login goes straight to the dashboard, with all history.
  - A short workout saves, finishes and shows up in history.
  - A second Google account can log in, goes through onboarding, and sees the default exercises but none of Emil's data.
  - A rest-timer notification arrives once on the locked phone. A cancelled one doesn't arrive.
  - Closing and reopening the app keeps you logged in, including after 10 idle minutes.
- [ ] **Step 7: Simulate a long gap.** In the database, set your session's `"expiresAt"` and `"updatedAt"` 8 days earlier, then open the app. Expected: still logged in, and the expiry moves to a year from now.
- [ ] **Step 8: Time it again** after 24 idle hours. Point the script's `auth` and `query` rows at `https://stark.emca.app/api/auth/ok` and the Neon Data API, and add the results to the notes.
- [ ] **Step 9: Clean up after three successful workouts** and Emil's approval: remove the Supabase variables from Vercel, pause or delete the Supabase project, and delete the Neon `rehearsal` branch.

**If something goes wrong before step 9:** use Vercel's rollback to the previous deployment. Supabase is untouched. Copy any workouts logged on Neon since the switch back by hand.
