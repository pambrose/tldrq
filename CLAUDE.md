# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev      # Start development server (Next.js 16 + Turbopack)
npm run build    # Production build
npm start        # Start production server
npm run lint     # ESLint
npm test         # node --test; needs a Postgres server, which make test provides
npm run db:generate  # Write a migration after changing src/lib/db/schema.ts
npm run db:migrate   # Apply migrations to DATABASE_URL
make dev         # Start the local database in Docker, migrate it, run the dev server
make test        # Run the tests on that database's server
make check       # What the CI workflow runs: lint, missing migrations, tests, build
make db-start    # Also db-stop (keeps the data), db-shell (psql), db-reset (erases it, asks first)
make electron-build  # Build the macOS app into electron/dist
make release     # Put develop live (asks first); make release-check only checks that it's ready
make docs-serve  # Serve the docs site (website/tldrq/) at http://localhost:8000; needs uv
make docs-build  # Nav check + strict Zensical build, as the Documentation workflow runs it
```

Tests are in `tests/` and use Node's built-in runner through `tsx`.

The docs site at https://docs.tldrq.com is built from `website/tldrq/` and deployed to GitHub Pages by `.github/workflows/docs.yml` on pushes to `master`. Pages include `src/lib/db/schema.ts`, `.railway/railway.ts`, both `package.json` files, the workflows and the Dependabot config via `pymdownx.snippets`; when a page starts including another file, add it to both path lists in `docs.yml`.

## Branches

Pull requests go to `develop`, never `master`: branch from `origin/develop` and open them with `gh pr create --base develop`, since GitHub offers `master`, the default branch. `master` is what Railway has live on tldrq.com and what the docs site is built from. Only a release moves it, by fast-forwarding it to `develop` (`make release`), so never squash, merge or rebase `develop` into it. The `Check base branch` job fails a pull request into `master` from any branch but a `hotfix/` one.

A hotfix goes live as soon as it merges. Then merge `master` into `develop` with a merge commit, never a squash, or the next release can't fast-forward. Dependabot's security updates always open against `master`: retarget each with `gh pr edit <number> --base develop`. `ci-releases.md` in the developer guide has the release and hotfix steps.

## Architecture

Next.js 16 App Router with PostgreSQL (Drizzle), Better Auth and Tailwind CSS v4. The app and database run in one Railway project, described by `.railway/railway.ts`.

### Server vs Client Components

Server components fetch data and pass it as props to client components. Client components handle interactivity and call `router.refresh()` after API mutations to trigger server re-evaluation.

- **Server**: `(main)/layout.tsx` (auth guard), `(main)/page.tsx` (data fetching), `share/[slug]/page.tsx`
- **Client** (`"use client"`): All interactive components — bookmark-card, url-input, filter-tabs, collection-tabs, collection-menu, theme-toggle, sign-out-button, refresh-button, export-button

### Auth Flow

1. **Proxy** (`src/proxy.ts`) looks up the session on every request and redirects signed-out users to `/login` (except `/login`, `/auth/*`, `/share/*`, `/api/auth/*`, `/api/health`). It also passes on the cookie when a session is extended, since pages can't set cookies
2. `authClient.signIn.social()` → provider → `/api/auth/callback/{provider}`, handled by Better Auth (`src/lib/auth.ts`)
3. A hook in `auth.ts` runs on each new session: creates missing default collections ("Videos", "Tweets", "Articles", "Repos") and notifies Slack
4. Server code gets the user from `getCurrentUser()` (`src/lib/session.ts`); API routes use `withUser` (`src/lib/utils/api.ts`)
5. Desktop sign-in hands over a single-use token. `/auth/callback-desktop` keeps the parameter names `access_token` and `refresh_token`, because installed copies of the app wait for both
6. Build redirects with `appUrl()`, not `request.url`, which can hold an internal address behind Railway's proxy

### Database Failures

- `src/lib/db/client.ts` gives up on a connection after 5 seconds and a query after 10
- When the database can't be reached, the proxy returns a 503 instead of redirecting to `/login`: a self-reloading notice for pages, `{ error: "message" }` for `/api/*`
- Server pages throw on a failed read, which renders `src/app/error.tsx`. Treating a failed read as empty would show "0 bookmarks" or a false 404. `(main)/loading.tsx` is the dashboard skeleton

### Metadata Fetching (`src/lib/utils/metadata.ts`)

URL metadata is fetched server-side during bookmark creation with a 5-second timeout:
- **YouTube**: oEmbed API for title + deterministic thumbnail URL
- **Twitter/X**: oEmbed for tweet text + parallel OG image fetch from page
- **GitHub**: REST API (`/repos/{owner}/{repo}`) for stars, forks, language, description, avatar
- **GitLab**: REST API (`/projects/{path}`) for stars, forks, topics, description, avatar
- **Other URLs**: `page-tags.ts` scans the HTML for OG tags, falls back to `<title>` and meta description
- Returns nulls gracefully on failure — never blocks bookmark creation
- Non-repo GitHub/GitLab pages (profiles, orgs) fall back to generic OG scraping

### Auto-Categorization

YouTube/Vimeo/TikTok URLs → "Videos", Twitter/X URLs → "Tweets", GitHub/GitLab URLs → "Repos", all other URLs → "Articles" (find-or-create). Only when user hasn't explicitly chosen a collection.

### Dark Mode

Inline `<script>` in root layout reads `localStorage("theme")` before first paint to set `.dark` class. Tailwind v4 custom variant: `@custom-variant dark (&:where(.dark, .dark *))`. Dark is the default when no preference is saved.

### URL Search Params for Filtering

Dashboard reads `?collection=`, `?filter=`, `?priority=`, `?sort=` from URL. Client components use `useSearchParams()` + `router.push()` to update. Server component re-renders with filtered data.

### Priority System (`src/lib/utils/priority.ts`)

Four levels: urgent, high, normal, low. Database has a computed `priority_order` column for sorting. Each level has associated border colors and badge styles.

## Key Conventions

- Path alias: `@/*` maps to `./src/*`
- All API routes return `{ error: "message" }` on failure
- Collections, bookmarks and shared views are read and written only through `src/lib/db/queries.ts`. Nothing in the database separates users, so every function there takes a `userId` and filters by it. Cover new ones in `tests/queries.test.ts`
- Public share lookups (`getSharedView`, `getPublicCollection`) are limited by slug instead
- Fetch user-supplied URLs with `publicFetch`, never `fetch`: the server shares a private network with the database
- Log database errors with `rootCause`: a failed query's own message includes its values, such as session tokens
- `referrerPolicy="no-referrer"` on avatar images (Google blocks with referrer)
- `suppressHydrationWarning` on `<html>` due to theme script class mutation
- Version displayed in header, sourced from `package.json`

## Environment Variables

```
DATABASE_URL
BETTER_AUTH_URL                # The site's own address
BETTER_AUTH_SECRET
GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET
GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
SLACK_WEBHOOK_URL              # Optional — Slack incoming webhook for sign-in notifications
```

## Database

Defined in `src/lib/db/schema.ts`, with migrations in `drizzle/`. Railway applies them before each deployment.

- **collections**: id, user_id, name, is_public, share_slug, created_at
- **bookmarks**: id, user_id, collection_id, url, title, description, image_url, site_name, repo_stars, repo_forks, repo_language, is_read, priority, priority_order (computed), created_at
- **shared_views**: id, user_id, slug, title, collection_id, collection_uncategorized, filter, priority, sort, search, is_active, created_at
- **user**, **session**, **account**, **verification**: Better Auth's tables
