---
icon: lucide/terminal
---

# Local Development

## Prerequisites

- **Node 26** and npm. That's the version CI builds with (`.github/workflows/ci.yml`).
- **[Docker](https://www.docker.com)**, which the `make` commands below use to run Postgres. Or
  [use your own Postgres](#your-own-postgres).
- A **GitHub or Google OAuth app** that returns to `http://localhost:3000`, to sign in. Use one made for development,
  not production's.
- **[uv](https://docs.astral.sh/uv/)**, if you want to build this documentation site.

## Set up sign-in

Register `http://localhost:3000/api/auth/callback/github` or `http://localhost:3000/api/auth/callback/google` as the
callback URL of your OAuth app. [Deployment](deployment.md#1-oauth-apps) says where.

## Environment

Create `.env.local` in the repository root (it's gitignored, like every `.env*` file):

```bash
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/tldrq
BETTER_AUTH_URL=http://localhost:3000
BETTER_AUTH_SECRET=   # openssl rand -base64 32
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
# Optional: Slack incoming webhook for sign-in notices
SLACK_WEBHOOK_URL=
```

[Configuration](configuration.md#environment-variables) describes each variable.

## Run the app

```bash
npm install
make dev
```

`make dev` starts the database, applies new migrations to it, and runs the app. The first time, it creates a Docker
container named `tldrq-db`. The database keeps running after you stop the app; `make db-stop` stops it and keeps its
data.

Open <http://localhost:3000>; you're sent to the sign-in page. CI installs with `npm ci`, which uses
`package-lock.json` exactly.

### Your own Postgres

The `make` targets always use the Docker database, whatever `DATABASE_URL` says in `.env.local`. For another server,
set `DATABASE_URL` there, then run `npm run db:migrate` and `npm run dev` instead of `make dev`.

## Make targets

Run these from the repository root. `make help` lists them all, including those for [the docs site](#the-docs-site).

| Target | Does |
|---|---|
| `make dev` | Starts the database, applies new migrations, and runs the app |
| `make test` | Starts the database and runs the [tests](#tests) |
| `make check` | Runs the same checks as the [CI workflow](ci-releases.md#ci-workflow): lint, missing migrations, tests, build |
| `make db-start` | Starts the database, creating it the first time |
| `make db-stop` | Stops the database and keeps its data |
| `make db-shell` | Opens `psql` in the database |
| `make db-reset` | Asks first, then erases the database and creates it again, with empty tables |
| `make electron-build` | Builds [the desktop app](desktop.md#running-and-building) |
| `make release` | Puts `develop` live, after asking. See [Releases](ci-releases.md#releases) |
| `make release-check` | Checks that `develop` is ready to release, and changes nothing |

`make check` uses the packages you have installed, where CI starts with `npm ci`. If the schema changed without a
migration, it writes one to `drizzle/` and stops, so you can review it.

## npm scripts

| Command | Runs | Does |
|---|---|---|
| `npm run dev` | `next dev` | Development server with hot reload |
| `npm run build` | `next build` | Production build, including the TypeScript type-check |
| `npm start` | `next start` | Serves the production build |
| `npm run lint` | `eslint` | Lints the project |
| `npm test` | `node --test`, with `tsx` | Runs the [tests](#tests) |
| `npm run db:generate` | `drizzle-kit generate` | Writes a migration for changes to the schema |
| `npm run db:migrate` | `scripts/migrate.mjs` | Applies new migrations to `DATABASE_URL` |

`npm run build` opens no database connection. Without `BETTER_AUTH_URL` and `BETTER_AUTH_SECRET` it prints errors
from Better Auth but still succeeds; CI sets placeholders.

## Tests

`tests/` uses Node's built-in test runner. The tests cover what keeps users' data apart, sign-in, redirects, private
addresses, and copying data from Supabase. They need a Postgres server where they can create databases.

`make test` runs them on the Docker database's server. Each test file makes its own database and drops it, so your
local data isn't touched. To use another server, set `TEST_DATABASE_URL` and run `npm test`.

## Linting

`eslint.config.mjs` combines `eslint-config-next`'s core-web-vitals and TypeScript configurations, then:

- turns off `@next/next/no-img-element`, because bookmark thumbnails come from arbitrary domains that
  `next/image` would need a wildcard to allow;
- allows `require` in `electron/**/*.js`, since the Electron main process is CommonJS;
- ignores `website/**`, so the docs site's uv environment and build output aren't linted, and `.worktrees/**`, so other
  checkouts aren't either.

So `npm run lint` covers `electron/main.js` too.

## The desktop app

```bash
cd electron
npm install
npm start
```

The app loads production, `https://tldrq.com` (`SITE_URL` in `electron/main.js`), not your dev server. To try it
against local code, change `SITE_URL` temporarily. See [Desktop App Internals](desktop.md).

## The docs site

This site lives in `website/tldrq/`: `zensical.toml` and the pages in `docs/`. `website/pyproject.toml` requires
Zensical 0.0.70 or later, `website/uv.lock` pins the exact version, and uv installs the Python version in
`website/.python-version` by itself.

The `Makefile` at the repository root wraps the commands:

| Target | Runs | Does |
|---|---|---|
| `make docs-serve` | `uv run zensical serve` in `website/tldrq` | Removes old output, then serves a live preview at <http://localhost:8000> |
| `make docs-build` | `uv run --locked python ../check_nav.py`, then `uv run --locked zensical build --clean --strict`, in `website/tldrq` | What CI runs: checks that the nav and the pages under `docs/` match, then builds into `website/tldrq/site/` (gitignored) |
| `make docs-clean` | `rm -rf` | Removes `website/tldrq/site/` and `website/tldrq/.cache/` |
| `make upgrade-site` | `uv lock --upgrade` in `website` | Moves `website/uv.lock` to the newest Zensical and dependencies; review and commit the lock file |

To run the commands by hand, run them from `website/tldrq`: files that pages include are found relative to it.

Pages include repository files, such as `src/lib/db/schema.ts`, `package.json` and the workflows, instead of copying
them, so the docs can't drift from them. Any build fails if an included file is missing. Each included
file must also be listed in the path filters of `.github/workflows/docs.yml`, so that changing it rebuilds the
site; see [CI, Dependencies & Releases](ci-releases.md#documentation-workflow).
