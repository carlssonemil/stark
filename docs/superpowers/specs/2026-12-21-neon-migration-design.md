# Move Stark from Supabase to Neon and Better Auth

Status: approved by Emil on 2026-12-21. Production address: `stark.emca.app`. Changed the same day to Google login only, open to anyone, with no email sending.

## Why

Stark feels very slow to open after a day or two unused, and Supabase's free plan pauses the project after about a week of inactivity. Emil also wants to stay logged in on his phone, which hasn't worked well in another app that uses Neon Auth.

Stark is mainly for Emil today, but anyone can log in.

## Goals

- The app always opens without anyone having to un-pause a project.
- Opening it after days away is noticeably faster than today, confirmed by timing it before and after.
- You stay logged in on your phone, even after weeks without opening the app.
- All workout history, templates, schedule, records and custom exercises carry over.
- Every feature works as it does now, including rest-timer notifications on a locked iPhone.
- Anyone with a Google account can log in, and one account can never see another's data.

## Non-goals

- **Monthly workout reports.** They get their own design after this (see "Later").
- Email and password login, and sending emails. Both can be added later.
- Apple, Facebook or X login. Better Auth supports them, so they can be added without changing this design.
- The rest of a public launch (see "Later").
- Other new features, or an ORM.
- Visual changes, except removing the email form and sign-up link from the login page.
- Zero downtime.

**It has failed if** workout data is lost, one account can read another's data, logging a set mid-workout becomes less reliable, or you keep having to log in.

## Approaches

