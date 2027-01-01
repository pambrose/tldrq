---
icon: lucide/layers
---

# Architecture

tldrq is a Next.js App Router application backed by Postgres, both running on Railway. Server components read data;
client components handle interaction and write through a small JSON API. One query module keeps every user's data
their own. A separate Electron wrapper turns the deployed site into a macOS app.

## Stack

- **[Next.js](https://nextjs.org) 16** with the App Router, **React 19** and **TypeScript**.
- **[Tailwind CSS](https://tailwindcss.com) 4**, through `@tailwindcss/postcss`, with a class-based dark variant.
- **Postgres**, through **[Drizzle](https://orm.drizzle.team)** and `pg`.
- **[Better Auth](https://better-auth.com)** for GitHub and Google sign-in, with sessions in the same database.
- **[htmlparser2](https://github.com/fb55/htmlparser2)** to parse HTML when fetching bookmark metadata.
- **ESLint 9** with `eslint-config-next`.
- **[Railway](https://railway.com)** hosts the app and the database.
- **[Electron](https://www.electronjs.org)** for the desktop app, in `electron/` with its own `package.json`
  (see [Desktop App Internals](desktop.md)).

The exact versions are the ones in `package.json`:

```json title="package.json"
--8<-- "package.json"
```

## Directory map

```text
src/
  app/
    (main)/            authenticated layout and the dashboard page
    api/               JSON route handlers: bookmarks, collections, metadata, shared-views, auth, health
    auth/              the desktop sign-in hand-off
    login/             sign-in page
    share/[slug]/      public share page
    layout.tsx         root layout (fonts, theme script)
    globals.css        Tailwind import and the dark variant
  components/
    auth/              sign-in buttons
    bookmarks/         saving bar, cards, list, filters, search, import, export, refresh
    collections/       collection pills and settings menu
    layout/            header, sign-out, theme toggle
    share-button.tsx   share dialog
  lib/
    auth.ts            Better Auth configuration
    auth-client.ts     the browser's sign-in client
    session.ts         the signed-in user, for server code
    db/                schema, connection and every query
    utils/             metadata, page-tags, public-fetch, api, redirects, priority, slack, slug, time, ui, …
  types/database.ts    Collection, Bookmark, SharedView
  proxy.ts             session check and sign-in redirect on every request
drizzle/               database migrations
scripts/               migrate.mjs, copy-from-supabase.ts
tests/                 run by npm test
.railway/              the Railway project's configuration
electron/              macOS desktop wrapper
website/               this documentation site
```

## Routes

| Path | Kind | Purpose |
|---|---|---|
| `/` | Server page | The dashboard (`src/app/(main)/page.tsx`) |
| `/login` | Page | Sign-in buttons |
| `/share/[slug]` | Server page | A public share link |
| `/api/auth/*` | Route handler | Better Auth, including the OAuth callbacks |
| `/auth/callback-desktop` | Route handler | Sends a desktop sign-in back to the app |
| `/auth/login-desktop` | Client page | Starts desktop sign-in in the system browser |
| `/auth/desktop` | Client page | Finishes desktop sign-in inside the app |
| `/api/bookmarks`, `/api/bookmarks/[id]` | Route handlers | Bookmark CRUD |
| `/api/collections`, `/api/collections/[id]` | Route handlers | Collection CRUD |
| `/api/metadata` | Route handler | Runs the metadata fetcher for a URL |
| `/api/shared-views` | Route handler | Creates share links |
| `/api/health` | Route handler | Railway's deployment health check |

The JSON endpoints are documented in the [API Reference](api.md), and the auth routes in
[Authentication](authentication.md).

## Server and client components

Server components fetch data and pass it down as props:

- `src/app/(main)/layout.tsx` is the auth guard: it calls `getCurrentUser()`, redirects to `/login` when there's
  no user, and renders the header.
- `src/app/(main)/page.tsx` reads `collection`, `filter`, `priority`, `sort` and `search` from `searchParams`,
  calls `listCollections` and `listBookmarks`, and renders the dashboard.
- `src/app/share/[slug]/page.tsx` renders share links; `src/app/login/page.tsx` the sign-in page.
- `src/components/bookmarks/bookmark-list.tsx` and `src/components/layout/header.tsx` render on the server too.

Everything interactive is a client component (`"use client"`): `url-input`, `bookmark-card`,
`bookmark-card-readonly`, `bookmark-list-wrapper`, `bulk-import`, `import-button`, `export-button`,
`delete-all-button`, `refresh-button`, `refresh-context`, `filter-tabs`, `search-input`, `collection-tabs`,
`collection-menu`, `share-button`, `login-buttons`, `sign-out-button` and `theme-toggle`, plus the error page
`src/app/error.tsx` and the pages `src/app/auth/desktop/page.tsx` and `src/app/auth/login-desktop/page.tsx`.
[Frontend](frontend.md) maps them all.

## Request lifecycle

A page load passes through the proxy and the layout's guard before the page queries the database. A change made in
the browser goes through an API route, then `router.refresh()` re-runs the server components so the page shows the new
data.

``` mermaid
sequenceDiagram
    participant B as Browser
    participant P as proxy.ts
    participant L as (main)/layout.tsx
    participant G as (main)/page.tsx
    participant A as /api route handler
    participant D as Postgres
    B->>P: GET /
    P->>D: look up the session
    P-->>B: redirect to /login if signed out
    P->>L: signed in
    L->>D: getCurrentUser()
    L->>G: render
    G->>D: select the user's collections and bookmarks
    G-->>B: HTML
    B->>A: fetch, e.g. PATCH /api/bookmarks/id
    A->>D: getCurrentUser(), then update the user's row
    A-->>B: JSON
    B->>G: router.refresh()
    G->>D: select again
    G-->>B: updated page
```

## Data access and security

Every query on collections, bookmarks and share links is in `src/lib/db/queries.ts`, and takes the signed-in user's ID
to limit it to their rows. Visitors who aren't signed in can read only what a share link exposes. Reads happen in
server components; writes go through the route handlers under `src/app/api`.

See [Database](database.md#access-control) for the tables and these rules, and [Authentication](authentication.md) for sessions and
sign-in.

## Where to go next

- [Local Development](local-development.md): run it on your machine.
- [Configuration](configuration.md): environment variables and config files.
- [Deployment](deployment.md): Railway and OAuth.
