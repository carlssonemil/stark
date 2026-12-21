# Neon migration notes

## Task 1: how long Stark takes to open

Not measured yet. It has to run after 24 hours without opening Stark.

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
