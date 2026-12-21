# Neon migration notes

## Task 1: how long Stark takes to open

Measured 2026-12-21 at 18:06. Stark was last opened "yesterday", so it may have been idle for slightly under 24 hours.

| | First | Second |
|---|---|---|
| `hosting` | 2,079 ms | 498 ms |
| `auth` | 723 ms | 132 ms |
| `query` | 409 ms | 374 ms |

**Hosting dominates.** Supabase answered in well under a second, faster than Neon's 3.2 s after 5 idle minutes. The `auth` health check may not reach the database, but `query` does.

Opening the home page also makes about four Supabase round trips in a row (login check in the proxy, then login check, profile and data in the page), so the distance between the server and the database counts several times. Supabase's region is unknown: queries from Sweden took about 95–180 ms, which doesn't settle it.

The plan timed `/auth/login`, but Vercel serves that page from its cache. The script times `/auth/callback` instead, which always runs a server function.

**Found on the way:** Stark's server functions run in `iad1` (Washington, D.C.), Vercel's default. The Neon project is in `aws-eu-central-1` (Frankfurt). Every query from a server page would cross the Atlantic, so the functions should move to `fra1` with the switch.

## Task 2: Neon test results (2026-12-21)

Tested on the free plan, Postgres 18, with Better Auth 1.7.31, `@neon/postgrest-js` 0.3.0 and Next.js 16.1.6. The test app ran on Vercel in `fra1`.

| Check | Result |
|---|---|
| Data API on the free plan, without Neon Auth | Pass |
| Token accepted | Pass, with the default signing method (EdDSA) |
| Rules apply between two users | Pass for read, insert, update and delete |
| Missing or forged token | Pass, refused with 401 |
| Better Auth tables hidden from the Data API | Pass |
| Nested `!inner` query | Pass |
| `upsert` with `onConflict` | Pass |
| `rpc()` | Pass |
| Browser requests allowed from localhost and stark.emca.app | Pass |
| Local development | Pass, see below |
| Pooled connection with `schemaName` | Pass |
| Renewal: only POST moves the expiry, and it sends a new cookie | Pass, tested with curl |
| Renewal on iPhone | Not tested yet |
| Wake-up | Pass, no errors, but the first request after sleep took 3.2 s (one data query and one login check, each measured once after Neon reported the database asleep) |
| `db/check-isolation.mjs` against the real tables | Pass for all 12 tables, the function and the login tables |

### Decisions

- **Signing method:** Better Auth's default, EdDSA.
- **Connection:** the pooled address.
- **Local development:** Neon must be able to download the public keys, and it can't reach localhost. It accepts tokens issued by a local server as long as the matching public keys are at a public address. The dev branch's public keys need a small public home; private keys never leave the database.

### Good to know

- `neonctl data-api create --auth-provider external --jwks-url ...` sets everything up without the Neon console. `neonctl data-api refresh-schema` is needed after each migration.
- The Better Auth command-line tool doesn't read `.env.local`. Pass the variables in.

## Task 3: database baseline

Compared the seven Supabase migrations with `0001_initial.sql` by applying each to an empty Neon database. Columns, constraints, indexes, rules, triggers, functions and enums match, except for the planned differences: `profiles.id` points to `better_auth."user"`, and the sign-up trigger and its function are gone. Every table has row-level security on.

## Speed on Neon (2026-12-21, measured from Sweden)

| | Asleep | Awake |
|---|---|---|
| Data query, new connection | 3.2 s | about 0.4 s |
| Data query, open connection | | about 0.1 s |
| Login check | 3.2 s | about 0.5 s |

The free plan puts the database to sleep after 5 idle minutes, so most first opens of the day will include the wake-up, and so can a long pause in a workout. The plan assumed a few hundred milliseconds.

## Task 10: rehearsal with real data (2026-12-21)

Moved the real data from Supabase to a separate Neon branch, `rehearsal`. The move takes just under two minutes.

- All 10 tables are identical row by row, compared by content hash: 366 workouts, 10,301 sets, 415 records.
- One user, with the original ID. The chosen Google address differs from the one in Supabase, so the script needs `CHANGE_EMAIL=yes`.
- The script stops without that setting, on a second run, and when the migrations are missing.
- Every page loads with the real data, and the scheduled workout shows on the right day.
- A verified Google login attaches to the moved account, and an unverified one is refused. Tested through Better Auth with Google's signature check faked; a real Google login hasn't been tried.
- Supersets, swapping an exercise, lowering the weight mid-exercise and the FitBod import all work and save correctly.
- Seen on the settings page: React error #418, a mismatch between the server's and the browser's first render. Not investigated; the page works.
