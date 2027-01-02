# Move tldrq to Railway, with Postgres in the same project

> **Status:** done on 2027-01-01 (#70, #71 and #72) and released in 0.3.0. This is the plan as it was
> approved on 2026-12-31, so it describes the app before the move. For how things work now, see the
> [deployment guide](../../../website/tldrq/docs/developer-guide/deployment.md).

## Context

tldrq runs on Vercel, with Supabase providing the database, the per-user access rules and Google/GitHub sign-in. You want the app and its Postgres in one Railway project. A plain Railway Postgres can't replace Supabase by itself, because the app uses Supabase's REST API, `auth.uid()` access rules and sign-in service.

**Your decisions:** replace Supabase completely, copy all existing data, and test on a temporary Railway address before switching `tldrq.com`.

**Result:** one Railway project, `tldrq`, with two services:

```text
tldrq.com ──> web (Next.js) ──private network──> Postgres (no public access, scheduled backups)
```

- **Queries:** Drizzle with `pg`
- **Sign-in:** Better Auth, with sessions stored in the same Postgres
- **Everyone signs in again once.** User IDs, bookmarks and share links don't change.

## 1. Fix the sign-in redirects on the live site first (separate small PR)

`src/app/auth/callback-desktop/route.ts` builds `http://127.0.0.1:${port}/…` from an unchecked `port`. Tested locally, `port=80@attacker.example` redirects to `attacker.example` with the access and refresh tokens. Not tested against production, where Supabase's redirect allow list might block it.

- `callback-desktop/route.ts` and `login-desktop/page.tsx`: accept only a whole number from 1 to 65535.
- `src/app/auth/callback/route.ts`: `next` has the same flaw (without tokens). Accept only same-origin paths.

## 2. Database layer

- **`src/lib/db/schema.ts`**: `collections`, `bookmarks` and `shared_views` from `supabase/schema.sql`, with the same columns, checks, indexes and generated `priority_order`, plus Better Auth's tables. `user_id` references the new `user` table. IDs stay UUIDs.
  - Keep snake_case property names and ISO-string timestamps, so `src/types/database.ts` and the client components don't change.
- **`src/lib/db/queries.ts`**: the only module that reads or writes app tables. **This replaces Row Level Security**, so every function except the public share lookups takes a `userId` and filters by it.
  - `(main)/page.tsx` has no user filter today and relies entirely on RLS. Copied as is, it would show everyone's bookmarks.
  - Check that a `collection_id` belongs to the user when saving or moving a bookmark.
  - One shared filter builder serves the dashboard, `GET /api/bookmarks` and share pages, and replaces the `get_shared_bookmarks` SQL function.
- **`drizzle/`**: generated migrations, applied by `scripts/migrate.mjs` before each deployment.

Then switch `(main)/page.tsx`, `share/[slug]/page.tsx` and the routes in `src/app/api/` to these queries, keeping their responses and status codes.

## 3. Sign-in

- **`src/lib/auth.ts`**: Better Auth with Google, GitHub, UUID IDs and the one-time token plugin (server-generated only, stored hashed). When a session is created, add any missing default collections and call the existing `notifySlackUserLogin` (`src/lib/utils/slack.ts`).
- **`src/app/api/auth/[...all]/route.ts`** and **`src/lib/auth-client.ts`**: replace `src/lib/supabase/*` and `auth/callback`.
- **`src/proxy.ts`**: check the session in Postgres. Keep today's behaviour: 503 page or JSON when the database is unreachable, `/login` when signed out. Allow `/api/auth/*` and `/api/health` without a session.
- **Redirects** use `BETTER_AUTH_URL`, not `request.url`, which can be an internal address behind Railway's proxy.
- **Desktop app:** the callback sends a single-use token that expires in 3 minutes, instead of real session tokens. It keeps the current parameter names (`access_token`, `refresh_token`), so installed copies should work without a rebuild. Remove the unused `supabase.co` branch from `electron/main.js`.

## 4. Railway readiness

- **`src/lib/utils/metadata.ts`**: refuse private, loopback and internal addresses when connecting, including after redirects. There is no check today, and on Railway the server shares a private network with Postgres.
- **`src/app/api/health/route.ts`**: runs `select 1`, used as the deployment health check.
- **`.railway/railway.ts`**: defines both services, the migration step, health check and variables. (Railway stopped reading `railway.json` on 2026-12-01.)
- **`package.json`**: pin Node 26 to match CI, and add `npm test`.
- **Variables:** `DATABASE_URL` (reference to Postgres), `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`/`SECRET`, `GITHUB_CLIENT_ID`/`SECRET`, `SLACK_WEBHOOK_URL`.

## 5. Data copy: `scripts/copy-from-supabase.ts`

- Copies `auth.users` → `user`, `auth.identities` → `account` (Google/GitHub IDs, so people match their existing accounts), then collections, bookmarks and shared views with their original IDs.
- Runs in one transaction, and refuses a non-empty target unless given `--replace`.
- Prints row counts for both sides, and lists any user it can't map.
- Take a `pg_dump` of Supabase first. Reach Railway's Postgres through `railway connect --tunnel-only`, so it never needs a public address.

## 6. Test on the temporary address

1. Create the project, Postgres and `web`. I'll show you the `railway config plan` output before applying it.
2. Deploy with `railway up` from the working tree. **Don't merge to `master` yet:** Vercel would deploy the new code to `tldrq.com` with no database.
3. Turn on daily and weekly Postgres backups.
4. Do a rehearsal data copy, then run the checks under Verification.

## 7. Switch `tldrq.com`

1. Disconnect Vercel from GitHub, so the old site stays up unchanged as the fallback. Remove `Vercel` and `Vercel Preview Comments` from `master`'s required checks, or no PR can merge.
2. Merge the PR. Connect Railway to `master` with "Wait for CI" on, and set `BETTER_AUTH_URL=https://tldrq.com`.
3. Add `tldrq.com` in Railway, and its TXT verification record in Vercel DNS.
4. Make Supabase read-only by revoking insert, update and delete on the three tables from `anon` and `authenticated`. Then run the final copy with `--replace`.
5. Add an `ALIAS` record for `tldrq.com` pointing to Railway. Expect a short interruption while the certificate is issued. Check what `www` serves too.

**To roll back:** remove the `ALIAS` record and restore the Supabase permissions. Bookmarks saved on Railway after the switch would not be in Supabase.

**Keep the Vercel account's DNS.** `tldrq.com` uses Vercel's nameservers, which also serve `docs.tldrq.com`. Move the DNS before closing anything there. Deleting the Vercel project or Supabase is a later, separate decision.

## 8. Docs and cleanup (same PR as sections 2–5)

- Update `CLAUDE.md`, `README.md`, `llms.txt`, `CHANGELOG.md` and the developer guide pages that mention Supabase or Vercel.
- Remove `supabase/`, `docs/vercel-setup.md` and the `@supabase/*` packages. `database.md` includes `supabase/schema.sql`, so point it at the new schema and update both path lists in `docs.yml`.
- `ci.yml`: add a Postgres service, `npm test`, and placeholder auth values for the build.

## What I need from you

- **Google and GitHub:** add callback URLs to the existing OAuth apps for the Railway address and `tldrq.com` (`/api/auth/callback/google` and `/github`), and create new client secrets. Leave the Supabase callback in place for rollback. Use a separate GitHub app for `localhost`.
- **Secrets:** enter them in Railway's dashboard, and put the Supabase connection string in a local `.env` file, not in chat.
- **Go-ahead** before each commit, push and merge, before applying the Railway config, and before the switch.

## What changes for you

- Pull requests no longer get a preview deployment. Railway can do this, but sign-in would need a callback URL for each preview, so I've left it out.
- You run the database: backups and upgrades are yours to watch.

## Verification

**Automated** (`npm test`, Node's built-in runner against a throwaway Postgres):
- User A can't read, change, delete or file into user B's data, for every function in `queries.ts`.
- Share links return only matching bookmarks; inactive or private ones return nothing.
- Bad `port` and `next` values are rejected, and so are private addresses in metadata fetches, including through a redirect.
- Migrations apply to an empty database, and the copy script works on a small Supabase-shaped fixture.
- `npm run lint`, `npm run build` and `make docs-build` pass.

**On the Railway address, then again on `tldrq.com`:**
- Row counts match Supabase. Your account shows your existing bookmarks after signing in with Google, and with GitHub if it's linked.
- Save YouTube, GitHub and article links. Check collections, filters, search, import, export and delete.
- An existing share link opens in a private window.
- Signed out: pages go to `/login` and `/api/*` is refused.
- With a wrong `DATABASE_URL` locally, the 503 page appears instead of a redirect to `/login`.
- Slack sign-in message arrives.
- Desktop sign-in with an already-installed copy, **after the switch only**, because the app always opens `tldrq.com`. Before that, test with `SITE_URL` changed locally.