| Approach | Trade-off |
|---|---|
| **Self-hosted Better Auth + Neon Data API** (chosen) | We choose how long logins last, and most of the ~146 queries stay the same. We maintain the login tables, secret and updates. |
| Neon Auth + Data API | Less to maintain, but logins end after [7 days unused, with no setting to change it](https://github.com/neondatabase/neon-js/issues/288). |
| Clerk + Data API | Many login options, but its free plan has a [fixed 7-day login](https://clerk.com/pricing), and its user IDs aren't UUIDs. |

Emil chose the first because staying logged in matters, and it leaves room for more login options.

## Design

### Database

- One Neon project, in the region closest to where the app is hosted. Turn on the Data API before creating tables, because it provides the `auth.uid()` function the access rules use.
- Replace the seven Supabase migrations with one baseline, `db/migrations/0001_initial.sql`, after the generated login tables in `0000_better_auth.sql`, plus `db/seed.sql` for fresh databases. Remove `supabase/`.
- Keep tables, indexes, access rules and both callable functions as they are. Neon's `auth.uid()` also returns a UUID.
- Better Auth's tables live in their own `better_auth` schema. The Data API must not expose it, and signed-in users get no access to it. Don't name it `auth`, which Neon uses for its own functions.
- `profiles.id` links to Better Auth's user table and is deleted with the user.
- Remove the trigger that creates a profile on sign-up. Onboarding creates it instead, by changing its `update` to an `upsert`. Users without a profile are already sent to onboarding.
- Grant table access to signed-in users only. Every table in `public` must have row-level security on.

### Login

- Better Auth runs inside the Next.js app, with its route at `/api/auth/[...all]`. It uses UUIDs for IDs.
- Google is the only login option. Remove the email form, the sign-up page and `/auth/callback`. If you ever lose access to your Google account, the login can be moved to another address in the database.
- One server helper and one browser helper return the current user, replacing `auth.getUser()` in 29 files. The server helper runs at most once per page render.
- Accounts with the same email are linked only when Google confirms the address is verified. Don't add Google to `trustedProviders`, which skips that check.
- Anyone with a Google account can log in. Publish the Google login screen, and request only name, email and profile. Google may show a plainer screen, without Stark's name and logo, until it has verified the branding.
- Limit repeated login requests, with counts stored in the database. The default in-memory storage doesn't work reliably on serverless hosting.

### Staying logged in

- Logins last one year and renew when the app is used, at most once a day.
- **Renewal must happen in a request that can save cookies.** Server-rendered pages can't, so if they renew a login, the phone never gets the new expiry date. Page renders therefore only read the login. When the app opens, the browser makes one call to `/api/auth` that skips the login cache and renews.
- **A failed check is not a logout.** If the database is slow or unreachable, the app retries or shows an error. Only a definite "no session" leads to the login page.
- `src/proxy.ts` only checks that a login cookie exists, and sends visitors without one to `/auth/login`. The real check happens in the page and in the database rules. `/auth/*` and `/api/*` stay public, so QStash can still reach the push route.
- Sending signed-in users away from the login page uses the real check, not the cookie. Otherwise an expired cookie would cause a redirect loop.
- A short login cache (5 minutes) avoids a database call on every page.

The trade-off is that a lost, unlocked phone stays logged in for longer. You can end its login by deleting its session in the database. A logged-out device can keep access for up to about 15 minutes, until its last database token expires.

### Queries

Browser and server each get a small `createClient()` that returns a Neon Data API client (`@neon/postgrest-js`), replacing `src/lib/supabase/`. Queries stay the same because that client wraps Supabase's own query library.

Each request carries a 15-minute token from Better Auth's JWT plugin. It contains only the user ID, `role: "authenticated"` and the standard token fields, not the whole user, which is the plugin's default.

- **Server:** fetched at most once per page render.
- **Browser:** kept in memory until shortly before it expires. Simultaneous requests share one fetch, and it is cleared on sign-out.

Neon checks tokens against the app's public keys at `/api/auth/jwks`. In local development Neon can't reach `localhost`, so the development branch needs its public keys at a public address or a tunnel. Never reuse production's signing keys or secret in development.

`/api/push/send` is called by QStash, so it has no logged-in user. It currently uses Supabase's service-role key and will use a direct, server-side database connection instead. It must keep its signature check and its single-statement claim that prevents duplicate notifications.

### Configuration

Remove the three Supabase variables. Add:

- `DATABASE_URL` (secret)
- `NEXT_PUBLIC_NEON_DATA_API_URL`
- `BETTER_AUTH_SECRET` (secret; back it up, since changing it can log everyone out)
- `BETTER_AUTH_URL`
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (secret)

Pin the exact `@neon/postgrest-js` version, since it is still 0.x.

## Moving the data

We own the user table, so Emil keeps his existing user ID and no rows need repointing.

1. Finish or discard any active workout, then stop using the app.
2. Export the `public` data from Supabase with `pg_dump`. Leave out the two push tables; the app re-subscribes when opened.
3. Create Emil's Better Auth user with his current user ID and his Google email, marked as verified.
4. Import the data in one transaction. Do not run the seed file: default exercises come from the export so their IDs still match the history.
5. Compare row counts per table, total sets and total volume with Supabase.
6. Log in with Google, which links to that user because the email matches. If your Google address differs from the one in Supabase, use the Google address in step 3.

Rehearse this on a separate Neon branch first. Keep the export file permanently: Neon's free plan only offers [6 hours of restore history](https://neon.com/docs/introduction/plans).

**Rollback:** redeploy the previous version against Supabase, which stays untouched. Workouts logged on Neon since the switch would need copying back by hand. Delete the Supabase project only after a few successful workouts.

## Order of work

1. **Measure:** time a slow open today, split into hosting, login checks and queries. If hosting is the main delay, Neon still fixes the pausing but not all the slowness.
2. **Prove the risky parts** in a small throwaway test:
   - Neon accepts Better Auth's tokens, both deployed and locally.
   - Nested queries, `upsert` and both functions work through the Data API.
   - Two users can't see each other's data.
   - A renewed login is saved in an installed iPhone app.

   If the Data API or its tokens fail here, stop and revisit the approach.
3. Database baseline, then login, then queries and push.
4. Rename leftover `supabase` variables and fields in a separate commit with no behavior changes. Update `CLAUDE.md`, `README.md` and `.env.local.example`.
5. Rehearse the data move, switch over, and time it again.

## Checks before calling it done

- Tests, lint, type check and production build pass.
- New tests cover token reuse, expiry and sign-out; login renewal; a failed login check not logging you out; and the push route's claim behavior.
- A second account cannot read or change the first account's rows in any table, and no signed-in user can read `better_auth`.
- Google login, cancelling it, sign-out and onboarding work, including in the installed iPhone app.
- On the iPhone, you stay logged in after closing the app, after the database has slept, and after a simulated gap of more than 7 days.
- A full workout works: start from a template, log sets, stay past 15 minutes so the token renews, finish, rate, and see records and history.
- A rest-timer notification arrives once on a locked iPhone, and a cancelled one doesn't arrive.

## Needed from Emil

- A Neon project, or access to create one.
- The Supabase database connection string, for the export.
- Google OAuth credentials with the app's callback address added.
- A second Google account, for checking that accounts can't see each other's data.
- Access to the hosting environment variables, and an iPhone for the final checks.

## Later, as separate projects

**Monthly workout reports** ([#7](https://github.com/carlssonemil/stark/issues/7)). They need an email service such as Resend, and decisions on content, opt-in and unsubscribe, time zones, and avoiding duplicates. QStash, which Stark already uses, could trigger them. Resend's free plan allows [100 emails a day and 3,000 a month](https://resend.com/pricing), so with more than about 100 recipients, reports would need spreading over several days.

**Public launch** ([#8](https://github.com/carlssonemil/stark/issues/8)). Before promoting Stark to strangers: account deletion and data export, a privacy policy and terms, Google's branding check, more login options, and a review of Neon's free limits. When those limits run out, the database stops until the next month or an upgrade.

## Left to the builder

File names beyond those above, the token helper's internals, which Better Auth option stops renewal during page renders, how the `better_auth` schema is selected, the test structure, and the data-move script.

## Known unknowns

Step 2 settles these before the real work starts:

- Neon's docs don't list which token signing methods the Data API accepts. Better Auth defaults to Ed25519 and can switch to others.
- Neon's docs don't confirm `upsert` support, or that the Data API is on the free plan.
- Setting `search_path` through the connection string may not work with Neon's pooled connections. Better Auth's `schemaName` option avoids it.

## Sources

- Better Auth: [sessions](https://better-auth.com/docs/concepts/session-management), [JWT plugin](https://better-auth.com/docs/plugins/jwt), [Next.js](https://better-auth.com/docs/integrations/next), [PostgreSQL](https://better-auth.com/docs/adapters/postgresql), [account linking](https://better-auth.com/docs/concepts/users-accounts)
- Neon: [custom login providers](https://neon.com/docs/data-api/custom-authentication-providers), [access control](https://neon.com/docs/data-api/access-control), [plans](https://neon.com/docs/introduction/plans)
